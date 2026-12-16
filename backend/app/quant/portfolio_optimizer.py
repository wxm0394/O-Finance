"""
O-Finance Deterministic Portfolio Optimizer (P2)
Implements pure-Python, zero-external-dependency institutional allocation models:
1. Hierarchical Risk Parity (HRP — López de Prado 2016)
2. Black-Litterman Posterior Allocation (He & Litterman 1999)
3. Inverse-Volatility Baseline
4. Discrete Share Rebalance Plan Generator (cash-constrained integer lots for HITL staging)
"""

from __future__ import annotations
import math
from typing import Any, Dict, List, Literal, Optional, Tuple

from app.quant.backtest_engine import load_ohlcv_data, validate_symbols

OptimizationMethod = Literal["hrp", "black_litterman", "inverse_volatility"]


def _compute_return_series(ohlcv_data: Dict[str, List[Dict[str, Any]]], symbols: List[str]) -> Dict[str, List[float]]:
    """Aligns daily return series across symbols on common dates."""
    date_maps: Dict[str, Dict[str, float]] = {}
    common_dates: Optional[set[str]] = None

    for s in symbols:
        bars = sorted(ohlcv_data.get(s, []), key=lambda b: b["date"])
        d_map = {b["date"]: float(b["close"]) for b in bars if float(b["close"]) > 0}
        date_maps[s] = d_map
        dates_s = set(d_map.keys())
        common_dates = dates_s if common_dates is None else (common_dates & dates_s)

    ordered_dates = sorted(common_dates or [])
    returns: Dict[str, List[float]] = {s: [] for s in symbols}
    for i in range(1, len(ordered_dates)):
        d_prev, d_curr = ordered_dates[i - 1], ordered_dates[i]
        for s in symbols:
            p0, p1 = date_maps[s][d_prev], date_maps[s][d_curr]
            returns[s].append((p1 - p0) / p0)
    return returns


def _compute_cov_and_corr(
    returns: Dict[str, List[float]], symbols: List[str]
) -> Tuple[List[List[float]], List[List[float]], List[float]]:
    """Computes annualized sample covariance matrix, correlation matrix, and annualized mean returns."""
    n = len(symbols)
    t = len(returns[symbols[0]]) if n > 0 else 0
    if n == 0 or t < 2:
        cov = [[0.04 if i == j else 0.0 for j in range(n)] for i in range(n)]
        corr = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
        means = [0.08 for _ in range(n)]
        return cov, corr, means

    daily_means = [sum(returns[s]) / t for s in symbols]
    ann_means = [m * 252.0 for m in daily_means]

    cov = [[0.0] * n for _ in range(n)]
    for i in range(n):
        ri = returns[symbols[i]]
        mi = daily_means[i]
        for j in range(i, n):
            rj = returns[symbols[j]]
            mj = daily_means[j]
            c_val = sum((ri[k] - mi) * (rj[k] - mj) for k in range(t)) / max(1, t - 1)
            ann_c = c_val * 252.0
            cov[i][j] = ann_c
            cov[j][i] = ann_c

    # Ridge regularization for numerical stability
    for i in range(n):
        cov[i][i] = max(cov[i][i], 1e-4)

    corr = [[0.0] * n for _ in range(n)]
    vols = [math.sqrt(cov[i][i]) for i in range(n)]
    for i in range(n):
        for j in range(n):
            if i == j:
                corr[i][j] = 1.0
            else:
                denom = vols[i] * vols[j]
                raw = cov[i][j] / denom if denom > 1e-12 else 0.0
                corr[i][j] = max(-1.0, min(1.0, raw))

    return cov, corr, ann_means


def _invert_matrix(mat: List[List[float]]) -> List[List[float]]:
    """Gauss-Jordan matrix inversion with partial pivoting."""
    n = len(mat)
    aug = [list(mat[i]) + [1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]
    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(aug[r][col]))
        if abs(aug[pivot_row][col]) < 1e-12:
            aug[pivot_row][col] = 1e-6
        aug[col], aug[pivot_row] = aug[pivot_row], aug[col]
        piv = aug[col][col]
        for j in range(2 * n):
            aug[col][j] /= piv
        for r in range(n):
            if r != col:
                factor = aug[r][col]
                if factor != 0.0:
                    for j in range(2 * n):
                        aug[r][j] -= factor * aug[col][j]
    return [row[n:] for row in aug]


