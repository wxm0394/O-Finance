"""
O-Finance Quantitative Backtest API Endpoints (/api/v1/quant)
Provides parameterized deterministic backtest execution and strategy metadata
via DuckDB + Parquet analytical engine with synthetic data fallback.
"""

import asyncio
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.core.security import SecurityGuard
from app.connectors.brokerage_manager import stage_brokerage_order_intent
from app.schemas.quant import (
    BacktestRequestDto,
    BacktestResultDto,
    AvailableStrategiesResponseDto,
    PortfolioOptimizeRequestDto,
    PortfolioOptimizeResponseDto,
    QuantStrategyDto,
    StageRebalanceRequestDto,
    StageRebalanceResponseDto,
)
from app.services.audit_service import AuditService
from app.quant.backtest_engine import (
    run_parameterized_backtest,
    get_available_strategies,
)
from app.quant.portfolio_optimizer import optimize_portfolio_allocation

router = APIRouter(prefix="/quant", tags=["Quantitative Backtest"])


@router.get(
    "/strategies",
    response_model=AvailableStrategiesResponseDto,
    summary="Get Available Quantitative Strategies",
    description="Returns metadata for all supported quantitative trading strategies.",
)
async def get_quant_strategies() -> AvailableStrategiesResponseDto:
    strategies = get_available_strategies()
    quant_dtos = [
        QuantStrategyDto(
            id=s["id"],
            name=s["name"],
            category=s["category"],
            description=s["description"],
            default_parameters=s["default_parameters"],
        )
        for s in strategies
    ]
    return AvailableStrategiesResponseDto(
        strategies=quant_dtos,
        total_count=len(strategies),
    )


@router.post(
    "/backtest",
    response_model=BacktestResultDto,
    summary="Execute Parameterized Backtest",
    description="Runs a parameterized quantitative backtest across specified symbols and date range. "
    "Deducts bilateral friction costs (commission_bps + slippage_bps) per trade. "
    "Records audit log entry via AuditService. Falls back to synthetic OHLCV data if DuckDB/Parquet unavailable.",
)
async def execute_backtest(
    payload: BacktestRequestDto,
    session: AsyncSession = Depends(get_db_session),
) -> BacktestResultDto:
    # Security: validate operator permissions via SecurityGuard
    perm = SecurityGuard.check_task_mode_permission(
        task_mode="quantitative_research",
        tool_name="run_strategy_backtest",
    )
    if not perm.is_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=perm.reason,
        )

    # Execute backtest off the asyncio event loop
    result = await asyncio.to_thread(
        run_parameterized_backtest,
        strategy_id=payload.strategy_id,
        symbols=payload.symbols,
        start_date=payload.start_date,
        end_date=payload.end_date,
        initial_capital=payload.initial_capital,
        commission_bps=payload.commission_bps,
        slippage_bps=payload.slippage_bps,
        parameters=payload.parameters,
    )

    # Record audit log entry
    await AuditService.append_entry(
        session=session,
        category="Quantitative Backtest",
        actor="Local Operator",
        action="execute_backtest",
        target=result["experiment_id"],
        severity="INFO",
        details={
            "strategy_id": payload.strategy_id,
            "symbols": payload.symbols,
            "start_date": payload.start_date,
            "end_date": payload.end_date,
            "initial_capital": payload.initial_capital,
            "commission_bps": payload.commission_bps,
            "slippage_bps": payload.slippage_bps,
        },
    )

    # Commit session to persist audit entry
    await session.commit()

    # Return structured result DTO
    return BacktestResultDto(
        experiment_id=result["experiment_id"],
        strategy_id=result["strategy_id"],
        total_return_pct=result["total_return_pct"],
        annualized_return_pct=result["annualized_return_pct"],
        benchmark_return_pct=result["benchmark_return_pct"],
        sharpe_ratio=result["sharpe_ratio"],
        sortino_ratio=result["sortino_ratio"],
        max_drawdown_pct=result["max_drawdown_pct"],
        win_rate_pct=result["win_rate_pct"],
        profit_factor=result["profit_factor"],
        execution_time_ms=result["execution_time_ms"],
        calmar_ratio=result.get("calmar_ratio", 0.0),
        cvar_95_pct=result.get("cvar_95_pct", 0.0),
        max_drawdown_duration_days=result.get("max_drawdown_duration_days", 0),
        equity_curve=result["equity_curve"],
        commission_bps=result["commission_bps"],
        slippage_bps=result["slippage_bps"],
        monte_carlo=result.get("monte_carlo"),
        walk_forward=result.get("walk_forward"),
    )


