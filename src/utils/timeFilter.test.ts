import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTimeFilter,
  matchesTimeFilter,
  canStepTimeFilter,
  stepTimeFilter,
  groupJournalEntriesByInterval,
} from './timeFilter';
import { JournalEntry } from '../types';
import { buildAccountHierarchyTree } from './accountTree';

test('parseTimeFilter parses single periods (year, quarter, month, day) with leap-year accuracy', () => {
  const y = parseTimeFilter('2026');
  assert.equal(y.status, 'valid');
  if (y.status === 'valid') {
    assert.equal(y.start, '2026-01-01');
    assert.equal(y.end, '2026-12-31');
    assert.equal(y.granularity, 'year');
    assert.equal(y.isSinglePeriod, true);
  }

  const q = parseTimeFilter('2026-q4');
  assert.equal(q.status, 'valid');
  if (q.status === 'valid') {
    assert.equal(q.start, '2026-10-01');
    assert.equal(q.end, '2026-12-31');
    assert.equal(q.normalized, '2026-Q4');
    assert.equal(q.granularity, 'quarter');
    assert.equal(q.isSinglePeriod, true);
  }

  const leapFeb = parseTimeFilter('2024-02');
  assert.equal(leapFeb.status, 'valid');
  if (leapFeb.status === 'valid') {
    assert.equal(leapFeb.start, '2024-02-01');
    assert.equal(leapFeb.end, '2024-02-29');
  }

  const nonLeapFeb = parseTimeFilter('2026-02');
  assert.equal(nonLeapFeb.status, 'valid');
  if (nonLeapFeb.status === 'valid') {
    assert.equal(nonLeapFeb.start, '2026-02-01');
    assert.equal(nonLeapFeb.end, '2026-02-28');
  }

  const day = parseTimeFilter('2026-10-28');
  assert.equal(day.status, 'valid');
  if (day.status === 'valid') {
    assert.equal(day.start, '2026-10-28');
    assert.equal(day.end, '2026-10-28');
    assert.equal(day.granularity, 'day');
    assert.equal(day.isSinglePeriod, true);
  }
});

test('parseTimeFilter parses closed and open ranges and rejects invalid syntax or inverted dates', () => {
  const closedDash = parseTimeFilter('2026-01 - 2026-03');
  assert.equal(closedDash.status, 'valid');
  if (closedDash.status === 'valid') {
    assert.equal(closedDash.start, '2026-01-01');
    assert.equal(closedDash.end, '2026-03-31');
    assert.equal(closedDash.isSinglePeriod, false);
  }

  const closedDots = parseTimeFilter('2025-Q4..2026-Q1');
  assert.equal(closedDots.status, 'valid');
  if (closedDots.status === 'valid') {
    assert.equal(closedDots.start, '2025-10-01');
    assert.equal(closedDots.end, '2026-03-31');
    assert.equal(closedDots.isSinglePeriod, false);
  }

  const openStart = parseTimeFilter('2026-10 -');
  assert.equal(openStart.status, 'valid');
  if (openStart.status === 'valid') {
    assert.equal(openStart.start, '2026-10-01');
    assert.equal(openStart.end, null);
  }

  const openEnd = parseTimeFilter('- 2026-10-15');
  assert.equal(openEnd.status, 'valid');
  if (openEnd.status === 'valid') {
    assert.equal(openEnd.start, null);
    assert.equal(openEnd.end, '2026-10-15');
  }

  assert.equal(parseTimeFilter('').status, 'empty');
  assert.equal(parseTimeFilter('2026-02-29').status, 'invalid');
  assert.equal(parseTimeFilter('2026-Q5').status, 'invalid');
  assert.equal(parseTimeFilter('2026-13').status, 'invalid');
  assert.equal(parseTimeFilter('2026-10 - 2026-01').status, 'invalid');
  assert.equal(parseTimeFilter('not-a-date').status, 'invalid');
});

test('matchesTimeFilter filters dates inclusively and stays non-destructive while typing invalid input', () => {
  assert.equal(matchesTimeFilter('2026-10-15', ''), true);
  assert.equal(matchesTimeFilter('2026-10-15', '2026-1'), true); // invalid/incomplete does not blank table
  assert.equal(matchesTimeFilter('2026-10-15', '2026-10'), true);
  assert.equal(matchesTimeFilter('2026-10-15T14:30:00Z', '2026-10'), true);
  assert.equal(matchesTimeFilter('2026-11-01', '2026-10'), false);
  assert.equal(matchesTimeFilter('2026-10-01', '2026-Q4'), true);
  assert.equal(matchesTimeFilter('2026-09-30', '2026-Q4'), false);
  assert.equal(matchesTimeFilter('2026-05-01', '2026-01 - 2026-06'), true);
  assert.equal(matchesTimeFilter('2026-07-01', '2026-01 - 2026-06'), false);
});

