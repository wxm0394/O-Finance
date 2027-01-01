export type AccountingView = 'ledger' | 'statements' | 'reconciliation';

export type CurrencyFilter = 'ALL' | 'USD' | 'GBP' | 'EUR' | 'CNY';

export interface CsvImportResult {
  totalRows: number;
  postedCount: number;
  queuedCount: number;
}

export interface AccountTreeChild {
  name: string;
  balance: string;
}

export interface AccountTreeGroup {
  root: string;
  balanceUSD: string;
  children: AccountTreeChild[];
}

export interface PipelineStep {
  step: string;
  desc: string;
}
