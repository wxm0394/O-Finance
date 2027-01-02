"""
O-Finance Beancount Ledger Bridge (Phase 2.2 Hardened)
Authoritative double-entry general ledger formatting, validation, atomic OS file append,
and cross-storage transactional orchestration.
Authoritative accounting truth lives in Beancount files (.beancount).
"""

import asyncio
import copy
from datetime import datetime, date as date_cls
from decimal import Decimal, ROUND_HALF_UP
import fcntl
import os
import re
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLogModel
from app.services.approval_service import ApprovalService
from app.services.audit_service import AuditService


class BeancountValidationError(ValueError):
    """Raised when Beancount account name, posting, balance, or syntax validation fails."""
    pass


TWOPLACES = Decimal("0.01")


def quantize_amount(val: Any) -> Decimal:
    """Converts int/float/str/Decimal to Decimal quantized to 2 decimal places (0.01)."""
    if isinstance(val, Decimal):
        d = val
    elif isinstance(val, float):
        d = Decimal(str(val))
    else:
        d = Decimal(str(val))
    return d.quantize(TWOPLACES, rounding=ROUND_HALF_UP)


class BeancountPostingItem(BaseModel):
    account: str
    amount: Decimal
    currency: str = "CNY"

    @field_validator("amount", mode="before")
    @classmethod
    def convert_and_quantize_amount(cls, v: Any) -> Decimal:
        try:
            return quantize_amount(v)
        except Exception as e:
            raise ValueError(f"Invalid monetary amount '{v}': {e}") from e

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: str) -> str:
        clean = v.strip().upper()
        if not re.match(r"^[A-Z][A-Z0-9'._-]{0,23}$", clean):
            raise ValueError(f"Invalid currency symbol '{v}'")
        return clean


