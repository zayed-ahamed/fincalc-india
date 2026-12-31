import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  Sliders,
  Receipt,
  ShieldAlert,
  Target,
  Info,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  Moon,
  Sun,
  RefreshCw,
} from 'lucide-react';

// 2026 Indian Stock Market Statutory Rates (NSE / BSE)
const STATUTORY_RATES = {
  intraday: {
    label: 'Equity Intraday',
    sttBuy: 0,
    sttSell: 0.00025, // 0.025% on Sell side only
    sttDesc: '0.025% on Sell side only',
    etc: { NSE: 0.0000307, BSE: 0.0000375 },
    stampBuy: 0.00003, // 0.003% on Buy side only
    stampDesc: '0.003% on Buy side only',
    dpCharge: 0,
  },
  delivery: {
    label: 'Equity Delivery',
    sttBuy: 0.001, // 0.1% on both Buy & Sell
    sttSell: 0.001,
    sttDesc: '0.1% on both Buy & Sell sides',
    etc: { NSE: 0.0000307, BSE: 0.0000375 },
    stampBuy: 0.00015, // 0.015% on Buy side only
    stampDesc: '0.015% on Buy side only',
    dpCharge: 15.93, // Typical CDSL/NSDL DP charge incl. GST per scrip on sell
  },
  futures: {
    label: 'F&O Futures',
    sttBuy: 0,
    sttSell: 0.0005, // 0.05% on Sell side (effective April 2026)
    sttDesc: '0.05% on Sell side only (effective April 2026)',
    etc: { NSE: 0.0000183, BSE: 0.0000183 },
    stampBuy: 0.00002, // 0.002% on Buy side only
    stampDesc: '0.002% on Buy side only',
    dpCharge: 0,
  },
  options: {
    label: 'F&O Options',
    sttBuy: 0,
    sttSell: 0.0015, // 0.15% on Sell side premium (effective April 2026)
    sttDesc: '0.15% on Sell side premium (effective April 2026)',
    etc: { NSE: 0.0003553, BSE: 0.000325 },
    stampBuy: 0.00003, // 0.003% on Buy side premium
    stampDesc: '0.003% on Buy side premium',
    dpCharge: 0,
  },
};

const LOT_PRESETS = [20, 35, 65, 75];

// Format currency in Indian Numbering System (Lakhs / Crores)
const formatINR = (amount, decimals = 2) => {
  const num = Number.isFinite(amount) ? amount : 0;
  const sign = num < 0 ? '-' : '';
  return (
    sign +
    '₹' +
    Math.abs(num).toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );
};

// Reusable Tooltip Component
function InfoTooltip({ text }) {
  return (
    <span className="relative group inline-flex items-center ml-1.5">
      <Info className="w-3.5 h-3.5 text-slate-400 cursor-help hover:text-emerald-500 transition-colors" />
      <span className="invisible opacity-0 group-hover:visible group-hover:opacity-100 transition-all duration-150 pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] leading-relaxed font-normal shadow-xl z-50">
        {text}
      </span>
    </span>
  );
}

