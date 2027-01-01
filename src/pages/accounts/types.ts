export interface BrokerageStatusState {
  gateway_status: string;
  port: number;
  session_authenticated: boolean;
  schwab_oauth_status: string;
  ibkr_config: {
    gateway_url: string;
    flex_token_masked: string;
    flex_query_id: string;
    account_id: string;
  };
  schwab_config: {
    app_key_masked: string;
    app_secret_masked: string;
    callback_url: string;
    account_id: string;
  };
  console_logs: string[];
}

export interface StagingOrderFormState {
  broker: string;
  account_id: string;
  symbol: string;
  side: string;
  quantity: number;
  order_type?: string;
  limit_price?: number;
  dry_run?: boolean;
}

export const DEFAULT_BROKERAGE_STATUS: BrokerageStatusState = {
  gateway_status: 'STOPPED',
  port: 5055,
  session_authenticated: false,
  schwab_oauth_status: 'UNCONFIGURED',
  ibkr_config: {
    gateway_url: 'https://127.0.0.1:5055',
    flex_token_masked: '****',
    flex_query_id: '',
    account_id: 'U12345678',
  },
  schwab_config: {
    app_key_masked: '****',
    app_secret_masked: '****',
    callback_url: 'http://127.0.0.1:8000/api/v1/brokerage/schwab/callback',
    account_id: 'SCHW-998877',
  },
  console_logs: [],
};

export const DEFAULT_STAGING_ORDER: StagingOrderFormState = {
  broker: 'IBKR',
  account_id: 'U12345678',
  symbol: 'NVDA',
  side: 'BUY',
  quantity: 10,
  order_type: 'LIMIT',
  limit_price: 135.0,
  dry_run: true,
};