@router.post(
    "/optimize-portfolio",
    response_model=PortfolioOptimizeResponseDto,
    summary="Run Deterministic Portfolio Optimization (HRP / Black-Litterman)",
    description="Computes deterministic target weights using Hierarchical Risk Parity (HRP), Black-Litterman, or Inverse-Volatility, along with a cash-constrained discrete share rebalance plan.",
)
async def optimize_portfolio(
    payload: PortfolioOptimizeRequestDto,
    session: AsyncSession = Depends(get_db_session),
) -> PortfolioOptimizeResponseDto:
    perm = SecurityGuard.check_task_mode_permission(
        task_mode="portfolio_analysis",
        tool_name="optimize_portfolio_allocation",
    )
    if not perm.is_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=perm.reason,
        )

    holdings_dict = (
        {k.upper(): {"quantity": v.quantity, "price": v.price} for k, v in payload.current_holdings.items()}
        if payload.current_holdings
        else None
    )

    result = await asyncio.to_thread(
        optimize_portfolio_allocation,
        symbols=payload.symbols,
        method=payload.method,
        start_date=payload.start_date,
        end_date=payload.end_date,
        max_weight=payload.max_weight,
        views=payload.views,
        view_confidence=payload.view_confidence,
        current_holdings=holdings_dict,
        available_cash=payload.available_cash,
        min_trade_usd=payload.min_trade_usd,
    )

    await AuditService.append_entry(
        session=session,
        category="Portfolio Optimization",
        actor="Local Operator",
        action=f"optimize_{payload.method}",
        target=",".join(payload.symbols[:8]),
        severity="INFO",
        details={
            "method": payload.method,
            "symbol_count": len(payload.symbols),
            "max_weight": payload.max_weight,
            "expected_sharpe_ratio": result["expected_sharpe_ratio"],
            "trade_count": len(result["rebalance_plan"].get("trades", [])),
        },
    )
    await session.commit()
    return PortfolioOptimizeResponseDto(**result)


@router.post(
    "/stage-rebalance",
    response_model=StageRebalanceResponseDto,
    summary="Stage Discrete Rebalance Trades to Approval Inbox (HITL)",
    description="Converts optimizer rebalance trades into PENDING dry-run approval tasks in Approval Inbox. Never executes live orders directly (Invariant #4).",
)
async def stage_rebalance_orders(
    payload: StageRebalanceRequestDto,
    session: AsyncSession = Depends(get_db_session),
) -> StageRebalanceResponseDto:
    perm = SecurityGuard.check_task_mode_permission(
        task_mode="portfolio_analysis",
        tool_name="stage_rebalance_orders",
    )
    if not perm.is_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=perm.reason,
        )

    approval_ids: List[str] = []
    for trade in payload.trades:
        staged = await stage_brokerage_order_intent(
            session=session,
            broker=trade.broker,
            account_id=trade.account_id,
            symbol=trade.symbol,
            side=trade.side,
            quantity=float(trade.shares),
            order_type="LIMIT",
            limit_price=trade.estimated_price,
            dry_run=True,
            actor=f"PortfolioOptimizer:{payload.method}",
        )
        approval_ids.append(staged["approval_id"])

    return StageRebalanceResponseDto(
        status="PENDING_APPROVAL",
        staged_count=len(approval_ids),
        approval_ids=approval_ids,
        message=f"Staged {len(approval_ids)} dry-run rebalance order draft(s) to Approval Inbox for human sign-off.",
    )