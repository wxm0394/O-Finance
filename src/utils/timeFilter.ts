import { CurrencyCode, JournalEntry } from '../types';

export type TimeFilterGranularity = 'year' | 'quarter' | 'month' | 'day';

export type JournalGroupInterval = 'none' | 'month' | 'quarter' | 'year';

export type ParsedTimeFilter =
  | {
      status: 'empty';
      raw: string;
      isSinglePeriod: false;
    }
  | {
      status: 'invalid';
      raw: string;
      error: string;
      isSinglePeriod: false;
    }
  | {
      status: 'valid';
      raw: string;
      start: string | null; // inclusive YYYY-MM-DD
      end: string | null;   // inclusive YYYY-MM-DD
      granularity?: TimeFilterGranularity;
      isSinglePeriod: boolean;
      normalized: string;
    };

export interface JournalEntryGroup {
  key: string;
  label: string;
  entries: JournalEntry[];
  entryCount: number;
  currencyTotals: { currency: CurrencyCode; debitTotal: number }[];
}

interface ParsedAtom {
  granularity: TimeFilterGranularity;
  year: number;
  quarter?: number;
  month?: number;
  day?: number;
  start: string;
  end: string;
  normalized: string;
}

const YEAR_RE = /^(\d{4})$/;
const QUARTER_RE = /^(\d{4})-[Qq]([1-4])$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseSinglePeriodAtom(token: string): ParsedAtom | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  let m = YEAR_RE.exec(trimmed);
  if (m) {
    const year = Number(m[1]);
    if (year < 1900 || year > 2999) return null;
    const yStr = pad4(year);
    return {
      granularity: 'year',
      year,
      start: `${yStr}-01-01`,
      end: `${yStr}-12-31`,
      normalized: yStr,
    };
  }

  m = QUARTER_RE.exec(trimmed);
  if (m) {
    const year = Number(m[1]);
    const quarter = Number(m[2]);
    if (year < 1900 || year > 2999) return null;
    const startMonth = (quarter - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    const yStr = pad4(year);
    return {
      granularity: 'quarter',
      year,
      quarter,
      start: `${yStr}-${pad2(startMonth)}-01`,
      end: `${yStr}-${pad2(endMonth)}-${pad2(daysInMonth(year, endMonth))}`,
      normalized: `${yStr}-Q${quarter}`,
    };
  }

  m = MONTH_RE.exec(trimmed);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (year < 1900 || year > 2999 || month < 1 || month > 12) return null;
    const yStr = pad4(year);
    const mStr = pad2(month);
    return {
      granularity: 'month',
      year,
      month,
      start: `${yStr}-${mStr}-01`,
      end: `${yStr}-${mStr}-${pad2(daysInMonth(year, month))}`,
      normalized: `${yStr}-${mStr}`,
    };
  }

  m = DAY_RE.exec(trimmed);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (year < 1900 || year > 2999 || month < 1 || month > 12) return null;
    const maxDay = daysInMonth(year, month);
    if (day < 1 || day > maxDay) return null;
    const dateStr = `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
    return {
      granularity: 'day',
      year,
      month,
      day,
      start: dateStr,
      end: dateStr,
      normalized: dateStr,
    };
  }

  return null;
}

/**
 * Parse a Fava-style lexical time filter expression.
 * Supported forms:
 * - Single period: YYYY, YYYY-Q1..Q4, YYYY-MM, YYYY-MM-DD
 * - Closed range:  <period> - <period>, <period> to <period>, <period>..<period>
 * - Open range:    <period> - , - <period>, <period>.. , ..<period>
 */
export function parseTimeFilter(expr: string): ParsedTimeFilter {
  const raw = expr ?? '';
  const trimmed = raw.trim();

  if (!trimmed) {
    return { status: 'empty', raw, isSinglePeriod: false };
  }

  // First try single period
  const single = parseSinglePeriodAtom(trimmed);
  if (single) {
    return {
      status: 'valid',
      raw,
      start: single.start,
      end: single.end,
      granularity: single.granularity,
      isSinglePeriod: true,
      normalized: single.normalized,
    };
  }

  // Try range separators: " - ", " to ", "..", or leading/trailing "- " / " -"
  let leftRaw: string | null = null;
  let rightRaw: string | null = null;

  if (trimmed.includes('..')) {
    const parts = trimmed.split('..');
    if (parts.length !== 2) {
      return {
        status: 'invalid',
        raw,
        error: 'Invalid range syntax (expected start..end)',
        isSinglePeriod: false,
      };
    }
    leftRaw = parts[0].trim();
    rightRaw = parts[1].trim();
  } else if (/\s+to\s+/i.test(trimmed)) {
    const parts = trimmed.split(/\s+to\s+/i);
    if (parts.length !== 2) {
      return {
        status: 'invalid',
        raw,
        error: 'Invalid range syntax (expected start to end)',
        isSinglePeriod: false,
      };
    }
    leftRaw = parts[0].trim();
    rightRaw = parts[1].trim();
  } else if (/\s+-\s+/.test(trimmed)) {
    const parts = trimmed.split(/\s+-\s+/);
    if (parts.length !== 2) {
      return {
        status: 'invalid',
        raw,
        error: 'Invalid range syntax (expected start - end)',
        isSinglePeriod: false,
      };
    }
    leftRaw = parts[0].trim();
    rightRaw = parts[1].trim();
  } else if (trimmed.startsWith('-')) {
    leftRaw = '';
    rightRaw = trimmed.slice(1).trim();
  } else if (trimmed.endsWith('-')) {
    leftRaw = trimmed.slice(0, -1).trim();
    rightRaw = '';
  }

  if (leftRaw !== null && rightRaw !== null) {
    if (!leftRaw && !rightRaw) {
      return {
        status: 'invalid',
        raw,
        error: 'Range must include at least a start or end period',
        isSinglePeriod: false,
      };
    }

    const leftAtom = leftRaw ? parseSinglePeriodAtom(leftRaw) : null;
    const rightAtom = rightRaw ? parseSinglePeriodAtom(rightRaw) : null;

    if (leftRaw && !leftAtom) {
      return {
        status: 'invalid',
        raw,
        error: `Invalid start period: "${leftRaw}"`,
        isSinglePeriod: false,
      };
    }
    if (rightRaw && !rightAtom) {
      return {
        status: 'invalid',
        raw,
        error: `Invalid end period: "${rightRaw}"`,
        isSinglePeriod: false,
      };
    }

    const start = leftAtom ? leftAtom.start : null;
    const end = rightAtom ? rightAtom.end : null;

    if (start && end && start > end) {
      return {
        status: 'invalid',
        raw,
        error: 'Start period must be on or before end period',
        isSinglePeriod: false,
      };
    }

    const normalized = `${leftAtom ? leftAtom.normalized : ''} - ${rightAtom ? rightAtom.normalized : ''}`.trim();

    return {
      status: 'valid',
      raw,
      start,
      end,
      isSinglePeriod: false,
      normalized,
    };
  }

  return {
    status: 'invalid',
    raw,
    error: 'Use YYYY, YYYY-Q1..Q4, YYYY-MM, YYYY-MM-DD, or start - end',
    isSinglePeriod: false,
  };
}

/**
 * Returns true if `dateStr` (YYYY-MM-DD or ISO timestamp) satisfies the filter.
 * Empty or invalid expressions match all entries so live typing does not blank the table.
 */
export function matchesTimeFilter(
  dateStr: string,
  exprOrParsed: string | ParsedTimeFilter
): boolean {
  const parsed = typeof exprOrParsed === 'string' ? parseTimeFilter(exprOrParsed) : exprOrParsed;
  if (parsed.status !== 'valid') {
    return true;
  }
  const isoDay = (dateStr || '').trim().slice(0, 10);
  if (!DAY_RE.test(isoDay)) {
    return false;
  }
  if (parsed.start && isoDay < parsed.start) return false;
  if (parsed.end && isoDay > parsed.end) return false;
  return true;
}

/**
 * Returns true if the expression represents a single calendar period that can step prev/next.
 */
export function canStepTimeFilter(expr: string): boolean {
  const parsed = parseTimeFilter(expr);
  return parsed.status === 'valid' && parsed.isSinglePeriod;
}

/**
 * Step a single-period time filter backward (-1) or forward (+1).
 * Returns null if the expression is empty, invalid, or a multi-period range.
 */
export function stepTimeFilter(expr: string, delta: -1 | 1): string | null {
  const atom = parseSinglePeriodAtom(expr);
  if (!atom) return null;

  if (atom.granularity === 'year') {
    const nextYear = atom.year + delta;
    if (nextYear < 1900 || nextYear > 2999) return null;
    return pad4(nextYear);
  }

  if (atom.granularity === 'quarter' && atom.quarter !== undefined) {
    const totalQuarters = atom.year * 4 + (atom.quarter - 1) + delta;
    const nextYear = Math.floor(totalQuarters / 4);
    const nextQuarter = ((totalQuarters % 4) + 4) % 4 + 1;
    if (nextYear < 1900 || nextYear > 2999) return null;
    return `${pad4(nextYear)}-Q${nextQuarter}`;
  }

  if (atom.granularity === 'month' && atom.month !== undefined) {
    const totalMonths = atom.year * 12 + (atom.month - 1) + delta;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
    if (nextYear < 1900 || nextYear > 2999) return null;
    return `${pad4(nextYear)}-${pad2(nextMonth)}`;
  }

  if (atom.granularity === 'day' && atom.month !== undefined && atom.day !== undefined) {
    const d = new Date(Date.UTC(atom.year, atom.month - 1, atom.day + delta));
    const nextYear = d.getUTCFullYear();
    if (nextYear < 1900 || nextYear > 2999) return null;
    return `${pad4(nextYear)}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  }

  return null;
}

