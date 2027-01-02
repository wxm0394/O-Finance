import { CurrencyCode } from '../types';
import { TrialBalanceAccountRow, convertCurrency, formatCurrency } from './finance';

export interface AccountTreeChild {
  name: string;
  balance: string;
}

export interface AccountTreeGroup {
  root: string;
  balanceFormatted: string;
  children: AccountTreeChild[];
}

const ROOT_ORDER = ['Assets', 'Liabilities', 'Equity', 'Income', 'Expenses'];

/**
 * Dynamically build a Beancount Chart of Accounts hierarchy tree from live
 * TrialBalanceAccountRow records, aggregating root-class totals in `baseCurrency`.
 */
export function buildAccountHierarchyTree(
  rows: TrialBalanceAccountRow[],
  baseCurrency: CurrencyCode
): AccountTreeGroup[] {
  if (!rows.length) {
    return [];
  }

  const byRoot = new Map<
    string,
    {
      totalInBase: number;
      children: AccountTreeChild[];
    }
  >();

  for (const row of rows) {
    const root = row.account.split(':')[0]?.trim() || 'Other';
    const netInBase = convertCurrency(row.net, row.currency, baseCurrency);
    const nativeFormatted = formatCurrency(row.net, row.currency);
    const balance =
      row.currency === baseCurrency
        ? nativeFormatted
        : `${nativeFormatted} (${formatCurrency(netInBase, baseCurrency)})`;

    const existing = byRoot.get(root);
    if (existing) {
      existing.totalInBase += netInBase;
      existing.children.push({ name: row.account, balance });
    } else {
      byRoot.set(root, {
        totalInBase: netInBase,
        children: [{ name: row.account, balance }],
      });
    }
  }

  const orderedRoots = Array.from(byRoot.keys()).sort((a, b) => {
    const idxA = ROOT_ORDER.indexOf(a);
    const idxB = ROOT_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  return orderedRoots.map((root) => {
    const group = byRoot.get(root)!;
    const sortedChildren = [...group.children].sort((a, b) => a.name.localeCompare(b.name));
    return {
      root,
      balanceFormatted: formatCurrency(group.totalInBase, baseCurrency),
      children: sortedChildren,
    };
  });
}
