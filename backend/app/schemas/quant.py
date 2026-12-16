"""
O-Finance Quantitative Backtest Schemas
Strict snake_case DTOs matching /api/v1/quant/* wire contract.
"""

import re
from typing import Dict, Any, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

_SYMBOL_PATTERN = re.compile(r"^[A-Z0-9][A-Z0-9._-]{0,19}$")
_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class QuantStrategyDto(BaseModel):
    """Metadata for a supported quantitative trading strategy."""
    id: str = Field(..., description="Unique strategy identifier.")
    name: str = Field(..., description="Human-readable strategy name.")
    category: str = Field(..., description="Strategy category/classification.")
    description: str = Field(..., description="Detailed strategy description.")
    default_parameters: Dict[str, Any] = Field(
        ..., description="Default parameter values for the strategy."
    )


class BacktestRequestDto(BaseModel):
    """Request payload for parameterized backtest execution."""
    strategy_id: str = Field(..., description="Quantitative strategy identifier.")
    symbols: List[str] = Field(
        ..., description="List of ticker symbols to backtest across."
    )
    start_date: str = Field(
        ..., description="Backtest start date (YYYY-MM-DD)."
    )
    end_date: str = Field(
        ..., description="Backtest end date (YYYY-MM-DD)."
    )

    @field_validator("symbols")
    @classmethod
    def validate_symbols(cls, v: List[str]) -> List[str]:
        if not v or len(v) > 50:
            raise ValueError("symbols must contain between 1 and 50 ticker symbols.")
        cleaned: List[str] = []
        for sym in v:
            norm = (sym or "").strip().upper()
            if not _SYMBOL_PATTERN.match(norm):
                raise ValueError(f"Invalid ticker symbol '{sym}'.")
            cleaned.append(norm)
        return cleaned

    @field_validator("start_date", "end_date")
    @classmethod
    def validate_iso_date(cls, v: str) -> str:
        clean = (v or "").strip()
        if not _DATE_PATTERN.match(clean):
            raise ValueError(f"Invalid date '{v}'. Expected YYYY-MM-DD.")
        return clean
    initial_capital: float = Field(
        100000.0,
        description="Starting capital in base currency units.",
        ge=100.0,
    )
    commission_bps: float = Field(
        5.0,
        description="Bilateral commission cost in basis points (1 bps = 0.01%).",
        ge=0.0,
        le=1000.0,
    )
    slippage_bps: float = Field(
        2.0,
        description="Bilateral slippage cost in basis points.",
        ge=0.0,
        le=1000.0,
    )
    parameters: Optional[Dict[str, Any]] = Field(
        None,
        description="Optional strategy-specific parameter overrides.",
    )


class BacktestResultDto(BaseModel):
    """Structured backtest experiment metrics returned to the caller."""
    experiment_id: str = Field(..., description="Unique experiment run identifier.")
    strategy_id: str = Field(..., description="Quantitative strategy used.")
    total_return_pct: float = Field(
        ..., description="Total percentage return over the backtest horizon."
    )
    annualized_return_pct: float = Field(
        ..., description="Annualized return percentage (252-day year)."
    )
    benchmark_return_pct: float = Field(
        ..., description="Equal-weighted benchmark return over same horizon."
    )
    sharpe_ratio: float = Field(
        ..., description="Sharpe ratio (risk-adjusted return, risk-free = 2% annual)."
    )
    sortino_ratio: float = Field(
        ..., description="Sortino ratio (downside deviation–adjusted)."
    )
    max_drawdown_pct: float = Field(
        ..., description="Maximum drawdown percentage from peak equity."
    )
    win_rate_pct: float = Field(
        ..., description="Percentage of trades that resulted in positive return."
    )
    profit_factor: float = Field(
        ..., description="Gross winning trade total / gross losing trade total."
    )
    execution_time_ms: float = Field(
        ..., description="Total backtest execution time in milliseconds."
    )
    equity_curve: List[Dict[str, Any]] = Field(
        ..., description="Time-series of equity values per date."
    )
    calmar_ratio: float = Field(0.0, description="Calmar ratio (annualized return / max drawdown).")
    cvar_95_pct: float = Field(0.0, description="Conditional Value-at-Risk (95% daily expected shortfall %).")
    max_drawdown_duration_days: int = Field(0, description="Longest underwater drawdown duration in trading days.")
    commission_bps: float = Field(..., description="Commission cost deducted in bps.")
    slippage_bps: float = Field(..., description="Slippage cost deducted in bps.")
    monte_carlo: Optional[Dict[str, Any]] = Field(None, description="Monte Carlo bootstrap stress test summary.")
    walk_forward: Optional[Dict[str, Any]] = Field(None, description="Walk-Forward out-of-sample validation summary.")


