import { PipelineStep } from './types';

export const PIPELINE_STEPS: PipelineStep[] = [
  { step: '1. Raw Transaction', desc: 'Plaid / Flex XML / PSD2 JSON' },
  { step: '2. Normalization', desc: 'UTC Timestamp & ISO Currency' },
  { step: '3. Classification', desc: 'Payee & Account Mapping' },
  { step: '4. Journal Draft', desc: 'Beancount Double-Entry' },
  { step: '5. Validation', desc: 'Sum(Postings) == 0.00 Check' },
  { step: '6. Human Approval', desc: 'Confidence < 0.85 Gate' },
  { step: '7. Ledger Posting', desc: 'Append to main.beancount' },
];
