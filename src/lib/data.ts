/**
 * Data layer: types for the JSON produced by pipeline/build_data.py and React Query
 * options to load it. Every fetch tries the configured data URL first, then falls back
 * to the copy bundled with the site, so a GitHub/CDN outage never blanks the page.
 */
import { queryOptions } from "@tanstack/react-query";

import { DATA_BASE_URL, FALLBACK_DATA_URL } from "@/config/site";

export type SignalLabel = "Strong Bullish" | "Bullish" | "Neutral" | "Bearish" | "Strong Bearish";
export const SIGNAL_LABELS: SignalLabel[] = [
  "Strong Bullish",
  "Bullish",
  "Neutral",
  "Bearish",
  "Strong Bearish",
];

type Num = number | null;

export interface Seasonality {
  month: number;
  n: number;
  avg: Num;
  median: Num;
  pct_up: Num;
  pct_down: Num;
  years: { year: number; ret: number }[];
  by_month: { month: number; avg: Num; pct_pos: Num; n: number }[];
}

export interface AccuracyBlock {
  n: number;
  accuracy: Num;
  baseline_accuracy: Num;
  log_loss: Num;
  baseline_log_loss: Num;
}

export interface Scorecard {
  available: boolean;
  test_months?: string[];
  all_days?: AccuracyBlock;
  start_of_month?: AccuracyBlock;
  by_phase?: (AccuracyBlock & { phase: string })[];
  up_calls?: { n: number; hit_rate: Num; base_rate: Num };
  down_calls?: { n: number; hit_rate: Num; base_rate: Num };
  mover_calls?: { n: number; hit_rate: Num; base_rate: Num };
  calibration_up?: { bin: string; predicted: number; observed: number; n: number }[];
  calibration_down?: { bin: string; predicted: number; observed: number; n: number }[];
  class_balance?: { down: number; flat: number; up: number };
}

export interface Meta {
  generated_at: string;
  data_as_of: string;
  target_month: string;
  pre_month_forecast: boolean;
  trading_days_left: number;
  threshold: number;
  universe: number;
  analysed: number;
  failed: string[];
  history_years: number;
  market: {
    close: Num;
    change_1d: Num;
    mtd: Num;
    rsi14: Num;
    sma50: Num;
    sma200: Num;
    trend: string;
    ret_1m: Num;
    ret_3m: Num;
    dist_high52: Num;
    seasonality: Seasonality;
    breadth_above_50dma: number;
    counts: Record<SignalLabel, number>;
  };
  model: {
    type: string;
    n_training_rows: number;
    scorecard: Scorecard;
    coefficients: { feature: string; label: string; down: number; flat: number; up: number }[];
    score_weights: Record<string, number>;
  };
}

export interface TradePlan {
  entry: number;
  entry_zone_low: number;
  stop: number;
  target1: number;
  target2: number;
  atr: number;
  stop_pct: number;
  target1_pct: number;
  target2_pct: number;
  rr1: number;
  rr2: number;
  typical_move_left: number;
  t1_within_reach: boolean;
  multiples: { entry_dip_atr: number; stop_atr: number; target1_atr: number; target2_atr: number };
}

export interface TradePlanBacktest {
  available: boolean;
  n?: number;
  target1_rate?: number;
  stop_rate?: number;
  month_end_rate?: number;
  target2_rate?: number;
  avg_ret?: number;
  avg_r?: number;
  by_label?: { label: SignalLabel; n: number; target1_rate: number; stop_rate: number; avg_r: number }[];
}

export interface StockRow {
  symbol: string;
  slug: string;
  name: string;
  sector: string;
  /** Indices this ticker belongs to; optional for older remotely hosted JSON. */
  indices?: string[];
  price: Num;
  change_1d: Num;
  mtd: Num;
  p_up: number;
  p_down: number;
  p_flat: number;
  p_move: number;
  score: number;
  label: SignalLabel;
  confidence: number;
  confidence_label: "High" | "Medium" | "Low";
  rsi: Num;
  adx: Num;
  trend: string;
  rs_1m: Num;
  rs_3m: Num;
  rs_6m: Num;
  dist_high52: Num;
  dist_low52: Num;
  hist_pct_up: Num;
  hist_pct_down: Num;
  spark: Num[];
  top_factor: string | null;
  trade_plan: TradePlan | null;
}

export interface Factor {
  key: string;
  title: string;
  points: number;
  detail: string;
}

export interface Indicators {
  rsi14: Num; macd: Num; macd_signal: Num; macd_hist: Num;
  sma20: Num; sma50: Num; sma200: Num; bb_up: Num; bb_low: Num; bb_pctb: Num;
  atr14: Num; atr_pct: Num; adx: Num; plus_di: Num; minus_di: Num; vol_ratio: Num;
  high52: Num; low52: Num; dist_high52: Num; dist_low52: Num; days_left: number;
}

export interface StockDetail {
  symbol: string;
  slug: string;
  name: string;
  sector: string;
  /** Indices this ticker belongs to; optional for older remotely hosted JSON. */
  indices?: string[];
  price: Num;
  change_1d: Num;
  mtd: Num;
  p_up: number;
  p_down: number;
  p_flat: number;
  p_move: number;
  trend: string;
  as_of: string;
  signal: {
    score: number;
    label: SignalLabel;
    confidence: number;
    confidence_label: "High" | "Medium" | "Low";
    factors: Factor[];
  };
  trade_plan: TradePlan | null;
  model_drivers: { feature: string; label: string; value: Num; contribution: number }[];
  indicators: Indicators;
  relative_strength: Record<"1m" | "3m" | "6m" | "ret_1m" | "ret_3m" | "ret_6m", Num>;
  monthly: {
    n_months: number;
    pct_up: Num;
    pct_down: Num;
    pct_flat: Num;
    avg_range: Num;
    avg_abs_ret: Num;
    histogram: { from: number; to: number; count: number }[];
    recent: { month: string; ret: number }[];
  };
  seasonality: Seasonality;
  chart: {
    dates: string[];
    open: Num[];
    high: Num[];
    low: Num[];
    close: Num[];
    volume: number[];
    sma20: Num[];
    sma50: Num[];
    sma200: Num[];
    bb_up: Num[];
    bb_low: Num[];
    rsi: Num[];
    macd: Num[];
    macd_signal: Num[];
    macd_hist: Num[];
  };
}

