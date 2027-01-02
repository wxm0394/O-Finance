export type AccountingView = 'ledger' | 'statements' | 'reconciliation';

export type CurrencyFilter = 'ALL' | 'USD' | 'GBP' | 'EUR' | 'CNY';

export interface CsvImportResult {
  totalRows: number;
  postedCount: number;
  queuedCount: number;
}

export type { AccountTreeChild, AccountTreeGroup } from '../../utils/accountTree';

export interface PipelineStep {
  step: string;
  desc: string;
}