class BeancountBridgeScaffold:
    """Interface for Beancount double-entry general ledger validation, formatting, and file append."""

    VALID_ROOTS = {"Assets", "Liabilities", "Equity", "Income", "Expenses"}
    ACCOUNT_SUBSEG_REGEX = re.compile(r"^[A-Z0-9][A-Za-z0-9-]*$")
    _parse_cache_lock = threading.Lock()
    _parse_cache: Dict[str, Tuple[int, int, Dict[str, Any]]] = {}

    @classmethod
    def validate_account_name(cls, account_name: str) -> bool:
        """
        Verifies that an account belongs to standard 5-root Beancount chart
        and every sub-segment matches ^[A-Z0-9][A-Za-z0-9-]*$.
        Requires at least 2 segments (e.g. Assets:Cash).
        Disallows empty segments (Assets::Cash) or underscores (Assets:Cash_Box).
        """
        if not account_name or not isinstance(account_name, str):
            return False

        parts = account_name.strip().split(":")
        if len(parts) < 2:
            return False

        if parts[0] not in cls.VALID_ROOTS:
            return False

        for subseg in parts[1:]:
            if not cls.ACCOUNT_SUBSEG_REGEX.match(subseg):
                return False

        return True

    @classmethod
    def verify_double_entry_balance(cls, postings: List[BeancountPostingItem]) -> None:
        """
        Verifies double-entry bookkeeping balance:
        1. At least 2 postings required.
        2. Validate every account name.
        3. Sum of postings per currency MUST equal Decimal("0.00").
        Raises BeancountValidationError on failure.
        """
        if not postings or len(postings) < 2:
            raise BeancountValidationError("Double-entry journal entry must contain at least 2 postings.")

        currency_balances: Dict[str, Decimal] = {}
        for p in postings:
            if not cls.validate_account_name(p.account):
                raise BeancountValidationError(f"Invalid Beancount account name '{p.account}'.")

            curr = p.currency.upper()
            currency_balances[curr] = currency_balances.get(curr, Decimal("0.00")) + p.amount

        for curr, total in currency_balances.items():
            if total != Decimal("0.00"):
                raise BeancountValidationError(
                    f"Double-entry balance error for currency '{curr}': Sum of postings is {total}, expected 0.00"
                )

    @classmethod
    def _escape_string(cls, text: str) -> str:
        """Escapes double quotes and replaces newlines in Beancount payee/narration."""
        clean = text.replace("\\", "\\\\").replace('"', '\\"').replace("\r\n", " ").replace("\n", " ")
        return clean

    @classmethod
    def format_journal_entry(
        cls,
        date: str,
        flag: str,
        payee: str,
        narration: str,
        postings: List[BeancountPostingItem],
        tx_id: Optional[str] = None,
        confidence: Optional[float] = None,
        audit_hash: Optional[str] = None,
    ) -> str:
        """
        Formats an entry according to standard Beancount syntax, with double-quote escaping
        and Invariant #7 audit metadata binding.
        """
        cls.verify_double_entry_balance(postings)

        escaped_payee = cls._escape_string(payee)
        escaped_narration = cls._escape_string(narration)

        lines = [f'{date} {flag} "{escaped_payee}" "{escaped_narration}"']

        # Add Invariant #7 metadata lines indented by 2 spaces
        if tx_id:
            lines.append(f'  tx_id: "{cls._escape_string(tx_id)}"')
        if confidence is not None:
            lines.append(f"  confidence: {confidence:.2f}")
        if audit_hash:
            lines.append(f'  audit_hash: "{cls._escape_string(audit_hash)}"')

        for p in postings:
            lines.append(f"  {p.account:<40} {p.amount:>12.2f} {p.currency}")

        return "\n".join(lines)

    @classmethod
    def append_entry_atomic(cls, file_path: Union[str, Path], entry_text: str) -> None:
        """
        Appends an entry text atomically to a .beancount file using OS-level fcntl flock.
        Uses a companion `.beancount.lock` file in the same directory.
        """
        target_path = Path(file_path).expanduser().resolve()
        target_dir = target_path.parent
        target_dir.mkdir(parents=True, exist_ok=True)

        lock_path = target_dir / f"{target_path.name}.lock"

        # Open lock file and acquire exclusive lock
        lock_fd = os.open(str(lock_path), os.O_CREAT | os.O_RDWR, 0o600)
        try:
            fcntl.flock(lock_fd, fcntl.LOCK_EX)

            # Read existing content if file exists
            existing_content = ""
            if target_path.exists():
                with open(target_path, "r", encoding="utf-8") as f:
                    existing_content = f.read()

            # Prepare new combined content
            if existing_content and not existing_content.endswith("\n\n"):
                if not existing_content.endswith("\n"):
                    new_content = existing_content + "\n\n" + entry_text.strip() + "\n"
                else:
                    new_content = existing_content + "\n" + entry_text.strip() + "\n"
            else:
                new_content = existing_content + entry_text.strip() + "\n"

            # Write to temp file in same directory
            temp_path = target_dir / f"{target_path.name}.tmp.{os.getpid()}"
            with open(temp_path, "w", encoding="utf-8") as tmp_f:
                tmp_f.write(new_content)
                tmp_f.flush()
                os.fsync(tmp_f.fileno())

            # Atomically replace target file
            os.replace(temp_path, target_path)
            with cls._parse_cache_lock:
                cls._parse_cache.pop(str(target_path), None)

        finally:
            try:
                fcntl.flock(lock_fd, fcntl.LOCK_UN)
            except Exception:
                pass
            os.close(lock_fd)

    @classmethod
    async def execute_approved_journal_entry(
        cls,
        session: AsyncSession,
        approval_task_id: str,
        expected_task_mode: str,
        expected_action: str,
        expected_target: str,
        expected_payload: Dict[str, Any],
        beancount_file_path: Union[str, Path],
        date_str: str,
        flag: str = "*",
    ) -> Tuple[AuditLogModel, str]:
        """
        Executes an approved journal entry with cross-storage transactional integrity:
        (a) Verify & consume HITL approval token via ApprovalService
        (b) Append AuditLog record with category "Ledger Change"
        (c) Inject audit_hash into Beancount journal entry text
        (d) Write Beancount entry atomically using OS lock
        (e) Fail closed & rollback DB transaction if file write or validation fails.
        """
        try:
            # (a) Verify and consume approval
            approval_res = await ApprovalService.verify_and_consume_approval(
                session=session,
                approval_task_id=approval_task_id,
                expected_task_mode=expected_task_mode,
                expected_action=expected_action,
                expected_target=expected_target,
                expected_payload=expected_payload,
                consume=True,
            )
            if not approval_res.is_valid:
                raise BeancountValidationError(
                    f"APPROVAL_VERIFICATION_FAILED: {approval_res.rejection_reason}"
                )

            # Extract postings from payload
            raw_postings = expected_payload.get("postings", [])
            postings = [
                p if isinstance(p, BeancountPostingItem) else BeancountPostingItem(**p)
                for p in raw_postings
            ]

            payee = expected_payload.get("payee", "Unspecified Payee")
            narration = expected_payload.get("narration", "Unspecified Narration")

            # (b) Create audit record
            audit_entry = await AuditService.append_entry(
                session=session,
                category="Ledger Change",
                actor="BeancountBridge",
                action=expected_action,
                target=expected_target,
                severity="INFO",
                details={
                    "approval_task_id": approval_task_id,
                    "beancount_file": str(beancount_file_path),
                    "payee": payee,
                    "narration": narration,
                },
            )

            # (c) Format Beancount entry with audit_hash
            formatted_entry = cls.format_journal_entry(
                date=date_str,
                flag=flag,
                payee=payee,
                narration=narration,
                postings=postings,
                tx_id=approval_task_id,
                confidence=expected_payload.get("confidence"),
                audit_hash=audit_entry.verification_hash,
            )

            # (d) Atomic file write (offloaded from event loop)
            await asyncio.to_thread(cls.append_entry_atomic, beancount_file_path, formatted_entry)

            # Commit DB session
            await session.commit()
            return audit_entry, formatted_entry

        except Exception as e:
            await session.rollback()
            raise e

    @classmethod
    def _resolve_ledger_path(cls, ledger_path: Union[str, Path]) -> Path:
        """
        Resolves a ledger path against CWD first, then falls back to the repository root
        for relative paths (e.g. 'ledger/main.beancount' when invoked from backend/).
        """
        raw = Path(ledger_path).expanduser()
        resolved = raw.resolve()
        if resolved.exists() or raw.is_absolute():
            return resolved
        repo_root_candidate = (Path(__file__).resolve().parents[3] / raw).resolve()
        if repo_root_candidate.exists():
            return repo_root_candidate
        return resolved

    @classmethod
    def parse_ledger_entries_and_balances(cls, ledger_path: Union[str, Path]) -> Dict[str, Any]:
        """
        Parses a .beancount ledger file and returns all journal entries with their metadata
        and computed cumulative account balances per currency.

        Returns dict with keys:
        - entries: List[Dict], each dict contains date, flag, payee, narration, tx_id, confidence,
          audit_hash, postings (list of {account, amount, currency}), status="Posted", sourceTransactionId
        - balances: Dict[str, Dict[str, float]], mapping account name -> {currency: balance}
        """
        target_path = cls._resolve_ledger_path(ledger_path)
        if not target_path.exists():
            return {
                "entries": [],
                "balances": {},
                "open_accounts": {},
                "prices": {},
                "price_history": {},
            }

        cache_key = str(target_path)
        try:
            st = target_path.stat()
            mtime_ns, size = st.st_mtime_ns, st.st_size
        except OSError:
            mtime_ns, size = -1, -1

        if mtime_ns != -1:
            with cls._parse_cache_lock:
                cached = cls._parse_cache.get(cache_key)
                if cached and cached[0] == mtime_ns and cached[1] == size:
                    return copy.deepcopy(cached[2])

        try:
            with open(target_path, "r", encoding="utf-8") as f:
                content = f.read()
        except Exception:
            return {
                "entries": [],
                "balances": {},
                "open_accounts": {},
                "prices": {},
                "price_history": {},
            }

        lines = content.splitlines()

        entry_header_pattern = re.compile(
            r"^(\d{4}-\d{2}-\d{2})\s+([\*\!])(?:\s+\"([^\"]*)\")?(?:\s+\"([^\"]*)\")?"
        )
        open_pattern = re.compile(
            r"^(\d{4}-\d{2}-\d{2})\s+open\s+([A-Z][A-Za-z0-9:-]+)(?:\s+([A-Za-z0-9,._'\-\s]+))?(?:\s*;.*)?$"
        )
        price_pattern = re.compile(
            r"^(\d{4}-\d{2}-\d{2})\s+price\s+([A-Z0-9][A-Z0-9._'-]{0,23})\s+([\d,.]+)\s+([A-Z]{3})(?:\s*;.*)?$"
        )
        metadata_pattern = re.compile(
            r"^\s+([a-zA-Z_][a-zA-Z0-9_]*):\s+(?:\"([^\"]*)\"|(-?[\d,.]+))"
        )
        posting_pattern = re.compile(
            r"^\s+([A-Z][A-Za-z0-9:-]+)\s+(-?[\d,.]+)\s+([A-Z0-9][A-Z0-9._'-]{0,23})"
            r"(?:\s+\{\s*([\d,.]+)\s+([A-Z]{3})(?:[^}]*)\})?"
            r"(?:\s+(@@?)\s+([\d,.]+)\s+([A-Z]{3}))?"
            r"(?:\s*;.*)?$"
        )

        raw_entries: List[Dict[str, Any]] = []
        balances: Dict[str, Dict[str, Decimal]] = {}
        open_accounts: Dict[str, Dict[str, Any]] = {}
        latest_prices: Dict[str, Dict[str, Any]] = {}
        price_history: Dict[str, List[Dict[str, Any]]] = {}

        current_entry_header: Optional[Dict[str, str]] = None
        current_postings: List[Dict[str, Any]] = []
        current_metadata: Dict[str, Any] = {}

        def finalize_entry():
            nonlocal current_entry_header, current_postings, current_metadata
            if current_entry_header and current_postings:
                entry_id = current_metadata.get("tx_id", f"JE-{len(raw_entries) + 1:03d}")
                entry_dict = {
                    "id": entry_id,
                    "date": current_entry_header["date"],
                    "flag": current_entry_header["flag"],
                    "payee": current_entry_header["payee"],
                    "narration": current_entry_header["narration"],
                    "postings": current_postings,
                    "status": "Posted",
                    "sourceTransactionId": current_metadata.get("tx_id"),
                }
                if "tx_id" in current_metadata:
                    entry_dict["tx_id"] = current_metadata["tx_id"]
                if "confidence" in current_metadata:
                    entry_dict["confidence"] = current_metadata["confidence"]
                if "audit_hash" in current_metadata:
                    entry_dict["audit_hash"] = current_metadata["audit_hash"]

                raw_entries.append(entry_dict)

                for p in current_postings:
                    acct = p["account"]
                    amt = Decimal(str(p["amount"]))
                    curr = p["currency"]
                    if acct not in balances:
                        balances[acct] = {}
                    balances[acct][curr] = balances[acct].get(curr, Decimal("0")) + amt

        for line in lines:
            m_open = open_pattern.match(line)
            if m_open:
                finalize_entry()
                current_entry_header = None
                current_postings = []
                current_metadata = {}
                acct = m_open.group(2).strip()
                raw_ccys = (m_open.group(3) or "").strip()
                ccy_list = [c.strip().upper() for c in raw_ccys.split(",") if c.strip()] if raw_ccys else []
                open_accounts[acct] = {
                    "date": m_open.group(1),
                    "currencies": ccy_list,
                }
                continue

            m_price = price_pattern.match(line)
            if m_price:
                finalize_entry()
                current_entry_header = None
                current_postings = []
                current_metadata = {}
                p_date = m_price.group(1)
                commodity = m_price.group(2).strip().upper()
                if any(ch.isalpha() for ch in commodity):
                    try:
                        p_val = float(m_price.group(3).replace(",", ""))
                    except ValueError:
                        p_val = 0.0
                    p_ccy = m_price.group(4).strip().upper()
                    price_rec = {"date": p_date, "price": p_val, "currency": p_ccy}
                    price_history.setdefault(commodity, []).append(price_rec)
                    prev = latest_prices.get(commodity)
                    if prev is None or p_date >= prev["date"]:
                        latest_prices[commodity] = price_rec
                continue

            m_header = entry_header_pattern.match(line)
            if m_header:
                finalize_entry()
                payee = m_header.group(3) or ""
                narration = m_header.group(4) or ""
                if not m_header.group(4) and payee:
                    # If only one string was in quotes: date * "Narration"
                    narration = payee
                    payee = ""
                current_entry_header = {
                    "date": m_header.group(1),
                    "flag": m_header.group(2),
                    "payee": payee,
                    "narration": narration,
                }
                current_postings = []
                current_metadata = {}
                continue

            if current_entry_header is not None:
                m_meta = metadata_pattern.match(line)
                if m_meta:
                    key = m_meta.group(1)
                    str_val = m_meta.group(2)
                    num_val = m_meta.group(3)
                    if str_val is not None:
                        current_metadata[key] = str_val
                    elif num_val is not None:
                        try:
                            current_metadata[key] = float(num_val)
                        except ValueError:
                            current_metadata[key] = num_val
                    continue

                m_post = posting_pattern.match(line)
                if m_post:
                    acct = m_post.group(1)
                    amt_str = m_post.group(2).replace(",", "")
                    curr = m_post.group(3).upper()
                    if any(ch.isalpha() for ch in curr):
                        try:
                            amt = float(amt_str)
                        except ValueError:
                            amt = 0.0
                        posting_obj: Dict[str, Any] = {
                            "account": acct,
                            "amount": amt,
                            "currency": curr,
                        }
                        if m_post.group(4) and m_post.group(5):
                            try:
                                posting_obj["cost"] = {
                                    "amount": float(m_post.group(4).replace(",", "")),
                                    "currency": m_post.group(5).upper(),
                                }
                            except ValueError:
                                pass
                        if m_post.group(6) and m_post.group(7) and m_post.group(8):
                            try:
                                posting_obj["price"] = {
                                    "amount": float(m_post.group(7).replace(",", "")),
                                    "currency": m_post.group(8).upper(),
                                    "total": m_post.group(6) == "@@",
                                }
                            except ValueError:
                                pass
                        current_postings.append(posting_obj)
                        continue

                if line and not line.startswith(" ") and not line.startswith("\t"):
                    finalize_entry()
                    current_entry_header = None
                    current_postings = []
                    current_metadata = {}

        finalize_entry()

        for sym in price_history:
            price_history[sym].sort(key=lambda item: item["date"])

        balances_float: Dict[str, Dict[str, float]] = {}
        for account, currencies in balances.items():
            balances_float[account] = {curr: round(float(bal), 6) for curr, bal in currencies.items()}

        parsed_result = {
            "entries": raw_entries,
            "balances": balances_float,
            "open_accounts": open_accounts,
            "prices": latest_prices,
            "price_history": price_history,
        }
        if mtime_ns != -1:
            with cls._parse_cache_lock:
                if len(cls._parse_cache) >= 32:
                    cls._parse_cache.clear()
                cls._parse_cache[cache_key] = (mtime_ns, size, copy.deepcopy(parsed_result))
        return parsed_result

    @classmethod
    def validate_beancount_directives(cls, content: str) -> None:
        """
        Rejects dangerous Beancount directives (`plugin` / `include`) in untrusted or
        imported ledger payloads to prevent arbitrary Python module loading or local file inclusion.
        """
        if not content:
            return
        for lineno, line in enumerate(content.splitlines(), start=1):
            stripped = line.strip()
            if not stripped or stripped.startswith(";") or stripped.startswith("#"):
                continue
            if re.match(r"^plugin\b", stripped, re.IGNORECASE):
                raise BeancountValidationError(
                    f"Security Violation at line {lineno}: 'plugin' directive is prohibited in ledger payloads."
                )
            if re.match(r"^include\b", stripped, re.IGNORECASE):
                raise BeancountValidationError(
                    f"Security Violation at line {lineno}: 'include' directive is prohibited in ledger payloads."
                )

    @classmethod
    def run_bean_check_text(cls, content: str) -> Dict[str, Any]:
        """Validates raw Beancount ledger text safely via directive checks and a temp file."""
        try:
            cls.validate_beancount_directives(content)
        except BeancountValidationError as e:
            return {
                "valid": False,
                "errors": [str(e)],
                "warnings": [],
                "exit_code": 1,
                "output": "",
            }

        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w", suffix=".beancount", delete=False, encoding="utf-8"
            ) as tmp:
                tmp.write(content)
                tmp_path = tmp.name
            return cls.run_bean_check(tmp_path)
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.unlink(tmp_path)
                except Exception:
                    pass

    @classmethod
    def run_bean_check(cls, ledger_path: Union[str, Path]) -> Dict[str, Any]:
        """
        Runs native bean-check CLI syntax and balance validation on a .beancount file.
        Falls back to internal validation if bean-check CLI is not available.
        Returns dict with keys: valid, errors, warnings, exit_code, output.
        """
        target_path = cls._resolve_ledger_path(ledger_path)
        if not target_path.exists():
            return {
                "valid": False,
                "errors": [f"Ledger file not found: {ledger_path}"],
                "warnings": [],
                "exit_code": 1,
                "output": "",
            }

        # Attempt to run bean-check CLI
        try:
            result = subprocess.run(
                ["bean-check", str(target_path)],
                capture_output=True,
                text=True,
                timeout=30,
            )
            output = result.stdout + result.stderr
            return {
                "valid": result.returncode == 0,
                "errors": [line for line in output.splitlines() if line.strip()],
                "warnings": [],
                "exit_code": result.returncode,
                "output": output,
            }
        except FileNotFoundError:
            # bean-check CLI not installed; fall back to internal validation
            return cls._fallback_bean_check(target_path)
        except subprocess.TimeoutExpired:
            return {
                "valid": False,
                "errors": ["bean-check execution timed out after 30s"],
                "warnings": [],
                "exit_code": 124,
                "output": "",
            }

    @classmethod
    def _fallback_bean_check(cls, ledger_path: Path) -> Dict[str, Any]:
        """
        Fallback internal validation when bean-check CLI is unavailable.
        Performs basic syntax checks and double-entry balance verification.
        """
        errors: List[str] = []
        warnings: List[str] = []

        try:
            with open(ledger_path, "r", encoding="utf-8") as f:
                content = f.read()
        except Exception as e:
            return {
                "valid": False,
                "errors": [f"Cannot read ledger file: {e}"],
                "warnings": [],
                "exit_code": 1,
                "output": "",
            }

        try:
            cls.validate_beancount_directives(content)
        except BeancountValidationError as sec_err:
            return {
                "valid": False,
                "errors": [str(sec_err)],
                "warnings": warnings,
                "exit_code": 1,
                "output": content,
            }

        posting_pattern = re.compile(
            r"^[\t ]+([A-Z][A-Za-z0-9:-]+)\s+(-?[\d,.]+)\s+([A-Z0-9][A-Z0-9._'-]{0,23})"
            r"(?:\s+\{\s*([\d,.]+)\s+([A-Z]{3})(?:[^}]*)\})?"
            r"(?:\s+(@@?)\s+([\d,.]+)\s+([A-Z]{3}))?"
            r"(?:\s*;.*)?$"
        )
        postings = []
        for lineno, line in enumerate(content.splitlines(), start=1):
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or stripped.startswith(";"):
                continue
            m = posting_pattern.match(line)
            if m:
                account = m.group(1).strip()
                amount_str = m.group(2).replace(",", "")
                currency = m.group(3).strip().upper()
                if not any(ch.isalpha() for ch in currency):
                    continue
                if not cls.validate_account_name(account):
                    errors.append(f"Line {lineno}: Invalid Beancount account name '{account}'")
                try:
                    raw_qty = Decimal(amount_str)
                    if m.group(4) and m.group(5):
                        weight_amount = quantize_amount(raw_qty * Decimal(m.group(4).replace(",", "")))
                        weight_currency = m.group(5).strip().upper()
                    elif m.group(6) and m.group(7) and m.group(8):
                        price_dec = Decimal(m.group(7).replace(",", ""))
                        weight_amount = (
                            quantize_amount(price_dec if raw_qty >= 0 else -price_dec)
                            if m.group(6) == "@@"
                            else quantize_amount(raw_qty * price_dec)
                        )
                        weight_currency = m.group(8).strip().upper()
                    else:
                        weight_amount = quantize_amount(raw_qty)
                        weight_currency = currency
                    postings.append({"account": account, "amount": weight_amount, "currency": weight_currency})
                except Exception:
                    warnings.append(f"Line {lineno}: Could not parse amount '{amount_str}'")

        if len(postings) < 2:
            errors.append("Fewer than 2 postings found - double-entry balance cannot be verified")
            return {"valid": False, "errors": errors, "warnings": warnings, "exit_code": 1, "output": content}

        # Multi-currency balance check
        currency_balances: Dict[str, Decimal] = {}
        for p in postings:
            curr = p["currency"]
            currency_balances[curr] = currency_balances.get(curr, Decimal("0.00")) + p["amount"]

        for curr, total in currency_balances.items():
            if total != Decimal("0.00"):
                errors.append(f"Balance error for currency '{curr}': sum = {total}, expected 0.00")

        return {
            "valid": len(errors) == 0,
            "errors": errors,
            "warnings": warnings,
            "exit_code": 0 if len(errors) == 0 else 1,
            "output": content,
        }

    @classmethod
    def probe_fava_endpoint(cls, host: str, port: int, timeout: float = 5.0) -> Dict[str, Any]:
        """
        Probes a local Fava dashboard endpoint to check UI accessibility.
        Uses HTTP client to ping http://host:port (or http://host:port/fava).
        Returns dict with keys: reachable, status_code, response_time_ms, error.
        """
        import httpx

        urls_to_try = [
            f"http://{host}:{port}/",
            f"http://{host}:{port}/fava",
            f"http://{host}:{port}",
        ]

        result: Dict[str, Any] = {
            "reachable": False,
            "status_code": None,
            "response_time_ms": None,
            "error": None,
        }

        for url in urls_to_try:
            try:
                start = __import__("time").time()
                with httpx.Client(timeout=timeout) as client:
                    resp = client.get(url)
                    elapsed_ms = int((__import__("time").time() - start) * 1000)
                    result["reachable"] = True
                    result["status_code"] = resp.status_code
                    result["response_time_ms"] = elapsed_ms
                    return result
            except httpx.ConnectError as e:
                result["error"] = f"Connection error probing {url}: {e}"
                continue
            except httpx.TimeoutException as e:
                result["error"] = f"Timeout probing {url}: {e}"
                continue
            except Exception as e:
                result["error"] = f"Unexpected error probing {url}: {e}"
                continue

        return result

    @classmethod
    async def probe_fava_endpoint_async(cls, host: str, port: int, timeout: float = 2.0) -> Dict[str, Any]:
        """Non-blocking async Fava health probe using shared HTTP connection pool."""
        import httpx
        from app.core.http_client import managed_http_client

        urls_to_try = [
            f"http://{host}:{port}/",
            f"http://{host}:{port}/fava",
        ]
        result: Dict[str, Any] = {
            "reachable": False,
            "status_code": None,
            "response_time_ms": None,
            "error": None,
        }
        async with managed_http_client(timeout=timeout) as client:
            for url in urls_to_try:
                try:
                    start = time.time()
                    resp = await client.get(url, timeout=timeout)
                    elapsed_ms = int((time.time() - start) * 1000)
                    result["reachable"] = True
                    result["status_code"] = resp.status_code
                    result["response_time_ms"] = elapsed_ms
                    return result
                except (httpx.ConnectError, httpx.TimeoutException) as e:
                    result["error"] = f"Error probing {url}: {e}"
                    continue
                except Exception as e:
                    result["error"] = f"Unexpected error probing {url}: {e}"
                    continue
        return result

    @staticmethod
    def _solve_xirr(cashflows: List[Tuple[date_cls, float]]) -> float:
        """
        Solves Money-Weighted Internal Rate of Return (XIRR %) over dated cashflows
        via bounded bisection fallback so it always converges cleanly.
        Negative cashflow = capital invested; positive cashflow = distribution/ending value.
        """
        if len(cashflows) < 2:
            return 0.0
        cashflows = sorted(cashflows, key=lambda x: x[0])
        t0 = cashflows[0][0]
        total_days = (cashflows[-1][0] - t0).days
        if total_days <= 0:
            return 0.0

        has_pos = any(cf > 0 for _, cf in cashflows)
        has_neg = any(cf < 0 for _, cf in cashflows)
        if not (has_pos and has_neg):
            return 0.0

        def npv(rate: float) -> float:
            total = 0.0
            for d_val, cf in cashflows:
                years = (d_val - t0).days / 365.0
                total += cf / ((1.0 + rate) ** years)
            return total

        low, high = -0.95, 5.0
        f_low, f_high = npv(low), npv(high)
        if f_low * f_high > 0:
            return 0.0
        for _ in range(60):
            mid = (low + high) / 2.0
            f_mid = npv(mid)
            if abs(f_mid) < 1e-6:
                return round(mid * 100.0, 2)
            if f_low * f_mid <= 0:
                high, f_high = mid, f_mid
            else:
                low, f_low = mid, f_mid
        return round(((low + high) / 2.0) * 100.0, 2)

    @classmethod
    def compute_twr_xirr_and_cash_drag(
        cls,
        ledger_path: Union[str, Path],
        *, 
        base_currency: str = "USD",
        risk_free_rate_annual: float = 0.045,
    ) -> Dict[str, Any]:
        """
        Computes deterministic TWR (Time-Weighted Return), XIRR (Money-Weighted Return),
        and Cash Drag metrics from real Beancount ledger entries & balances.
        Internal transfers between Assets:* accounts are excluded from external cashflows.
        """
        fx_to_usd = {"USD": 1.0, "GBP": 1.285, "EUR": 1.092, "CNY": 0.14}
        base_rate = fx_to_usd.get(base_currency.upper(), 1.0)

        def to_base(amt: float, ccy: str) -> float:
            return (amt * fx_to_usd.get(ccy.upper(), 1.0)) / base_rate

        parsed = cls.parse_ledger_entries_and_balances(ledger_path)
        balances = parsed.get("balances", {})
        entries = sorted(parsed.get("entries", []), key=lambda e: e.get("date", ""))

        total_cash = 0.0
        total_invested = 0.0
        total_liabilities = 0.0

        for acct, ccys in balances.items():
            for ccy, amt in ccys.items():
                val_base = to_base(amt, ccy)
                if acct.startswith("Assets:"):
                    if any(k in acct for k in ("Brokerage", "Investments", "Stocks", "ETFs", "Depot")):
                        if "Cash" in acct:
                            total_cash += val_base
                        else:
                            total_invested += val_base
                    else:
                        total_cash += val_base
                elif acct.startswith("Liabilities:"):
                    total_liabilities += abs(val_base)

        ending_nav = round(total_cash + total_invested - total_liabilities, 2)

        external_cashflows: List[Tuple[date_cls, float]] = []
        subperiod_returns: List[float] = []
        running_nav = 0.0

        for entry in entries:
            try:
                edate = datetime.strptime(entry["date"], "%Y-%m-%d").date()
            except Exception:
                continue
            postings = entry.get("postings", [])
            asset_delta = 0.0
            has_non_asset = False
            has_income_or_expense = False
            for p in postings:
                acct = p.get("account", "")
                amt_base = to_base(float(p.get("amount", 0.0)), p.get("currency", "USD"))
                if acct.startswith("Assets:"):
                    asset_delta += amt_base
                else:
                    has_non_asset = True
                    if acct.startswith(("Income:", "Expenses:")):
                        has_income_or_expense = True

            if has_non_asset and abs(asset_delta) > 0.01:
                if has_income_or_expense and running_nav > 100.0:
                    subperiod_returns.append(asset_delta / running_nav)
                running_nav += asset_delta
                # For XIRR: capital contributed into Assets is negative cashflow
                if not has_income_or_expense:
                    external_cashflows.append((edate, -asset_delta))

        if external_cashflows and ending_nav > 0:
            last_date = max(external_cashflows[-1][0], date_cls.today())
            xirr_flows = list(external_cashflows) + [(last_date, ending_nav)]
            xirr_pct = cls._solve_xirr(xirr_flows)
        else:
            xirr_pct = 0.0

        twr_factor = 1.0
        for r in subperiod_returns:
            twr_factor *= max(0.01, 1.0 + r)
        twr_pct = round((twr_factor - 1.0) * 100.0, 2)

        gross_assets = max(0.0, total_cash + total_invested)
        cash_drag_pct = round((total_cash / gross_assets) * 100.0, 2) if gross_assets > 0 else 0.0
        annual_opportunity_cost = round(max(0.0, total_cash) * risk_free_rate_annual, 2)

        return {
            "base_currency": base_currency.upper(),
            "ending_nav": ending_nav,
            "total_cash": round(total_cash, 2),
            "total_invested": round(total_invested, 2),
            "twr_pct": twr_pct,
            "xirr_pct": xirr_pct,
            "cash_drag_pct": cash_drag_pct,
            "risk_free_rate_pct": round(risk_free_rate_annual * 100.0, 2),
            "estimated_annual_cash_drag_cost": annual_opportunity_cost,
        }

    @classmethod
    def analyze_lots_and_tax_loss_harvesting(
        cls,
        ledger_path: Union[str, Path],
        *,
        market_prices: Optional[Dict[str, float]] = None,
        wash_sale_window_days: int = 30,
        marginal_tax_rate: float = 0.25,
    ) -> Dict[str, Any]:
        """
        Scans Beancount lot postings (`QTY SYMBOL {COST CURR}`) and extracts open lots,
        holding period (Short-Term vs Long-Term), Tax-Loss Harvesting (TLH) candidates,
        and 30-day Wash-Sale risk flags.
        """
        target_path = Path(ledger_path).expanduser().resolve()
        if not target_path.exists():
            return {"open_lots": [], "tlh_candidates": [], "wash_sale_warnings": [], "total_estimated_tax_shield": 0.0}

        try:
            content = target_path.read_text(encoding="utf-8")
        except Exception:
            return {"open_lots": [], "tlh_candidates": [], "wash_sale_warnings": [], "total_estimated_tax_shield": 0.0}

        prices = market_prices or {}
        header_re = re.compile(r"^(\d{4}-\d{2}-\d{2})\s+[\*\!]")
        lot_re = re.compile(
            r"^\s+(Assets:[A-Za-z0-9:-]+)\s+(-?[\d,.]+)\s+([A-Z0-9._-]+)\s+\{(-?[\d,.]+)\s+([A-Z]{2,12})(?:,\s*(\d{4}-\d{2}-\d{2}))?\}"
        )

        open_lots: List[Dict[str, Any]] = []
        recent_buys_by_symbol: Dict[str, List[Tuple[date_cls, str]]] = {}
        current_date = date_cls.today()
        today = date_cls.today()

        for line in content.splitlines():
            mh = header_re.match(line)
            if mh:
                try:
                    current_date = datetime.strptime(mh.group(1), "%Y-%m-%d").date()
                except Exception:
                    pass
                continue
            ml = lot_re.match(line)
            if ml:
                acct = ml.group(1)
                qty = float(ml.group(2).replace(",", ""))
                symbol = ml.group(3).upper()
                cost_unit = float(ml.group(4).replace(",", ""))
                ccy = ml.group(5).upper()
                lot_date_str = ml.group(6) or current_date.isoformat()
                try:
                    acq_date = datetime.strptime(lot_date_str, "%Y-%m-%d").date()
                except Exception:
                    acq_date = current_date

                if qty > 0:
                    cur_price = prices.get(symbol, cost_unit)
                    unrealized = round((cur_price - cost_unit) * qty, 2)
                    holding_days = max(0, (today - acq_date).days)
                    lot_info = {
                        "account": acct,
                        "symbol": symbol,
                        "acquisition_date": acq_date.isoformat(),
                        "quantity": qty,
                        "cost_basis_per_unit": cost_unit,
                        "current_price": cur_price,
                        "currency": ccy,
                        "unrealized_pnl": unrealized,
                        "holding_days": holding_days,
                        "term": "Long-Term" if holding_days > 365 else "Short-Term",
                    }
                    open_lots.append(lot_info)
                    recent_buys_by_symbol.setdefault(symbol, []).append((acq_date, acct))

        tlh_candidates: List[Dict[str, Any]] = []
        wash_sale_warnings: List[Dict[str, Any]] = []
        total_tax_shield = 0.0

        for lot in open_lots:
            if lot["unrealized_pnl"] < -1.0:
                tax_shield = round(abs(lot["unrealized_pnl"]) * marginal_tax_rate, 2)
                total_tax_shield += tax_shield
                acq = datetime.strptime(lot["acquisition_date"], "%Y-%m-%d").date()
                conflicts = [
                    {"date": b_dt.isoformat(), "account": b_acct}
                    for b_dt, b_acct in recent_buys_by_symbol.get(lot["symbol"], [])
                    if b_acct != lot["account"] and abs((today - b_dt).days) <= wash_sale_window_days
                ]
                has_wash_risk = bool(conflicts) or (today - acq).days <= wash_sale_window_days
                candidate = {
                    **lot,
                    "estimated_tax_shield": tax_shield,
                    "wash_sale_risk": has_wash_risk,
                }
                tlh_candidates.append(candidate)
                if has_wash_risk:
                    wash_sale_warnings.append({
                        "symbol": lot["symbol"],
                        "account": lot["account"],
                        "reason": f"Recent purchase within {wash_sale_window_days}-day wash-sale window",
                    })

        return {
            "open_lots": open_lots,
            "tlh_candidates": tlh_candidates,
            "wash_sale_warnings": wash_sale_warnings,
            "total_estimated_tax_shield": round(total_tax_shield, 2),
        }


BeancountBridge = BeancountBridgeScaffold
