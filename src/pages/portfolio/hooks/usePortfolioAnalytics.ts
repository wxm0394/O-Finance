import { useState, useMemo, useCallback } from 'react';
import { CurrencyCode, FinancialAccount, PortfolioHolding, TransactionRecord } from '../../../types';
import { calculatePortfolioAttributionAndTLH, convertCurrency } from '../../../utils/finance';
import {
  ConcentrationHolding,
  CurrencyExposureSlice,
  ExposureSlice,
  PortfolioMetrics,
  PortfolioSortField,
} from '../types';

export interface UsePortfolioAnalyticsParams {
  accounts: FinancialAccount[];
  holdings: PortfolioHolding[];
  transactions: TransactionRecord[];
  baseCurrency: CurrencyCode;
}

export function usePortfolioAnalytics({
  accounts,
  holdings,
  transactions,
  baseCurrency,
}: UsePortfolioAnalyticsParams) {
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [marketFilter, setMarketFilter] = useState('ALL');
  const [assetTypeFilter, setAssetTypeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<PortfolioSortField>('marketValue');
  const [sortDesc, setSortDesc] = useState(true);

  const toggleSort = useCallback((field: PortfolioSortField) => {
    setSortBy((prevField) => {
      if (prevField === field) {
        setSortDesc((prev) => !prev);
        return prevField;
      }
      setSortDesc(true);
      return field;
    });
  }, []);

  const filteredHoldings = useMemo(() => {
    return holdings
      .filter((h) => {
        if (accountFilter !== 'ALL' && h.accountId !== accountFilter) return false;
        if (marketFilter !== 'ALL' && h.market !== marketFilter) return false;
        if (assetTypeFilter !== 'ALL' && h.assetType !== assetTypeFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const valA =
          sortBy === 'returnPct'
            ? a.returnPct
            : convertCurrency(a[sortBy], a.currency, baseCurrency);
        const valB =
          sortBy === 'returnPct'
            ? b.returnPct
            : convertCurrency(b[sortBy], b.currency, baseCurrency);
        return sortDesc ? valB - valA : valA - valB;
      });
  }, [holdings, accountFilter, marketFilter, assetTypeFilter, sortBy, sortDesc, baseCurrency]);

  const portfolioMetrics: PortfolioMetrics = useMemo(() => {
    let totalMarketVal = 0;
    let totalCostBasis = 0;
    let totalRealized = 0;
    let totalDividends = 0;

    for (const h of holdings) {
      totalMarketVal += convertCurrency(h.marketValue, h.currency, baseCurrency);
      totalCostBasis += convertCurrency(h.costBasisTotal, h.currency, baseCurrency);
      totalRealized += convertCurrency(h.realizedPnLYTD, h.currency, baseCurrency);
      totalDividends += convertCurrency(h.dividendsYTD, h.currency, baseCurrency);
    }

    const unrealizedPnL = totalMarketVal - totalCostBasis;
    const returnPct = totalCostBasis > 0 ? (unrealizedPnL / totalCostBasis) * 100 : 0;

    return {
      totalMarketVal,
      totalCostBasis,
      unrealizedPnL,
      returnPct,
      totalRealized,
      totalDividends,
    };
  }, [holdings, baseCurrency]);

  const sectorExposure: ExposureSlice[] = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.sector] = (map[h.sector] || 0) + val;
    }
    const total = portfolioMetrics.totalMarketVal || 1;
    return Object.entries(map)
      .map(([name, val]) => ({
        name,
        val: Math.round(val),
        pct: Number(((val / total) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.pct - a.pct);
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const countryExposure: ExposureSlice[] = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.country] = (map[h.country] || 0) + val;
    }
    const total = portfolioMetrics.totalMarketVal || 1;
    return Object.entries(map)
      .map(([name, val]) => ({
        name,
        val: Math.round(val),
        pct: Number(((val / total) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.pct - a.pct);
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const currencyExposure: CurrencyExposureSlice[] = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.currency] = (map[h.currency] || 0) + val;
    }
    const total = portfolioMetrics.totalMarketVal || 1;
    return Object.entries(map).map(([ccy, val]) => ({
      ccy,
      val,
      pct: Number(((val / total) * 100).toFixed(2)),
    }));
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const topConcentrationHoldings: ConcentrationHolding[] = useMemo(() => {
    const total = portfolioMetrics.totalMarketVal || 1;
    return holdings
      .map((h) => {
        const valBase = convertCurrency(h.marketValue, h.currency, baseCurrency);
        const weight = ((valBase / total) * 100).toFixed(2);
        return { holding: h, valBase, weight, isOverCap: Number(weight) > 12.0 };
      })
      .sort((a, b) => b.valBase - a.valBase)
      .slice(0, 10);
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const beancountAnalytics = useMemo(
    () => calculatePortfolioAttributionAndTLH(accounts, holdings, transactions, baseCurrency),
    [accounts, holdings, transactions, baseCurrency]
  );

  return {
    accountFilter,
    setAccountFilter,
    marketFilter,
    setMarketFilter,
    assetTypeFilter,
    setAssetTypeFilter,
    sortBy,
    sortDesc,
    toggleSort,
    filteredHoldings,
    portfolioMetrics,
    sectorExposure,
    countryExposure,
    currencyExposure,
    topConcentrationHoldings,
    beancountAnalytics,
  };
}