class AvailableStrategiesResponseDto(BaseModel):
    """Response payload listing all supported quantitative strategies."""
    strategies: List[QuantStrategyDto]
    total_count: int


class CurrentHoldingInputDto(BaseModel):
    quantity: float = Field(0.0, ge=0.0)
    price: float = Field(0.0, ge=0.0)


class PortfolioOptimizeRequestDto(BaseModel):
    method: Literal["hrp", "black_litterman", "inverse_volatility"] = "hrp"
    symbols: List[str] = Field(..., min_length=1, max_length=50)
    start_date: str = Field(default="2025-01-01")
    end_date: str = Field(default="2025-12-31")
    max_weight: float = Field(default=0.25, ge=0.05, le=1.0)
    views: Optional[Dict[str, float]] = Field(
        default=None,
        description="Optional annual expected return views for Black-Litterman (e.g. {'NVDA': 0.18}).",
    )
    view_confidence: float = Field(default=0.65, ge=0.1, le=0.95)
    current_holdings: Optional[Dict[str, CurrentHoldingInputDto]] = None
    available_cash: float = Field(default=0.0, ge=0.0)
    min_trade_usd: float = Field(default=100.0, ge=1.0)

    @field_validator("symbols")
    @classmethod
    def validate_opt_symbols(cls, v: List[str]) -> List[str]:
        cleaned: List[str] = []
        for sym in v:
            norm = (sym or "").strip().upper()
            if not _SYMBOL_PATTERN.match(norm):
                raise ValueError(f"Invalid ticker symbol '{sym}'.")
            cleaned.append(norm)
        return cleaned

    @field_validator("start_date", "end_date")
    @classmethod
    def validate_opt_dates(cls, v: str) -> str:
        clean = (v or "").strip()
        if not _DATE_PATTERN.match(clean):
            raise ValueError(f"Invalid date '{v}'. Expected YYYY-MM-DD.")
        return clean


class PortfolioOptimizeResponseDto(BaseModel):
    method: str
    symbols: List[str]
    target_weights: Dict[str, float]
    posterior_expected_returns_pct: Dict[str, float]
    expected_annual_return_pct: float
    expected_annual_volatility_pct: float
    expected_sharpe_ratio: float
    diversification_ratio: float
    herfindahl_index: float
    max_weight_cap_pct: float
    rebalance_plan: Dict[str, Any]


class RebalanceTradeItemDto(BaseModel):
    symbol: str
    side: Literal["BUY", "SELL"]
    shares: int = Field(..., gt=0)
    estimated_price: float = Field(..., gt=0)
    broker: Literal["ibkr", "schwab"] = "ibkr"
    account_id: str = "U12345678"

    @field_validator("symbol")
    @classmethod
    def validate_trade_symbol(cls, v: str) -> str:
        norm = (v or "").strip().upper()
        if not _SYMBOL_PATTERN.match(norm):
            raise ValueError(f"Invalid ticker symbol '{v}'.")
        return norm


class StageRebalanceRequestDto(BaseModel):
    method: str = "hrp"
    trades: List[RebalanceTradeItemDto] = Field(..., min_length=1, max_length=25)


class StageRebalanceResponseDto(BaseModel):
    status: str
    staged_count: int
    approval_ids: List[str]
    message: str