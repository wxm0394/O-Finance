"""
O-Finance Beancount Ledger Read Projection Service (Phase 1 SSOT)
Projects parsed Beancount ledger entries, balances, open directives, and price directives
into the read-only API response contracts for accounts, transactions, holdings, history,
cash flow, and journal entries.
"""

from __future__ import annotations

from collections import defaultdict
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

FIAT_CURRENCIES = {"USD", "CNY", "EUR", "GBP", "HKD", "JPY", "CHF", "CAD", "AUD", "SGD"}

# Deterministic FX fallback to USD when ledger does not declare explicit FX price directives
DEFAULT_FX_TO_USD: Dict[str, float] = {
    "USD": 1.0,
    "CNY": 0.138,
    "EUR": 1.08,
    "GBP": 1.27,
    "HKD": 0.128,
    "JPY": 0.0065,
}


def _slug_account_id(account_name: str) -> str:
    return "ACC-" + account_name.upper().replace(":", "-")


def _infer_account_type(account_name: str) -> str:
    lower = account_name.lower()
    if lower.startswith("liabilities:"):
        if "credit" in lower or "card" in lower:
            return "CreditCard"
        return "Loan"
    if "brokerage" in lower or "invest" in lower or "ira" in lower or "401k" in lower:
        return "Brokerage"
    if "crypto" in lower or "wallet" in lower:
        return "Crypto"
    if "saving" in lower or "treasury" in lower or "deposit" in lower:
        return "Savings"
    return "Checking"


def _infer_institution_and_name(account_name: str) -> Tuple[str, str]:
    parts = account_name.split(":")
    if len(parts) >= 2:
        institution = parts[-1]
        display_name = " ".join(parts[1:])
        return institution, display_name
    return account_name, account_name


def _infer_region(currency: str, account_name: str) -> str:
    upper_ccy = currency.upper()
    if upper_ccy == "CNY":
        return "CN"
    if upper_ccy == "GBP":
        return "UK"
    if upper_ccy == "EUR":
        return "EU"
    if upper_ccy == "HKD":
        return "HK"
    if "boc" in account_name.lower():
        return "CN"
    return "US"


def _convert_to_currency(
    amount: float,
    src_currency: str,
    dst_currency: str,
    prices: Dict[str, Dict[str, Any]],
) -> float:
    src = src_currency.upper()
    dst = dst_currency.upper()
    if src == dst:
        return amount

    # Check direct price directive
    price_info = prices.get(src)
    if price_info and price_info.get("currency", "").upper() == dst:
        return amount * float(price_info["price"])

    # Convert via USD pivot
    if src in DEFAULT_FX_TO_USD:
        usd_val = amount * DEFAULT_FX_TO_USD[src]
    elif price_info:
        p_ccy = price_info.get("currency", "USD").upper()
        usd_val = amount * float(price_info["price"]) * DEFAULT_FX_TO_USD.get(p_ccy, 1.0)
    else:
        usd_val = amount

    dst_rate = DEFAULT_FX_TO_USD.get(dst, 1.0)
    return usd_val / dst_rate if dst_rate else usd_val


def _compute_commodity_cost_basis(
    entries: List[Dict[str, Any]],
) -> Dict[Tuple[str, str], Dict[str, Any]]:
    """
    Aggregates open lot cost basis per (account, symbol) across chronological entries.
    Uses explicit `{cost}` or `@ price` metadata when present, otherwise derives unit cost
    from the offsetting fiat cash leg in the same transaction.
    """
    lots: Dict[Tuple[str, str], Dict[str, Any]] = {}

    for entry in entries:
        postings = entry.get("postings", [])
        fiat_legs = [p for p in postings if p.get("currency", "").upper() in FIAT_CURRENCIES]
        commodity_legs = [p for p in postings if p.get("currency", "").upper() not in FIAT_CURRENCIES]

        for p in commodity_legs:
            acct = p["account"]
            if not acct.startswith("Assets:"):
                continue
            sym = p["currency"].upper()
            qty = float(p["amount"])
            key = (acct, sym)

            if key not in lots:
                lots[key] = {
                    "quantity": 0.0,
                    "total_cost": 0.0,
                    "cost_currency": "USD",
                }
            rec = lots[key]

            unit_cost: Optional[float] = None
            cost_ccy = rec["cost_currency"]

            if isinstance(p.get("cost"), dict):
                unit_cost = float(p["cost"]["amount"])
                cost_ccy = p["cost"]["currency"].upper()
            elif isinstance(p.get("price"), dict):
                raw_price = float(p["price"]["amount"])
                cost_ccy = p["price"]["currency"].upper()
                if p["price"].get("total") and abs(qty) > 0:
                    unit_cost = abs(raw_price / qty)
                else:
                    unit_cost = raw_price
            elif len(commodity_legs) == 1 and len(fiat_legs) >= 1 and abs(qty) > 0:
                cash_leg = fiat_legs[0]
                cost_ccy = cash_leg["currency"].upper()
                unit_cost = abs(float(cash_leg["amount"]) / qty)

            if qty > 0:
                rec["quantity"] += qty
                if unit_cost is not None:
                    rec["total_cost"] += qty * unit_cost
                    rec["cost_currency"] = cost_ccy
            elif qty < 0 and rec["quantity"] > 0:
                # Reduce cost basis proportionally on partial/full sale
                sell_qty = min(abs(qty), rec["quantity"])
                avg_cost = rec["total_cost"] / rec["quantity"] if rec["quantity"] > 0 else 0.0
                rec["quantity"] -= sell_qty
                rec["total_cost"] = max(0.0, rec["total_cost"] - sell_qty * avg_cost)

    return lots


