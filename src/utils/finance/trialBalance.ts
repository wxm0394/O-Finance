import { CurrencyCode, JournalEntry } from '../../types';
import { convertCurrency, round2 } from './currency';

/**
 * Double-Entry Accounting Trial Balance Interfaces
 */
export interface TrialBalanceAccountRow {
  account: string;
  currency: CurrencyCode;
  debit: number;
  credit: number;
  net: number;
  postingsCount: number;
}

export interface CurrencyTrialBalanceSummary {
  currency: CurrencyCode;
  totalDebits: number;
  totalCredits: number;
  residual: number;
  isBalanced: boolean;
  accountCount: number;
  postingCount: number;
}

export interface EntryBalanceAudit {
  entryId: string;
  payee: string;
  date: string;
  status: 'Posted' | 'Draft' | 'Pending Approval' | 'Rejected';
  isBalanced: boolean;
  currencies: CurrencyCode[];
  netInBase: number;
  residualsByCurrency: Record<string, number>;
}

export interface TrialBalanceResult {
  baseCurrency: CurrencyCode;
  accounts: TrialBalanceAccountRow[];
  currencySummaries: CurrencyTrialBalanceSummary[];
  entryAudits: EntryBalanceAudit[];
  totalDebitsInBase: number;
  totalCreditsInBase: number;
  residualInBase: number;
  isBalancedOverall: boolean;
  totalEntriesEvaluated: number;
  unbalancedEntryIds: string[];
  postedEntriesCount: number;
  pendingDraftsCount: number;
  includePendingDrafts: boolean;
}

/**
 * Deterministic Beancount Trial Balance & Per-Currency Entry Verifier:
 * - Audits each journal entry for double-entry conservation (Debits == Credits).
 * - Multi-currency entries (e.g. Spot FX conversions) are balanced via explicit cost/basis conversion.
 * - Groups account postings by currency to calculate exact debits, credits, and residuals per currency.
 * - Confirms overall ledger conservation in base currency and per native currency.
 * - Defaults to posted ledger entries only for formal trial balance (exclude unapproved drafts).
 */