test('stepTimeFilter steps single periods backward and forward across calendar boundaries', () => {
  assert.equal(canStepTimeFilter('2026-10'), true);
  assert.equal(canStepTimeFilter('2026-01 - 2026-10'), false);
  assert.equal(canStepTimeFilter(''), false);

  assert.equal(stepTimeFilter('2026', -1), '2025');
  assert.equal(stepTimeFilter('2026', 1), '2027');

  assert.equal(stepTimeFilter('2026-Q1', -1), '2025-Q4');
  assert.equal(stepTimeFilter('2026-Q4', 1), '2027-Q1');

  assert.equal(stepTimeFilter('2026-01', -1), '2025-12');
  assert.equal(stepTimeFilter('2026-12', 1), '2027-01');

  assert.equal(stepTimeFilter('2024-02-28', 1), '2024-02-29');
  assert.equal(stepTimeFilter('2024-03-01', -1), '2024-02-29');
  assert.equal(stepTimeFilter('2026-03-01', -1), '2026-02-28');
  assert.equal(stepTimeFilter('2026-01 - 2026-03', 1), null);
});

test('groupJournalEntriesByInterval groups entries by month, quarter, and year with per-currency volume totals', () => {
  const entries: JournalEntry[] = [
    {
      id: 'JE-1',
      date: '2025-12-20',
      flag: '*',
      payee: 'Employer',
      narration: 'Dec Salary',
      postings: [
        { account: 'Assets:Bank', amount: 5000, currency: 'USD' },
        { account: 'Income:Salary', amount: -5000, currency: 'USD' },
      ],
      status: 'Posted',
      rawBeancount: '',
      sourceDocument: 'payroll.pdf',
    },
    {
      id: 'JE-2',
      date: '2026-10-05',
      flag: '*',
      payee: 'Landlord',
      narration: 'Oct Rent',
      postings: [
        { account: 'Expenses:Rent', amount: 2000, currency: 'USD' },
        { account: 'Assets:Bank', amount: -2000, currency: 'USD' },
      ],
      status: 'Posted',
      rawBeancount: '',
      sourceDocument: 'rent.pdf',
    },
    {
      id: 'JE-3',
      date: '2026-10-20',
      flag: '*',
      payee: 'Cloud Vendor',
      narration: 'Oct Server',
      postings: [
        { account: 'Expenses:Cloud', amount: 300, currency: 'CNY' },
        { account: 'Assets:CNY', amount: -300, currency: 'CNY' },
      ],
      status: 'Posted',
      rawBeancount: '',
      sourceDocument: 'invoice.pdf',
    },
    {
      id: 'JE-4',
      date: '2026-11-02',
      flag: '*',
      payee: 'Broker',
      narration: 'Nov Deposit',
      postings: [
        { account: 'Assets:IBKR', amount: 1500, currency: 'USD' },
        { account: 'Assets:Bank', amount: -1500, currency: 'USD' },
      ],
      status: 'Posted',
      rawBeancount: '',
      sourceDocument: 'ach.pdf',
    },
  ];

  const byMonth = groupJournalEntriesByInterval(entries, 'month');
  assert.deepEqual(
    byMonth.map((g) => g.key),
    ['2026-11', '2026-10', '2025-12']
  );
  assert.equal(byMonth[1].entryCount, 2);
  assert.deepEqual(byMonth[1].currencyTotals, [
    { currency: 'CNY', debitTotal: 300 },
    { currency: 'USD', debitTotal: 2000 },
  ]);

  const byQuarter = groupJournalEntriesByInterval(entries, 'quarter');
  assert.deepEqual(
    byQuarter.map((g) => g.key),
    ['2026-Q4', '2025-Q4']
  );
  assert.equal(byQuarter[0].entryCount, 3);
  assert.deepEqual(byQuarter[0].currencyTotals, [
    { currency: 'CNY', debitTotal: 300 },
    { currency: 'USD', debitTotal: 3500 },
  ]);

  const byYear = groupJournalEntriesByInterval(entries, 'year');
  assert.deepEqual(
    byYear.map((g) => g.key),
    ['2026', '2025']
  );

  const flat = groupJournalEntriesByInterval(entries, 'none');
  assert.equal(flat.length, 1);
  assert.equal(flat[0].entryCount, 4);
});

test('buildAccountHierarchyTree aggregates live trial balance rows by Beancount root class', () => {
  const tree = buildAccountHierarchyTree(
    [
      { account: 'Expenses:Rent', currency: 'USD', debit: 2000, credit: 0, net: 2000, postingsCount: 1 },
      { account: 'Assets:Banks:EUR', currency: 'EUR', debit: 1000, credit: 0, net: 1000, postingsCount: 1 },
      { account: 'Assets:Banks:US', currency: 'USD', debit: 5000, credit: 0, net: 5000, postingsCount: 1 },
      { account: 'Income:Salary', currency: 'USD', debit: 0, credit: 7000, net: -7000, postingsCount: 1 },
    ],
    'USD'
  );

  assert.deepEqual(
    tree.map((g) => g.root),
    ['Assets', 'Income', 'Expenses']
  );
  // Assets: 5000 USD + 1000 EUR (1092 USD) = $6,092.00
  assert.equal(tree[0].balanceFormatted, '$6,092.00');
  assert.equal(tree[0].children.length, 2);
  assert.equal(tree[0].children[0].name, 'Assets:Banks:EUR');
  assert.equal(tree[0].children[0].balance, '€1,000.00 ($1,092.00)');
  assert.equal(tree[1].balanceFormatted, '-$7,000.00');
  assert.equal(tree[2].balanceFormatted, '$2,000.00');
  assert.deepEqual(buildAccountHierarchyTree([], 'USD'), []);
});