def _mat_vec_mul(mat: List[List[float]], vec: List[float]) -> List[float]:
    return [sum(mat[i][j] * vec[j] for j in range(len(vec))) for i in range(len(mat))]


def _mat_mul(a: List[List[float]], b: List[List[float]]) -> List[List[float]]:
    rows, cols, inner = len(a), len(b[0]), len(b)
    return [
        [sum(a[i][k] * b[k][j] for k in range(inner)) for j in range(cols)]
        for i in range(rows)
    ]


def _cap_and_normalize_weights(weights: Dict[str, float], max_weight: float) -> Dict[str, float]:
    """Projects non-negative weights onto simplex with upper bound max_weight."""
    n = len(weights)
    if n == 0:
        return {}
    eff_cap = max(max_weight, 1.0 / n)
    w = {k: max(0.0, float(v)) for k, v in weights.items()}
    total = sum(w.values())
    if total <= 1e-12:
        return {k: round(1.0 / n, 6) for k in weights}
    w = {k: v / total for k, v in w.items()}

    for _ in range(20):
        over = [k for k, v in w.items() if v > eff_cap + 1e-9]
        if not over:
            break
        excess = sum(w[k] - eff_cap for k in over)
        for k in over:
            w[k] = eff_cap
        under = [k for k, v in w.items() if v < eff_cap - 1e-9]
        if not under:
            break
        under_sum = sum(w[k] for k in under)
        if under_sum > 1e-12:
            for k in under:
                w[k] += excess * (w[k] / under_sum)
        else:
            for k in under:
                w[k] += excess / len(under)

    final_sum = sum(w.values()) or 1.0
    return {k: round(v / final_sum, 6) for k, v in w.items()}


def _hrp_quasi_diag_order(corr: List[List[float]]) -> List[int]:
    """Single-linkage hierarchical clustering leaf ordering for HRP quasi-diagonalization."""
    n = len(corr)
    if n <= 2:
        return list(range(n))

    dist = [
        [math.sqrt(max(0.0, 0.5 * (1.0 - corr[i][j]))) for j in range(n)]
        for i in range(n)
    ]
    clusters: List[List[int]] = [[i] for i in range(n)]

    while len(clusters) > 1:
        best_d = float("inf")
        best_pair = (0, 1)
        for a in range(len(clusters)):
            for b in range(a + 1, len(clusters)):
                d_ab = min(dist[i][j] for i in clusters[a] for j in clusters[b])
                if d_ab < best_d:
                    best_d = d_ab
                    best_pair = (a, b)
        i_a, i_b = best_pair
        merged = clusters[i_a] + clusters[i_b]
        clusters = [c for idx, c in enumerate(clusters) if idx not in (i_a, i_b)]
        clusters.append(merged)

    return clusters[0]


def _cluster_variance(cov: List[List[float]], indices: List[int]) -> float:
    """Inverse-variance portfolio variance for a cluster subset."""
    inv_diag = [1.0 / max(cov[i][i], 1e-8) for i in indices]
    s = sum(inv_diag) or 1.0
    w = [v / s for v in inv_diag]
    var = 0.0
    for a_pos, i in enumerate(indices):
        for b_pos, j in enumerate(indices):
            var += w[a_pos] * w[b_pos] * cov[i][j]
    return max(var, 1e-10)


def _compute_hrp_weights(symbols: List[str], cov: List[List[float]], corr: List[List[float]]) -> Dict[str, float]:
    """Executes Hierarchical Risk Parity (quasi-diagonalization + recursive bisection)."""
    n = len(symbols)
    if n == 1:
        return {symbols[0]: 1.0}

    order = _hrp_quasi_diag_order(corr)
    w = {idx: 1.0 for idx in order}
    queue: List[List[int]] = [order]

    while queue:
        cluster = queue.pop(0)
        if len(cluster) <= 1:
            continue
        split = len(cluster) // 2
        left, right = cluster[:split], cluster[split:]
        v_left = _cluster_variance(cov, left)
        v_right = _cluster_variance(cov, right)
        alpha = 1.0 - (v_left / (v_left + v_right))
        for i in left:
            w[i] *= alpha
        for j in right:
            w[j] *= (1.0 - alpha)
        if len(left) > 1:
            queue.append(left)
        if len(right) > 1:
            queue.append(right)

    return {symbols[idx]: w[idx] for idx in range(n)}