export interface BacktestMonth {
  month: string;
  n_bull: number;
  n_bear: number;
  top5_bull_ret: number;
  top5_bear_ret: number;
  universe_ret: number;
  nifty_ret: Num;
  top5_bull: string[];
  top5_bear: string[];
  equity: { top5_bull: number; top5_bear: number; universe: number; nifty: number };
}

export interface BacktestMiss {
  symbol: string;
  period: string;
  score: number;
  label: SignalLabel;
  p_up: number;
  p_down: number;
  ret: number;
}

export interface Backtest {
  available: boolean;
  signal_day?: string;
  months?: BacktestMonth[];
  by_label?: {
    label: SignalLabel;
    n: number;
    win_rate?: number;
    hit_2pct?: number;
    avg_ret?: number;
    median_ret?: number;
  }[];
  directional?: { n: number; win_rate: Num; avg_signed_ret: Num };
  movers?: { n_flagged: number; hit_rate: Num; base_rate: Num };
  trade_plan?: TradePlanBacktest;
  worst_bullish?: BacktestMiss[];
  worst_bearish?: BacktestMiss[];
}

export type StockUniverse = "nifty50" | "sensex" | "both";

export interface UniverseData {
  nifty50: string[];
  sensex: string[];
  both: string[];
}

/** Fetch a JSON file, trying the primary data URL then the bundled fallback. */
export async function fetchData<T>(path: string): Promise<T> {
  const bases = Array.from(new Set([DATA_BASE_URL, FALLBACK_DATA_URL]));
  let lastError: unknown = null;
  for (const base of bases) {
    try {
      const res = await fetch(`${base}/${path}`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    `Could not load ${path}${lastError instanceof Error ? ` (${lastError.message})` : ""}`,
  );
}

const STALE = 10 * 60 * 1000;

export const metaQuery = queryOptions({
  queryKey: ["meta"],
  queryFn: () => fetchData<Meta>("meta.json"),
  staleTime: STALE,
});

export const summaryQuery = queryOptions({
  queryKey: ["summary"],
  queryFn: () => fetchData<{ stocks: StockRow[] }>("summary.json"),
  staleTime: STALE,
});

export const universesQuery = queryOptions({
  queryKey: ["universes"],
  queryFn: () => fetchData<UniverseData>("universes.json"),
  staleTime: STALE,
});

export const backtestQuery = queryOptions({
  queryKey: ["backtest"],
  queryFn: () => fetchData<Backtest>("backtest.json"),
  staleTime: STALE,
});

export const stockQuery = (slug: string) =>
  queryOptions({
    queryKey: ["stock", slug],
    queryFn: () => fetchData<StockDetail>(`stocks/${encodeURIComponent(slug)}.json`),
    staleTime: STALE,
  });

/** Level check for one bullish stock, from pipeline/live_check.py (15-minute market checks). */
export interface LivePlanStatus {
  in_buy_zone: boolean;
  /** Currently in the entry zone after an earlier close above entry. */
  entry_retest: boolean;
  /** First retest since the plan was set; remains set after price leaves the zone. */
  entry_retest_at: string | null;
  /** Above entry, but no more than 0.25×ATR away. */
  near_entry: boolean;
  stop_hit: boolean;
  target1_hit: boolean;
  target2_hit: boolean;
  stop_hit_at: string | null;
  target1_hit_at: string | null;
  target2_hit_at: string | null;
  high_since_plan: number;
  low_since_plan: number;
  /** Current 15-min bar volume ÷ average 15-min bar volume (prior 4 days). */
  volume_surge_ratio: number | null;
  /** Today's total volume ÷ average daily volume (prior 4 days). */
  rvol_today: number | null;
  /** True when the first bar above entry had volume >= 1.5× avg and closed in upper half. */
  breakout_confirmed: boolean;
  /** True when the latest bar closes above the midpoint of its high-low range (buyers winning). */
  bar_is_bullish: boolean;
  /** True when price is retesting entry AND volume_surge_ratio >= threshold AND bar_is_bullish. */
  volume_confirmed: boolean;
  levels: { entry: number; entry_zone_low: number; stop: number; target1: number; target2: number };
}

export interface LiveStock {
  symbol: string;
  slug: string;
  price: number;
  change_1d: Num;
  bar_time: string | null;
  plan: LivePlanStatus | null;
}

export interface LiveData {
  checked_at: string;
  plan_date: string;
  last_bar: string;
  market_open: boolean;
  nifty: { price: number; change_1d: Num } | null;
  stocks: LiveStock[];
}

/**
 * Intraday prices + level checks. The file only exists after the first 15-minute run of
 * the day (the daily run removes yesterday's), so a missing file resolves to null.
 */
export const liveQuery = queryOptions({
  queryKey: ["live"],
  queryFn: async () => {
    try {
      return await fetchData<LiveData>("live.json");
    } catch {
      return null;
    }
  },
  staleTime: 4 * 60 * 1000,
});
