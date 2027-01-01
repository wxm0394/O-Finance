import { AccountTreeGroup, PipelineStep } from './types';

export const ACCOUNT_TREE: AccountTreeGroup[] = [
  {
    root: 'Assets',
    balanceUSD: '$820,832.00',
    children: [
      { name: 'Assets:Banks:Checking (US / UK)', balance: '$105,620.00 eqv' },
      { name: 'Assets:Banks:Savings (Frankfurt EUR)', balance: '€45,000.00 ($49,140.00)' },
      { name: 'Assets:Investments:InteractiveBrokers', balance: '$340,930.00' },
      { name: 'Assets:Investments:Schwab', balance: '$212,850.00' },
      { name: 'Assets:Investments:Firstrade', balance: '$81,170.00' },
      { name: 'Assets:Investments:EUBankDepot', balance: '€28,500.00 ($31,122.00)' },
    ],
  },
  {
    root: 'Liabilities',
    balanceUSD: '-$5,822.65',
    children: [
      { name: 'Liabilities:CreditCards:USBankReserve', balance: '-$3,420.00' },
      { name: 'Liabilities:CreditCards:UKSterlingCard', balance: '-£850.00 (-$1,092.25)' },
      { name: 'Liabilities:Loans:EUMarginLine', balance: '-€1,200.00 (-$1,310.40)' },
    ],
  },
  {
    root: 'Income (YTD Simulated)',
    balanceUSD: '-$294,180.00',
    children: [
      { name: 'Income:Salary (QuantCore & Advisory)', balance: '-$268,400.00' },
      { name: 'Income:Dividends (IBKR, Schwab, Firstrade)', balance: '-$12,979.00' },
      { name: 'Income:Interest (Treasury & ECB Deposit)', balance: '-$4,851.00' },
      { name: 'Income:CapitalGains (Realized YTD)', balance: '-$7,950.00' },
    ],
  },
  {
    root: 'Expenses (YTD Simulated)',
    balanceUSD: '$129,485.00',
    children: [
      { name: 'Expenses:Housing (London & US Lease)', balance: '$42,600.00' },
      { name: 'Expenses:Taxes (IRS EFTPS & Foreign Withholding)', balance: '$54,120.00' },
      { name: 'Expenses:Shopping & Cloud Infrastructure', balance: '$14,890.00' },
      { name: 'Expenses:Food & Dining', balance: '$8,940.00' },
      { name: 'Expenses:Transport (BA & Deutsche Bahn)', balance: '$4,820.00' },
      { name: 'Expenses:Healthcare (Executive Diagnostics)', balance: '$2,640.00' },
      { name: 'Expenses:Fees (Commissions, FX & Market Data)', balance: '$1,475.00' },
    ],
  },
  {
    root: 'Equity',
    balanceUSD: '-$650,314.35',
    children: [
      { name: 'Equity:OpeningBalances (2025-01-01)', balance: '-$650,314.35' },
    ],
  },
];

export const PIPELINE_STEPS: PipelineStep[] = [
  { step: '1. Raw Transaction', desc: 'Plaid / Flex XML / PSD2 JSON' },
  { step: '2. Normalization', desc: 'UTC Timestamp & ISO Currency' },
  { step: '3. Classification', desc: 'Payee & Account Mapping' },
  { step: '4. Journal Draft', desc: 'Beancount Double-Entry' },
  { step: '5. Validation', desc: 'Sum(Postings) == 0.00 Check' },
  { step: '6. Human Approval', desc: 'Confidence < 0.85 Gate' },
  { step: '7. Ledger Posting', desc: 'Append to main.beancount' },
];