def _compute_black_litterman_weights(
    symbols: List[str],
    cov: List[List[float]],
    prior_weights: List[float],
    views: Optional[Dict[str, float]] = None,
    risk_aversion: float = 2.5,
    tau: float = 0.05,
    view_confidence: float = 0.65,
) -> Tuple[Dict[str, float], Dict[str, float]]:
    """
    Computes Black-Litterman posterior expected returns and long-only optimal weights.
    """
    n = len(symbols)
    # Equilibrium implied excess returns: Pi = delta * Sigma * w_mkt
    sigma_w = _mat_vec_mul(cov, prior_weights)
    pi = [risk_aversion * val for val in sigma_w]

    valid_views = [
        (symbols.index(k.upper()), float(v))
        for k, v in (views or {}).items()
        if k.upper() in symbols
    ]

    if not valid_views:
        mu_bl = pi
    else:
        k_views = len(valid_views)
        tau_sigma = [[cov[i][j] * tau for j in range(n)] for i in range(n)]
        tau_sigma_inv = _invert_matrix(tau_sigma)

        P = [[0.0] * n for _ in range(k_views)]
        Q = [0.0] * k_views
        omega_inv = [[0.0] * k_views for _ in range(k_views)]
        conf = max(0.1, min(0.95, float(view_confidence)))

        for row_idx, (asset_idx, expected_ret) in enumerate(valid_views):
            P[row_idx][asset_idx] = 1.0
            Q[row_idx] = expected_ret
            view_var = max(1e-5, (tau * cov[asset_idx][asset_idx]) * ((1.0 - conf) / conf))
            omega_inv[row_idx][row_idx] = 1.0 / view_var

        P_T = [[P[r][c] for r in range(k_views)] for c in range(n)]
        pt_omega_inv = _mat_mul(P_T, omega_inv)
        pt_omega_inv_p = _mat_mul(pt_omega_inv, P)

        left_mat = [
            [tau_sigma_inv[i][j] + pt_omega_inv_p[i][j] for j in range(n)]
            for i in range(n)
        ]
        left_inv = _invert_matrix(left_mat)

        rhs_prior = _mat_vec_mul(tau_sigma_inv, pi)
        rhs_views = _mat_vec_mul(pt_omega_inv, Q)
        rhs = [rhs_prior[i] + rhs_views[i] for i in range(n)]
        mu_bl = _mat_vec_mul(left_inv, rhs)

    # Unconstrained mean-variance optimal weights: w* = (delta * Sigma)^(-1) * mu_bl, projected to long-only
    delta_sigma = [[cov[i][j] * risk_aversion for j in range(n)] for i in range(n)]
    raw_w = _mat_vec_mul(_invert_matrix(delta_sigma), mu_bl)
    pos_w = {symbols[i]: max(0.0, raw_w[i]) for i in range(n)}
    if sum(pos_w.values()) <= 1e-9:
        pos_w = {symbols[i]: 1.0 / n for i in range(n)}
    posterior_returns = {symbols[i]: round(mu_bl[i] * 100.0, 2) for i in range(n)}
    return pos_w, posterior_returns