export default function App() {
  // Theme State
  const [darkMode, setDarkMode] = useState(false);

  // Market & Broker Settings
  const [segment, setSegment] = useState('intraday');
  const [exchange, setExchange] = useState('NSE');
  const [brokerPreset, setBrokerPreset] = useState('zerodha'); // 'zerodha' | 'flat20' | 'custom'
  const [customBrokerType, setCustomBrokerType] = useState('flat'); // 'flat' | 'percent'
  const [customBrokerValue, setCustomBrokerValue] = useState(15);

  // Position Sizing Inputs
  const [direction, setDirection] = useState('LONG'); // 'LONG' | 'SHORT'
  const [lotSize, setLotSize] = useState(75);
  const [capital, setCapital] = useState(500000);
  const [riskPercent, setRiskPercent] = useState(1);
  const [entryPrice, setEntryPrice] = useState(1000);
  const [slPrice, setSlPrice] = useState(980);
  const [targetPrice, setTargetPrice] = useState(1050);

  // Brokerage Calculator Sync State
  const [autoSync, setAutoSync] = useState(true);
  const [manualQty, setManualQty] = useState(250);
  const [manualBuyPrice, setManualBuyPrice] = useState(1000);
  const [manualSellPrice, setManualSellPrice] = useState(1050);

  const isFno = segment === 'options' || segment === 'futures';

  useEffect(() => {
    const saved = localStorage.getItem('fincalc-theme');
    if (saved === 'dark') setDarkMode(true);
  }, []);

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem('fincalc-theme', next ? 'dark' : 'light');
      return next;
    });
  };

  // Position Sizing Calculations (lot-aware for F&O)
  const posSizing = useMemo(() => {
    const cap = Number(capital) || 0;
    const riskPct = Number(riskPercent) || 0;
    const entry = Number(entryPrice) || 0;
    const sl = Number(slPrice) || 0;
    const target = Number(targetPrice) || 0;
    const lot = Math.max(1, Math.floor(Number(lotSize) || 1));

    const warnings = [];
    if (entry > 0 && sl > 0) {
      if (direction === 'LONG' && sl >= entry) {
        warnings.push('For a Buy (Long) trade, Stop-Loss should be below Entry Price.');
      } else if (direction === 'SHORT' && sl <= entry) {
        warnings.push('For a Sell (Short) trade, Stop-Loss should be above Entry Price.');
      }
    }

    const maxRiskAmount = cap * (riskPct / 100);
    const riskPerShare = Math.abs(entry - sl);
    const rawQty = riskPerShare > 0 ? Math.floor(maxRiskAmount / riskPerShare) : 0;

    const recommendedLots = isFno ? Math.floor(rawQty / lot) : 0;
    const recommendedQty = isFno ? recommendedLots * lot : rawQty;

    if (isFno && rawQty > 0 && recommendedLots === 0) {
      warnings.push(
        `Risk per lot (${formatINR(riskPerShare * lot, 0)}) exceeds your max risk (${formatINR(maxRiskAmount, 0)}).`
      );
    }

    const positionValue = recommendedQty * entry;
    const capitalUsedPct = cap > 0 ? (positionValue / cap) * 100 : 0;

    if (cap > 0 && positionValue > cap) {
      warnings.push(
        `Position value (${formatINR(positionValue, 0)}) exceeds your total capital (${formatINR(cap, 0)}). Leverage or margin would be required.`
      );
    }

    const rewardPerShare =
      target > 0 && entry > 0
        ? direction === 'LONG'
          ? target - entry
          : entry - target
        : 0;
    const rrRatio = riskPerShare > 0 && rewardPerShare > 0 ? rewardPerShare / riskPerShare : 0;
    const potentialProfit = recommendedQty * Math.max(0, rewardPerShare);

    return {
      maxRiskAmount,
      riskPerShare,
      recommendedLots,
      recommendedQty,
      positionValue,
      capitalUsedPct,
      rrRatio,
      potentialProfit,
      warnings,
    };
  }, [capital, riskPercent, entryPrice, slPrice, targetPrice, direction, lotSize, isFno]);

  const syncTradeLegsFromSizing = useCallback(() => {
    const entry = Number(entryPrice) || 0;
    const target = Number(targetPrice) || entry;
    const nextBuy = direction === 'LONG' ? entry : target;
    const nextSell = direction === 'LONG' ? target : entry;

    setManualQty(posSizing.recommendedQty);
    setManualBuyPrice(nextBuy);
    setManualSellPrice(nextSell);
  }, [direction, entryPrice, targetPrice, posSizing.recommendedQty]);

  // Keep manual legs aligned while autoSync is active
  useEffect(() => {
    if (autoSync) {
      syncTradeLegsFromSizing();
    }
  }, [autoSync, syncTradeLegsFromSizing]);

  // Keep brokerage inputs synced when autoSync is enabled
  const activeQty = autoSync
    ? posSizing.recommendedQty
    : Math.max(0, Math.floor(Number(manualQty) || 0));
  const activeBuyPrice = autoSync
    ? direction === 'LONG'
      ? Number(entryPrice) || 0
      : Number(targetPrice) || Number(entryPrice) || 0
    : Number(manualBuyPrice) || 0;
  const activeSellPrice = autoSync
    ? direction === 'LONG'
      ? Number(targetPrice) || Number(entryPrice) || 0
      : Number(entryPrice) || 0
    : Number(manualSellPrice) || 0;

  const handleManualSyncClick = () => {
    setAutoSync(true);
    syncTradeLegsFromSizing();
  };

  // Helper: single leg brokerage
  const calcLegBrokerage = useCallback(
    (legValue) => {
      if (legValue <= 0) return 0;
      if (brokerPreset === 'zerodha') {
        if (segment === 'delivery') return 0;
        if (segment === 'options') return 20;
        return Math.min(legValue * 0.0003, 20);
      }
      if (brokerPreset === 'flat20') return 20;
      const val = Number(customBrokerValue) || 0;
      return customBrokerType === 'flat' ? val : legValue * (val / 100);
    },
    [brokerPreset, segment, customBrokerType, customBrokerValue]
  );

  // Brokerage & Statutory Charges Calculations
  const brokerage = useMemo(() => {
    const buyVal = activeBuyPrice * activeQty;
    const sellVal = activeSellPrice * activeQty;
    const turnover = buyVal + sellVal;
    const rates = STATUTORY_RATES[segment];
    const etcRate = rates.etc[exchange];

    const brokBuy = calcLegBrokerage(buyVal);
    const brokSell = calcLegBrokerage(sellVal);
    const totalBrokerage = brokBuy + brokSell;

    const stt = buyVal * rates.sttBuy + sellVal * rates.sttSell;
    const etc = turnover * etcRate;
    const sebi = turnover * 0.000001; // ₹10 per crore
    const stamp = buyVal * rates.stampBuy;
    const gst = 0.18 * (totalBrokerage + etc + sebi);
    const dp = segment === 'delivery' && sellVal > 0 ? rates.dpCharge : 0;

    const totalCharges = totalBrokerage + stt + etc + sebi + stamp + gst + dp;
    const breakeven = activeQty > 0 ? totalCharges / activeQty : 0;

    const grossPnL = (activeSellPrice - activeBuyPrice) * activeQty;
    const netPnL = grossPnL - totalCharges;

    // Net P&L at Stop-Loss (always using activeQty)
    const grossLossSL = activeQty * Math.abs((Number(entryPrice) || 0) - (Number(slPrice) || 0));
    const netLossSL = -(grossLossSL + totalCharges);
    const netRR =
      grossLossSL + totalCharges > 0 && netPnL > 0 ? netPnL / (grossLossSL + totalCharges) : 0;

    const profitPct =
      grossPnL > 0 ? (Math.max(0, netPnL) / (Math.max(0, netPnL) + totalCharges)) * 100 : 0;
    const chargePct = 100 - profitPct;

    return {
      buyVal,
      sellVal,
      turnover,
      totalBrokerage,
      stt,
      etc,
      sebi,
      stamp,
      gst,
      dp,
      totalCharges,
      breakeven,
      grossPnL,
      netPnL,
      netLossSL,
      netRR,
      profitPct,
      chargePct,
      rates,
      etcRate,
    };
  }, [
    activeQty,
    activeBuyPrice,
    activeSellPrice,
    segment,
    exchange,
    calcLegBrokerage,
    entryPrice,
    slPrice,
  ]);

  const activeLots = isFno ? Math.floor(activeQty / Math.max(1, Number(lotSize) || 1)) : 0;

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200 font-sans">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-40 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-sm">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
                  FinCalc India
                  <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                    2026 Rates
                  </span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Position Sizing &amp; Brokerage Calculator (NSE / BSE)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Exchange Toggle */}
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {['NSE', 'BSE'].map((ex) => (
                  <button
                    key={ex}
                    onClick={() => setExchange(ex)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                      exchange === ex
                        ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Segment Tabs & Broker Selector */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-full lg:w-auto">
              {Object.entries(STATUTORY_RATES).map(([key, info]) => (
                <button
                  key={key}
                  onClick={() => setSegment(key)}
                  className={`flex-1 sm:flex-none px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                    segment === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {info.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Broker:
              </span>
              <select
                value={brokerPreset}
                onChange={(e) => setBrokerPreset(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm font-medium rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="zerodha">Discount Broker (₹0 Del, 0.03% or ₹20)</option>
                <option value="flat20">Flat ₹20 / Order (All Segments)</option>
                <option value="custom">Custom Brokerage</option>
              </select>

              {brokerPreset === 'custom' && (
                <div className="flex items-center gap-2">
                  <select
                    value={customBrokerType}
                    onChange={(e) => setCustomBrokerType(e.target.value)}
                    className="px-2.5 py-2 text-xs font-medium rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="flat">Flat ₹ / order</option>
                    <option value="percent">% of turnover</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={customBrokerValue}
                    onChange={(e) => setCustomBrokerValue(e.target.value)}
                    className="w-20 px-2.5 py-2 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Two-Column Dashboard Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT PANEL: Position Sizing Calculator */}
            <div className="lg:col-span-5">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                      <Sliders className="w-4 h-4" />
                    </div>
                    <h2 className="text-base font-bold">Position Sizing</h2>
                  </div>
                  <span
                    className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-full ${
                      direction === 'LONG'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                    }`}
                  >
                    {direction === 'LONG' ? 'Long (Buy)' : 'Short (Sell)'}
                  </span>
                </div>

                {/* Direction Toggle */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    onClick={() => setDirection('LONG')}
                    className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      direction === 'LONG'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <ArrowUpRight className="w-4 h-4" /> Buy (Long)
                  </button>
                  <button
                    onClick={() => setDirection('SHORT')}
                    className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      direction === 'SHORT'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <ArrowDownRight className="w-4 h-4" /> Sell (Short)
                  </button>
                </div>

                {/* Lot Size Input (Options & Futures) */}
                {isFno && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center">
                        Lot Size (Qty / Lot)
                        <InfoTooltip text="Enter the exchange contract lot size for your index or stock contract, or pick a quick preset. Always verify current NSE/BSE contract specifications." />
                      </label>
                      <div className="flex gap-1">
                        {LOT_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setLotSize(preset)}
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-md border transition-colors ${
                              Number(lotSize) === preset
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={lotSize}
                      onChange={(e) => setLotSize(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                    />
                  </div>
                )}

                {/* Account Capital */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Account Capital (₹)
                    </label>
                    <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                      {formatINR(Number(capital) || 0, 0)}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-sm">
                      ₹
                    </span>
                    <input
                      type="number"
                      min="100"
                      step="1000"
                      value={capital}
                      onChange={(e) => setCapital(e.target.value)}
                      className="w-full pl-8 pr-4 py-2.5 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                    />
                  </div>
                </div>

                {/* Risk Percentage */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Risk Per Trade (%)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0.1"
                        max="10"
                        step="0.1"
                        value={riskPercent}
                        onChange={(e) => setRiskPercent(e.target.value)}
                        className="w-16 px-2 py-1 text-xs font-bold text-right rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                      />
                      <span className="text-xs font-bold text-slate-500">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="0.25"
                    max="5"
                    step="0.25"
                    value={Math.min(Math.max(Number(riskPercent) || 0.25, 0.25), 5)}
                    onChange={(e) => setRiskPercent(e.target.value)}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-semibold text-slate-400 px-0.5">
                    {[0.5, 1, 1.5, 2, 3, 5].map((val) => (
                      <button
                        key={val}
                        onClick={() => setRiskPercent(val)}
                        className="hover:text-emerald-600 transition-colors"
                      >
                        {val}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Entry & Stop-Loss */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {segment === 'options' ? 'Entry Premium (₹)' : 'Entry Price (₹)'}
                    </label>
                    <input
                      type="number"
                      min="0.05"
                      step="0.05"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      Stop-Loss Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0.05"
                      step="0.05"
                      value={slPrice}
                      onChange={(e) => setSlPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 focus:outline-none focus:ring-2 focus:ring-rose-500 tabular-nums"
                    />
                  </div>
                </div>

                {/* Target Price */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Target Price (₹) <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 tabular-nums">
                      {posSizing.rrRatio > 0 ? `R:R 1 : ${posSizing.rrRatio.toFixed(2)}` : 'R:R —'}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0.05"
                    step="0.05"
                    value={targetPrice}
                    onChange={(e) => setTargetPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                  />
                </div>

                {/* Validation Warnings */}
                {posSizing.warnings.length > 0 && (
                  <div className="space-y-2">
                    {posSizing.warnings.map((w, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Position Sizing Outputs */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 dark:from-emerald-950/60 dark:to-slate-900 border border-slate-800 dark:border-emerald-800/40 text-white flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-medium text-slate-300 uppercase tracking-wider">
                        Recommended Quantity
                      </p>
                      <p className="text-3xl font-extrabold tracking-tight tabular-nums mt-0.5">
                        {posSizing.recommendedQty.toLocaleString('en-IN')}
                        {isFno && (
                          <span className="ml-2 text-sm font-semibold text-emerald-400">
                            ({posSizing.recommendedLots}{' '}
                            {posSizing.recommendedLots === 1 ? 'lot' : 'lots'})
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {autoSync ? 'Live-synced with brokerage' : 'Manual override active'}
                      </p>
                    </div>
                    <button
                      onClick={handleManualSyncClick}
                      className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Sync
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Max Risk Amount
                      </p>
                      <p className="text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                        {formatINR(posSizing.maxRiskAmount, 0)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Risk Per Unit
                      </p>
                      <p className="text-base font-bold tabular-nums mt-0.5">
                        {formatINR(posSizing.riskPerShare, 2)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        {segment === 'options' ? 'Premium Value' : 'Position Value'}
                      </p>
                      <p className="text-base font-bold tabular-nums mt-0.5">
                        {formatINR(posSizing.positionValue, 0)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Capital Used
                      </p>
                      <p
                        className={`text-base font-bold tabular-nums mt-0.5 ${
                          posSizing.capitalUsedPct > 100
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {posSizing.capitalUsedPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT PANEL: Brokerage & Statutory Charges */}
            <div className="lg:col-span-7 space-y-5">
              {/* Top KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="text-xs font-semibold">Total Taxes &amp; Charges</span>
                    <Receipt className="w-4 h-4 text-rose-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-1.5">
                    {formatINR(brokerage.totalCharges, 2)}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    Breakeven: {formatINR(brokerage.breakeven, 2)} / unit
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="text-xs font-semibold">Net P&amp;L at Stop-Loss</span>
                    <ShieldAlert className="w-4 h-4 text-rose-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-1.5">
                    {formatINR(brokerage.netLossSL, 2)}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    Gross loss + charges
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="text-xs font-semibold">Net P&amp;L at Target</span>
                    <Target className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
                    {brokerage.netPnL >= 0 ? '+' : ''}
                    {formatINR(brokerage.netPnL, 2)}
                  </p>
                  <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    {brokerage.netRR > 0 ? `Net R:R 1 : ${brokerage.netRR.toFixed(2)}` : 'Net R:R —'}
                  </p>
                </div>
              </div>

              {/* Visual Breakdown Bar */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">Gross Profit vs. Total Charges Breakdown</h3>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    Gross P&amp;L: {formatINR(brokerage.grossPnL, 2)}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  <div
                    className="bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, brokerage.profitPct))}%` }}
                  />
                  <div
                    className="bg-rose-500 transition-all duration-300"
                    style={{
                      width: `${
                        brokerage.grossPnL > 0
                          ? Math.max(0, Math.min(100, brokerage.chargePct))
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Net Profit Share: {brokerage.profitPct.toFixed(1)}%</span>
                  <span>
                    Charges Share: {brokerage.grossPnL > 0 ? brokerage.chargePct.toFixed(1) : '0.0'}%
                  </span>
                </div>
              </div>

              {/* Manual / Synced Trade Inputs & Itemized Taxes */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">Trade Legs &amp; Statutory Breakdown</h3>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoSync(checked);
                        if (checked) {
                          syncTradeLegsFromSizing();
                        }
                      }}
                      className="rounded accent-emerald-600"
                    />
                    Auto-sync with position sizing
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Quantity {isFno ? `(${activeLots} lots)` : ''}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step={isFno ? lotSize : 1}
                      disabled={autoSync}
                      value={activeQty}
                      onChange={(e) => setManualQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-70 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Buy Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.05"
                      disabled={autoSync}
                      value={activeBuyPrice}
                      onChange={(e) => setManualBuyPrice(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-70 tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Sell Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.05"
                      disabled={autoSync}
                      value={activeSellPrice}
                      onChange={(e) => setManualSellPrice(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-70 tabular-nums"
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Turnover</span>
                    <span className="font-semibold tabular-nums">
                      {formatINR(brokerage.turnover, 2)}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Brokerage</span>
                    <span className="font-semibold tabular-nums">
                      {formatINR(brokerage.totalBrokerage, 2)}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      STT ({brokerage.rates.sttDesc})
                    </span>
                    <span className="font-semibold tabular-nums">{formatINR(brokerage.stt, 2)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      Exchange Transaction Charges ({exchange})
                    </span>
                    <span className="font-semibold tabular-nums">{formatINR(brokerage.etc, 2)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">SEBI Turnover Fees</span>
                    <span className="font-semibold tabular-nums">{formatINR(brokerage.sebi, 2)}</span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      Stamp Duty ({brokerage.rates.stampDesc})
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatINR(brokerage.stamp, 2)}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">GST (18%)</span>
                    <span className="font-semibold tabular-nums">{formatINR(brokerage.gst, 2)}</span>
                  </div>
                  {segment === 'delivery' && (
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">DP Charges</span>
                      <span className="font-semibold tabular-nums">
                        {formatINR(brokerage.dp, 2)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}