export function calculateTrialBalance(
  entries: JournalEntry[],
  options?: {
    includePendingDrafts?: boolean;
    baseCurrency?: CurrencyCode;
  }
): TrialBalanceResult {
  const includeDrafts = options?.includePendingDrafts ?? false;
  const baseCurrency = options?.baseCurrency ?? 'USD';

  const postedEntriesCount = entries.filter((e) => e.status === 'Posted').length;
  const pendingDraftsCount = entries.filter(
    (e) => e.status === 'Draft' || e.status === 'Pending Approval'
  ).length;

  const filteredEntries = entries.filter((e) => {
    if (e.status === 'Rejected') return false;
    if (!includeDrafts && e.status !== 'Posted') return false;
    return true;
  });

  const accountCurrencyMap = new Map<string, {
    account: string;
    currency: CurrencyCode;
    debit: number;
    credit: number;
    count: number;
  }>();

  const currencySummaryMap = new Map<CurrencyCode, {
    totalDebits: number;
    totalCredits: number;
    accounts: Set<string>;
    postingCount: number;
  }>();

  const entryAudits: EntryBalanceAudit[] = [];
  const unbalancedEntryIds: string[] = [];

  let totalDebitsInBase = 0;
  let totalCreditsInBase = 0;

  for (const entry of filteredEntries) {
    const currenciesInEntry = new Set<CurrencyCode>();
    const residualsByCurrency: Record<string, number> = {};
    let entryNetInBase = 0;

    for (const p of entry.postings) {
      currenciesInEntry.add(p.currency);
      const currKey = p.currency;
      residualsByCurrency[currKey] = round2((residualsByCurrency[currKey] || 0) + p.amount);

      const accKey = `${p.account}__${p.currency}`;
      const existingAcc = accountCurrencyMap.get(accKey) || {
        account: p.account,
        currency: p.currency,
        debit: 0,
        credit: 0,
        count: 0,
      };

      if (p.amount > 0) {
        existingAcc.debit = round2(existingAcc.debit + p.amount);
      } else {
        existingAcc.credit = round2(existingAcc.credit + Math.abs(p.amount));
      }
      existingAcc.count += 1;
      accountCurrencyMap.set(accKey, existingAcc);

      const existingCurr = currencySummaryMap.get(p.currency) || {
        totalDebits: 0,
        totalCredits: 0,
        accounts: new Set<string>(),
        postingCount: 0,
      };

      if (p.amount > 0) {
        existingCurr.totalDebits = round2(existingCurr.totalDebits + p.amount);
      } else {
        existingCurr.totalCredits = round2(existingCurr.totalCredits + Math.abs(p.amount));
      }
      existingCurr.accounts.add(p.account);
      existingCurr.postingCount += 1;
      currencySummaryMap.set(p.currency, existingCurr);

      let amountInBase = 0;
      if (p.costBasis && p.costBasis.includes('@')) {
        const matchRate = p.costBasis.match(/@\s*([\d.]+)\s*([A-Za-z]{3})/);
        if (matchRate && matchRate[1] && matchRate[2]) {
          const customRate = parseFloat(matchRate[1]);
          const basisCurr = matchRate[2].toUpperCase() as CurrencyCode;
          const amountInBasis = p.amount * customRate;
          amountInBase = convertCurrency(amountInBasis, basisCurr, baseCurrency);
        } else {
          amountInBase = convertCurrency(p.amount, p.currency, baseCurrency);
        }
      } else {
        amountInBase = convertCurrency(p.amount, p.currency, baseCurrency);
      }

      entryNetInBase = round2(entryNetInBase + amountInBase);
      if (amountInBase > 0) {
        totalDebitsInBase = round2(totalDebitsInBase + amountInBase);
      } else {
        totalCreditsInBase = round2(totalCreditsInBase + Math.abs(amountInBase));
      }
    }

    const isSingleCurrency = currenciesInEntry.size === 1;
    const isBalanced = isSingleCurrency
      ? Math.abs(Object.values(residualsByCurrency)[0] || 0) < 0.01
      : Math.abs(entryNetInBase) < 0.05;

    if (!isBalanced) {
      unbalancedEntryIds.push(entry.id);
    }

    entryAudits.push({
      entryId: entry.id,
      payee: entry.payee,
      date: entry.date,
      status: entry.status,
      isBalanced,
      currencies: Array.from(currenciesInEntry),
      netInBase: entryNetInBase,
      residualsByCurrency,
    });
  }

  const accounts: TrialBalanceAccountRow[] = Array.from(accountCurrencyMap.values())
    .map((row) => ({
      account: row.account,
      currency: row.currency,
      debit: round2(row.debit),
      credit: round2(row.credit),
      net: round2(row.debit - row.credit),
      postingsCount: row.count,
    }))
    .sort((a, b) => a.account.localeCompare(b.account));

  const currencySummaries: CurrencyTrialBalanceSummary[] = Array.from(currencySummaryMap.entries())
    .map(([curr, data]) => {
      const residual = round2(data.totalDebits - data.totalCredits);
      return {
        currency: curr,
        totalDebits: round2(data.totalDebits),
        totalCredits: round2(data.totalCredits),
        residual,
        isBalanced: Math.abs(residual) < 0.01,
        accountCount: data.accounts.size,
        postingCount: data.postingCount,
      };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency));

  const residualInBase = round2(totalDebitsInBase - totalCreditsInBase);
  const allCurrencyLegsBalanced = currencySummaries.every((cs) => cs.isBalanced);
  const isBalancedOverall =
    unbalancedEntryIds.length === 0 &&
    Math.abs(residualInBase) < 0.05 &&
    allCurrencyLegsBalanced;

  return {
    baseCurrency,
    accounts,
    currencySummaries,
    entryAudits,
    totalDebitsInBase,
    totalCreditsInBase,
    residualInBase,
    isBalancedOverall,
    totalEntriesEvaluated: filteredEntries.length,
    unbalancedEntryIds,
    postedEntriesCount,
    pendingDraftsCount,
    includePendingDrafts: includeDrafts,
  };
}