def compute_discrete_rebalance_plan(
    target_weights: Dict[str, float],
    current_holdings: Optional[Dict[str, Dict[str, float]]] = None,
    available_cash: float = 0.0,
    min_trade_usd: float = 100.0,
) -> Dict[str, Any]:
    """
    Converts continuous target weights into cash-constrained integer share BUY/SELL orders.
    Executes SELL deltas before BUY deltas so residual cash stays non-negative.
    """
    holdings = current_holdings or {}
    total_invested = sum(
        max(0.0, float(h.get("quantity", 0.0))) * max(0.0, float(h.get("price", 0.0)))
        for h in holdings.values()
    )
    total_portfolio_value = total_invested + max(0.0, float(available_cash))
    if total_portfolio_value <= 0:
        return {
            "total_portfolio_value": 0.0,
            "estimated_turnover_pct": 0.0,
            "residual_cash": round(max(0.0, available_cash), 2),
            "trades": [],
        }

    all_symbols = sorted(set(target_weights.keys()) | set(holdings.keys()))
    sells: List[Dict[str, Any]] = []
    buys: List[Dict[str, Any]] = []
    cash_pool = max(0.0, float(available_cash))
    total_trade_notional = 0.0

    # Pass 1: Sells first to free up cash
    for sym in all_symbols:
        cur_qty = float(holdings.get(sym, {}).get("quantity", 0.0))
        price = float(holdings.get(sym, {}).get("price", 0.0))
        if price <= 0:
            continue
        cur_val = cur_qty * price
        tgt_w = float(target_weights.get(sym, 0.0))
        tgt_val = total_portfolio_value * tgt_w
        delta_val = tgt_val - cur_val
        if delta_val < -min_trade_usd:
            sell_shares = min(int(cur_qty), int(abs(delta_val) // price))
            if sell_shares > 0:
                notional = round(sell_shares * price, 2)
                cash_pool += notional
                total_trade_notional += notional
                sells.append({
                    "symbol": sym,
                    "side": "SELL",
                    "shares": sell_shares,
                    "estimated_price": round(price, 2),
                    "estimated_value": notional,
                    "current_weight_pct": round((cur_val / total_portfolio_value) * 100.0, 2),
                    "target_weight_pct": round(tgt_w * 100.0, 2),
                    "drift_pct": round(((cur_val / total_portfolio_value) - tgt_w) * 100.0, 2),
                })

    # Pass 2: Buys funded strictly from available cash pool
    buy_candidates: List[Tuple[float, str, float, float, float]] = []
    for sym in all_symbols:
        cur_qty = float(holdings.get(sym, {}).get("quantity", 0.0))
        price = float(holdings.get(sym, {}).get("price", 0.0))
        if price <= 0:
            continue
        cur_val = cur_qty * price
        tgt_w = float(target_weights.get(sym, 0.0))
        tgt_val = total_portfolio_value * tgt_w
        delta_val = tgt_val - cur_val
        if delta_val > min_trade_usd:
            buy_candidates.append((delta_val, sym, price, cur_val, tgt_w))

    buy_candidates.sort(key=lambda x: x[0], reverse=True)
    for delta_val, sym, price, cur_val, tgt_w in buy_candidates:
        affordable_val = min(delta_val, cash_pool)
        buy_shares = int(affordable_val // price)
        if buy_shares > 0:
            notional = round(buy_shares * price, 2)
            cash_pool -= notional
            total_trade_notional += notional
            buys.append({
                "symbol": sym,
                "side": "BUY",
                "shares": buy_shares,
                "estimated_price": round(price, 2),
                "estimated_value": notional,
                "current_weight_pct": round((cur_val / total_portfolio_value) * 100.0, 2),
                "target_weight_pct": round(tgt_w * 100.0, 2),
                "drift_pct": round(((cur_val / total_portfolio_value) - tgt_w) * 100.0, 2),
            })

    turnover_pct = round((total_trade_notional / (2.0 * total_portfolio_value)) * 100.0, 2)
    return {
        "total_portfolio_value": round(total_portfolio_value, 2),
        "estimated_turnover_pct": turnover_pct,
        "residual_cash": round(max(0.0, cash_pool), 2),
        "trades": sells + buys,
    }


def optimize_portfolio_allocation(
    symbols: List[str],
    method: OptimizationMethod = "hrp",
    start_date: str = "2025-01-01",
    end_date: str = "2025-12-31",
    max_weight: float = 0.25,
    views: Optional[Dict[str, float]] = None,
    view_confidence: float = 0.65,
    current_holdings: Optional[Dict[str, Dict[str, float]]] = None,
    available_cash: float = 0.0,
    min_trade_usd: float = 100.0,
    risk_free_rate: float = 0.045,
) -> Dict[str, Any]:
    """
    Runs deterministic portfolio optimization (HRP, Black-Litterman, or Inverse-Volatility),
    computes ex-ante risk/return telemetry, and generates a discrete share rebalance plan.
    """
    clean_symbols = validate_symbols(symbols)
    if not clean_symbols:
        raise ValueError("At least one valid symbol is required for portfolio optimization.")

    ohlcv = load_ohlcv_data(clean_symbols, start_date=start_date, end_date=end_date)
    returns = _compute_return_series(ohlcv, clean_symbols)
    cov, corr, ann_means = _compute_cov_and_corr(returns, clean_symbols)
    n = len(clean_symbols)

    # Derive prior weights from current holdings if supplied, else equal-weight
    if current_holdings:
        vals = [
            max(0.0, float(current_holdings.get(s, {}).get("quantity", 0.0)))
            * max(0.0, float(current_holdings.get(s, {}).get("price", 0.0)))
            for s in clean_symbols
        ]
        s_val = sum(vals)
        prior_w = [v / s_val for v in vals] if s_val > 0 else [1.0 / n] * n
    else:
        prior_w = [1.0 / n] * n

    posterior_returns: Dict[str, float] = {clean_symbols[i]: round(ann_means[i] * 100.0, 2) for i in range(n)}

    if method == "hrp":
        raw_weights = _compute_hrp_weights(clean_symbols, cov, corr)
    elif method == "black_litterman":
        raw_weights, posterior_returns = _compute_black_litterman_weights(
            clean_symbols,
            cov,
            prior_w,
            views=views,
            view_confidence=view_confidence,
        )
    elif method == "inverse_volatility":
        inv_vols = {clean_symbols[i]: 1.0 / max(math.sqrt(cov[i][i]), 1e-4) for i in range(n)}
        raw_weights = inv_vols
    else:
        raise ValueError(f"Unsupported optimization method '{method}'.")

    capped_weights = _cap_and_normalize_weights(raw_weights, max_weight=max_weight)
    w_vec = [capped_weights[s] for s in clean_symbols]

    # Ex-ante portfolio risk & return
    port_var = 0.0
    for i in range(n):
        for j in range(n):
            port_var += w_vec[i] * w_vec[j] * cov[i][j]
    port_vol = math.sqrt(max(port_var, 1e-10))
    weighted_asset_vol = sum(w_vec[i] * math.sqrt(cov[i][i]) for i in range(n))
    diversification_ratio = round(weighted_asset_vol / port_vol, 2) if port_vol > 1e-9 else 1.0

    exp_ret_vec = [posterior_returns[s] / 100.0 for s in clean_symbols]
    exp_return = sum(w_vec[i] * exp_ret_vec[i] for i in range(n))
    exp_sharpe = round((exp_return - risk_free_rate) / port_vol, 2) if port_vol > 1e-6 else 0.0
    hhi = round(sum(w * w for w in w_vec), 4)

    # Fill latest synthetic/OHLCV prices if holdings omitted prices
    enriched_holdings: Dict[str, Dict[str, float]] = {}
    for s in clean_symbols:
        h = (current_holdings or {}).get(s, {})
        fallback_price = float(ohlcv[s][-1]["close"]) if ohlcv.get(s) else 100.0
        enriched_holdings[s] = {
            "quantity": float(h.get("quantity", 0.0)),
            "price": float(h.get("price", 0.0)) or fallback_price,
        }

    rebalance_plan = compute_discrete_rebalance_plan(
        target_weights=capped_weights,
        current_holdings=enriched_holdings,
        available_cash=available_cash,
        min_trade_usd=min_trade_usd,
    )

    return {
        "method": method,
        "symbols": clean_symbols,
        "target_weights": {s: round(capped_weights[s] * 100.0, 2) for s in clean_symbols},
        "posterior_expected_returns_pct": posterior_returns,
        "expected_annual_return_pct": round(exp_return * 100.0, 2),
        "expected_annual_volatility_pct": round(port_vol * 100.0, 2),
        "expected_sharpe_ratio": exp_sharpe,
        "diversification_ratio": diversification_ratio,
        "herfindahl_index": hhi,
        "max_weight_cap_pct": round(max_weight * 100.0, 2),
        "rebalance_plan": rebalance_plan,
    }