function getIntervalKeyAndLabel(
  dateStr: string,
  interval: Exclude<JournalGroupInterval, 'none'>
): { key: string; label: string } {
  const isoDay = (dateStr || '').trim().slice(0, 10);
  const m = DAY_RE.exec(isoDay);
  if (!m) {
    return { key: 'UNKNOWN', label: 'Unknown Date' };
  }
  const year = m[1];
  const monthNum = Number(m[2]);

  if (interval === 'year') {
    return { key: year, label: year };
  }
  if (interval === 'quarter') {
    const q = Math.floor((monthNum - 1) / 3) + 1;
    return { key: `${year}-Q${q}`, label: `${year} Q${q}` };
  }
  return { key: `${year}-${m[2]}`, label: `${year}-${m[2]}` };
}

function computeGroupCurrencyTotals(
  entries: JournalEntry[]
): { currency: CurrencyCode; debitTotal: number }[] {
  const totals = new Map<CurrencyCode, number>();
  for (const entry of entries) {
    for (const posting of entry.postings) {
      if (posting.amount > 0) {
        totals.set(
          posting.currency,
          (totals.get(posting.currency) ?? 0) + posting.amount
        );
      }
    }
  }
  return Array.from(totals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, debitTotal]) => ({
      currency,
      debitTotal: Math.round((debitTotal + Number.EPSILON) * 100) / 100,
    }));
}

/**
 * Group journal entries by month, quarter, or year (or keep flat when interval === 'none').
 * Groups are sorted in reverse chronological order (newest period first).
 */
export function groupJournalEntriesByInterval(
  entries: JournalEntry[],
  interval: JournalGroupInterval
): JournalEntryGroup[] {
  if (interval === 'none') {
    return [
      {
        key: 'ALL',
        label: 'All Entries',
        entries,
        entryCount: entries.length,
        currencyTotals: computeGroupCurrencyTotals(entries),
      },
    ];
  }

  const groupMap = new Map<string, { label: string; entries: JournalEntry[] }>();
  for (const entry of entries) {
    const { key, label } = getIntervalKeyAndLabel(entry.date, interval);
    const existing = groupMap.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      groupMap.set(key, { label, entries: [entry] });
    }
  }

  return Array.from(groupMap.entries())
    .sort(([keyA], [keyB]) => keyB.localeCompare(keyA))
    .map(([key, value]) => ({
      key,
      label: value.label,
      entries: value.entries,
      entryCount: value.entries.length,
      currencyTotals: computeGroupCurrencyTotals(value.entries),
    }));
}
