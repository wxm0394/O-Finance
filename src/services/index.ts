/**
 * Compatibility facade for O-Finance domain services.
 * All consumers importing from `src/services` continue to work unchanged.
 */
export {
  type AssistantRunRequestPayload,
  type AssistantDemoSnapshotContext,
  type AssistantRunResponsePayload,
  toAssistantTaskLogDto,
  fromAssistantTaskLogDto,
  executeDeterministicDemoAssistantRun,
} from './assistantDemoAdapter';

export {
  AccountService,
  TransactionService,
  LedgerService,
  PortfolioService,
  SyncService,
} from './coreServices';

export {
  MarketDataService,
  ResearchService,
} from './marketResearchServices';

export {
  AssistantService,
  ApprovalService,
  AuditService,
} from './assistantGovernanceServices';

export { BrokerageService } from './brokerageService';

export {
  type HorizonStatus,
  type HorizonBriefingItem,
  type HorizonBriefing,
  HorizonService,
} from './horizonService';