class LedgerReadService:
    """Deterministic projections from parsed Beancount ledger state."""

    @classmethod
    def project_ledger_entries(cls, parsed: Dict[str, Any]) -> List[Dict[str, Any]]:
        return list(parsed.get("entries", []))

    @classmethod
    def project_accounts(cls, parsed: Dict[str, Any]) -> List[Dict[str, Any]]:
        balances: Dict[str, Dict[str, float]] = parsed.get("balances", {})
        open_accounts: Dict[str, Dict[str, Any]] = parsed.get("open_accounts", {})
        prices: Dict[str, Dict[str, Any]] = parsed.get("prices", {})
        cost_lots = _compute_commodity_cost_basis(parsed.get("entries", []))

        all_account_names: List[str] = []
        seen = set()
        for name in list(open_accounts.keys()) + list(balances.keys()):
            if name in seen:
                continue
            if name.startswith("Assets:") or name.startswith("Liabilities:"):
                seen.add(name)
                all_account_names.append(name)

        results: List[Dict[str, Any]] = []
        for acct_name in all_account_names:
            acct_bals = balances.get(acct_name, {})
            open_meta = open_accounts.get(acct_name, {})
            declared_ccys = open_meta.get("currencies") or []

            # Pick primary fiat currency for account reporting
            fiat_in_bal = [c for c in acct_bals.keys() if c.upper() in FIAT_CURRENCIES]
            fiat_in_open = [c for c in declared_ccys if c.upper() in FIAT_CURRENCIES]
            primary_ccy = (fiat_in_bal[0] if fiat_in_bal else (fiat_in_open[0] if fiat_in_open else "USD")).upper()

            available_cash = 0.0
            investment_value = 0.0
            liability_amount = 0.0

            is_liability = acct_name.startswith("Liabilities:")
            for ccy, qty in acct_bals.items():
                upper_ccy = ccy.upper()
                if is_liability:
                    liability_amount += abs(_convert_to_currency(qty, upper_ccy, primary_ccy, prices))
                elif upper_ccy in FIAT_CURRENCIES:
                    available_cash += _convert_to_currency(qty, upper_ccy, primary_ccy, prices)
                else:
                    if upper_ccy in prices:
                        investment_value += _convert_to_currency(qty, upper_ccy, primary_ccy, prices)
                    else:
                        lot = cost_lots.get((acct_name, upper_ccy))
                        if lot and lot["quantity"] > 0 and lot["total_cost"] > 0:
                            unit_cost = lot["total_cost"] / lot["quantity"]
                            investment_value += _convert_to_currency(
                                qty * unit_cost, lot["cost_currency"], primary_ccy, prices
                            )

            current_balance = -liability_amount if is_liability else (available_cash + investment_value)
            institution, display_name = _infer_institution_and_name(acct_name)
            acct_type = _infer_account_type(acct_name)

            results.append(
                {
                    "id": _slug_account_id(acct_name),
                    "ledgerAccount": acct_name,
                    "institution": institution,
                    "accountName": display_name,
                    "accountNumberMasked": "Beancount SSOT",
                    "accountType": acct_type,
                    "currency": primary_ccy,
                    "currentBalance": round(current_balance, 2),
                    "availableCash": round(available_cash, 2),
                    "investmentValue": round(investment_value, 2),
                    "liabilityAmount": round(liability_amount, 2),
                    "connectionStatus": "Connected",
                    "dataFreshness": "Beancount Live",
                    "region": _infer_region(primary_ccy, acct_name),
                    "connectorId": f"LEDGER-{institution.upper()}",
                }
            )

        return results

    @classmethod
    def project_transactions(cls, parsed: Dict[str, Any]) -> List[Dict[str, Any]]:
        entries = parsed.get("entries", [])
        transactions: List[Dict[str, Any]] = []

        for idx, entry in enumerate(entries, start=1):
            postings = entry.get("postings", [])
            if not postings:
                continue

            entry_id = entry.get("sourceTransactionId") or entry.get("id") or f"TX-{idx:04d}"
            accounts_in_entry = [p["account"] for p in postings]

            # Classify transaction type & primary balance-sheet account
            has_income = any(a.startswith("Income:") for a in accounts_in_entry)
            has_expense = any(a.startswith("Expenses:") for a in accounts_in_entry)
            has_equity = any(a.startswith("Equity:") for a in accounts_in_entry)
            commodity_postings = [p for p in postings if p["currency"].upper() not in FIAT_CURRENCIES]
            asset_liab_postings = [
                p for p in postings if p["account"].startswith(("Assets:", "Liabilities:"))
            ]

            primary_posting = asset_liab_postings[0] if asset_liab_postings else postings[0]
            category = next(
                (a for a in accounts_in_entry if a.startswith(("Income:", "Expenses:", "Equity:"))),
                primary_posting["account"],
            )

            if commodity_postings:
                tx_type = "Buy" if commodity_postings[0]["amount"] > 0 else "Sell"
                fiat_leg = next((p for p in postings if p["currency"].upper() in FIAT_CURRENCIES), None)
                amount = float(fiat_leg["amount"]) if fiat_leg else float(commodity_postings[0]["amount"])
                currency = fiat_leg["currency"] if fiat_leg else commodity_postings[0]["currency"]
            elif has_income:
                tx_type = "Dividend" if "dividend" in category.lower() else "Deposit"
                amount = float(primary_posting["amount"])
                currency = primary_posting["currency"]
            elif has_expense:
                tx_type = "Expense"
                amount = float(primary_posting["amount"])
                currency = primary_posting["currency"]
            elif has_equity:
                tx_type = "Deposit"
                amount = float(primary_posting["amount"])
                currency = primary_posting["currency"]
            else:
                tx_type = "Transfer"
                amount = float(primary_posting["amount"])
                currency = primary_posting["currency"]

            transactions.append(
                {
                    "id": entry_id,
                    "accountId": _slug_account_id(primary_posting["account"]),
                    "ledgerAccount": primary_posting["account"],
                    "date": entry.get("date", ""),
                    "type": tx_type,
                    "category": category,
                    "description": entry.get("narration", ""),
                    "payee": entry.get("payee", ""),
                    "amount": round(amount, 2),
                    "currency": currency,
                    "ledgerStatus": entry.get("status", "Posted"),
                }
            )

        return transactions

    @classmethod
    def project_portfolio_holdings(cls, parsed: Dict[str, Any]) -> List[Dict[str, Any]]:
        balances: Dict[str, Dict[str, float]] = parsed.get("balances", {})
        prices: Dict[str, Dict[str, Any]] = parsed.get("prices", {})
        cost_lots = _compute_commodity_cost_basis(parsed.get("entries", []))

        holdings: List[Dict[str, Any]] = []
        hold_idx = 1

        for acct_name, ccy_map in balances.items():
            if not acct_name.startswith("Assets:"):
                continue
            for sym, qty in ccy_map.items():
                upper_sym = sym.upper()
                if upper_sym in FIAT_CURRENCIES or qty <= 0:
                    continue

                lot = cost_lots.get((acct_name, upper_sym))
                cost_ccy = lot["cost_currency"] if lot else "USD"
                avg_cost = (
                    (lot["total_cost"] / lot["quantity"])
                    if (lot and lot["quantity"] > 0 and lot["total_cost"] > 0)
                    else 0.0
                )

                price_info = prices.get(upper_sym)
                if price_info:
                    current_price = float(price_info["price"])
                    quote_ccy = price_info.get("currency", cost_ccy).upper()
                else:
                    current_price = avg_cost
                    quote_ccy = cost_ccy

                if avg_cost > 0 and cost_ccy != quote_ccy:
                    avg_cost = _convert_to_currency(avg_cost, cost_ccy, quote_ccy, prices)

                market_value = qty * current_price
                total_cost = qty * avg_cost
                unrealized_pnl = market_value - total_cost if total_cost > 0 else 0.0
                unrealized_pct = (unrealized_pnl / total_cost * 100.0) if total_cost > 0 else 0.0

                holdings.append(
                    {
                        "id": f"HOLD-{hold_idx:03d}",
                        "symbol": upper_sym,
                        "name": upper_sym,
                        "assetClass": "Crypto" if "crypto" in acct_name.lower() else "Equities",
                        "sector": "Portfolio",
                        "quantity": round(qty, 6),
                        "costBasis": round(avg_cost, 4),
                        "currentPrice": round(current_price, 4),
                        "marketValue": round(market_value, 2),
                        "unrealizedGainLoss": round(unrealized_pnl, 2),
                        "unrealizedGainLossPct": round(unrealized_pct, 2),
                        "currency": quote_ccy,
                        "accountId": _slug_account_id(acct_name),
                        "ledgerAccount": acct_name,
                    }
                )
                hold_idx += 1

        return holdings

    @classmethod
    def project_portfolio_cashflow(cls, parsed: Dict[str, Any]) -> List[Dict[str, Any]]:
        entries = parsed.get("entries", [])
        prices = parsed.get("prices", {})
        monthly: Dict[str, Dict[str, float]] = defaultdict(lambda: {"inflow": 0.0, "outflow": 0.0})

        for entry in entries:
            month = (entry.get("date") or "")[:7]
            if len(month) != 7:
                continue
            for p in entry.get("postings", []):
                acct = p["account"]
                ccy = p["currency"].upper()
                amt_usd = _convert_to_currency(float(p["amount"]), ccy, "USD", prices)
                # In Beancount, Income postings are negative (credits) and Expenses are positive (debits)
                if acct.startswith("Income:"):
                    monthly[month]["inflow"] += abs(amt_usd)
                elif acct.startswith("Expenses:"):
                    monthly[month]["outflow"] -= abs(amt_usd)

        return [
            {
                "date": month,
                "inflow": round(vals["inflow"], 2),
                "outflow": round(vals["outflow"], 2),
                "net": round(vals["inflow"] + vals["outflow"], 2),
            }
            for month, vals in sorted(monthly.items())
        ]

    @classmethod
    def project_portfolio_history(cls, parsed: Dict[str, Any]) -> List[Dict[str, Any]]:
        entries = sorted(parsed.get("entries", []), key=lambda e: e.get("date", ""))
        prices = parsed.get("prices", {})
        price_history: Dict[str, List[Dict[str, Any]]] = parsed.get("price_history", {})

        if not entries:
            return []

        monthly_entries: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        for entry in entries:
            month = (entry.get("date") or "")[:7]
            if len(month) == 7:
                monthly_entries[month].append(entry)

        cumulative: Dict[str, Dict[str, Decimal]] = defaultdict(lambda: defaultdict(lambda: Decimal("0")))
        history: List[Dict[str, Any]] = []

        for month in sorted(monthly_entries.keys()):
            for entry in monthly_entries[month]:
                for p in entry.get("postings", []):
                    acct = p["account"]
                    if acct.startswith(("Assets:", "Liabilities:")):
                        cumulative[acct][p["currency"].upper()] += Decimal(str(p["amount"]))

            # Build price snapshot as of end of this month
            month_cutoff = f"{month}-31"
            effective_prices = dict(prices)
            for sym, plist in price_history.items():
                as_of = [pt for pt in plist if pt["date"] <= month_cutoff]
                if as_of:
                    effective_prices[sym] = as_of[-1]

            cash_usd = 0.0
            investments_usd = 0.0
            liabilities_usd = 0.0

            for acct, ccy_map in cumulative.items():
                is_liab = acct.startswith("Liabilities:")
                for ccy, dec_qty in ccy_map.items():
                    qty = float(dec_qty)
                    if qty == 0.0:
                        continue
                    val_usd = _convert_to_currency(qty, ccy, "USD", effective_prices)
                    if is_liab:
                        liabilities_usd += abs(val_usd)
                    elif ccy in FIAT_CURRENCIES:
                        cash_usd += val_usd
                    else:
                        investments_usd += val_usd

            net_worth_usd = cash_usd + investments_usd - liabilities_usd
            history.append(
                {
                    "date": month,
                    "netWorth": round(net_worth_usd, 2),
                    "investments": round(investments_usd, 2),
                    "cash": round(cash_usd, 2),
                }
            )

        return history
