/**
 * Pricing Engine - PropAMM matcher guardrails
 *
 * Inventory skew, volatility scaling, utilization widening, oracle divergence guards.
 */

export type VolRegime = "low" | "med" | "high" | null;
export type GuardState = "normal" | "widened" | "throttled" | "halted";

export interface PricingParams {
  baseSpreadBps: number;
  tradingFeeBps: number;
  maxTotalBps: number;
  impactKBps: number;
  liquidityNotionalE6: bigint;
}

export interface MarketState {
  inventoryBase: bigint;
  maxInventoryAbs: bigint;
  openInterestE6: bigint;
  maxOICapacityE6: bigint;
  oraclePriceE6: bigint;
  markPriceE6: bigint;
  oracleLastSlot: number;
  currentSlot: number;
  crankLastSlot: number;
  maxCrankStalenessSlots: number;
  spotPriceE6?: bigint;
  spotLiquidityE6?: bigint;
  hasRealOracle?: boolean;
}

export interface VolatilityMetrics {
  realizedVol?: number;
  estimatedVol?: number;
  regime: VolRegime;
}

export interface PricingResult {
  spreadBps: number;
  skewAdjustmentBps: number;
  volAdjustmentBps: number;
  utilizationAdjustmentBps: number;
  divergenceAdjustmentBps: number;
  guardState: GuardState;
  guardTriggered: boolean;
  pricingContext: {
    spreadBps: number;
    skewBefore: number;
    skewAfter: number;
    volRegime: VolRegime | null;
    utilization: number;
    oracleFreshnessSlots: number | null;
    oracleDivergenceBps: number | null;
    crankFreshnessSlots: number;
    guardState: GuardState;
    guardTriggered: boolean;
    guardReason: string;
    markPriceE6: bigint;
    oraclePriceE6: bigint;
    divergenceThresholdBps: number;
    divergenceHaltBps: number;
  };
}

export function calculateSkew(inventoryBase: bigint, maxInventoryAbs: bigint): number {
  if (maxInventoryAbs === 0n) return 0;
  const skew = Number(inventoryBase) / Number(maxInventoryAbs);
  return Math.max(-1, Math.min(1, skew));
}

export function calculateUtilization(openInterestE6: bigint, maxOICapacityE6: bigint): number {
  if (maxOICapacityE6 === 0n) return 0;
  return Math.max(0, Math.min(1, Number(openInterestE6) / Number(maxOICapacityE6)));
}

export function calculateOracleDivergence(markPriceE6: bigint, oraclePriceE6: bigint): number {
  if (oraclePriceE6 === 0n) return 0;
  const diff = Number(markPriceE6 - oraclePriceE6);
  return Math.abs((diff / Number(oraclePriceE6)) * 10000);
}

export function calculateSpotDivergence(markPriceE6: bigint, spotPriceE6: bigint): number {
  if (spotPriceE6 === 0n) return 0;
  const diff = Number(markPriceE6 - spotPriceE6);
  return Math.abs((diff / Number(spotPriceE6)) * 10000);
}

export function hasSpotLiquidity(spotLiquidityE6?: bigint, minLiquidityE6: bigint = BigInt(100_000_000)): boolean {
  if (!spotLiquidityE6) return false;
  return spotLiquidityE6 >= minLiquidityE6;
}

export function classifyVolRegime(vol?: number): VolRegime | null {
  if (vol === undefined || vol === null) return null;
  if (vol < 0.3) return "low";
  if (vol < 0.8) return "med";
  return "high";
}

export function calculateSkewAdjustment(
  skew: number,
  tradeSize: bigint,
  isBuy: boolean,
  maxSkewAdjustmentBps: number = 100
): number {
  if (maxSkewAdjustmentBps === 0) return 0;
  const shouldWiden = (isBuy && skew > 0) || (!isBuy && skew < 0);
  if (!shouldWiden) return 0;
  return Math.min(Math.abs(skew) * maxSkewAdjustmentBps, maxSkewAdjustmentBps);
}

export function calculateVolAdjustment(
  regime: VolRegime,
  maxVolAdjustmentBps: number = 150
): number {
  switch (regime) {
    case "low": return 0;
    case "med": return maxVolAdjustmentBps * 0.5;
    case "high": return maxVolAdjustmentBps;
    default: return 0;
  }
}

export function calculateUtilizationAdjustment(
  utilization: number,
  maxUtilAdjustmentBps: number = 100
): number {
  if (utilization < 0.5) return 0;
  return (utilization - 0.5) * 2 * maxUtilAdjustmentBps;
}

export function calculateDivergenceAdjustment(
  divergenceBps: number,
  thresholdBps: number = 50,
  maxAdjustmentBps: number = 200
): { adjustment: number; shouldHalt: boolean } {
  if (divergenceBps < thresholdBps) return { adjustment: 0, shouldHalt: false };
  const excess = Math.min(1, (divergenceBps - thresholdBps) / thresholdBps);
  return {
    adjustment: excess * maxAdjustmentBps,
    shouldHalt: divergenceBps > thresholdBps * 2,
  };
}

export const DIVERGENCE_THRESHOLD_BPS = 50;
export const DIVERGENCE_HALT_BPS = 100;

export function checkCrankFreshness(
  crankLastSlot: number,
  currentSlot: number,
  maxStalenessSlots: number
): { fresh: boolean; slotsSince: number } {
  const slotsSince = currentSlot - crankLastSlot;
  return { fresh: slotsSince <= maxStalenessSlots, slotsSince };
}

export function checkOracleFreshness(
  oracleLastSlot: number,
  currentSlot: number,
  maxStalenessSlots: number = 150
): { fresh: boolean; slotsSince: number } {
  const slotsSince = currentSlot - oracleLastSlot;
  return { fresh: slotsSince <= maxStalenessSlots, slotsSince };
}

export function computePricing(
  params: PricingParams,
  marketState: MarketState,
  tradeSize: bigint,
  isBuy: boolean,
  volMetrics?: VolatilityMetrics
): PricingResult {
  const { baseSpreadBps, tradingFeeBps, maxTotalBps } = params;
  let totalSpreadBps = baseSpreadBps + tradingFeeBps;

  const skewBefore = calculateSkew(marketState.inventoryBase, marketState.maxInventoryAbs);
  const skewAdjustmentBps = calculateSkewAdjustment(skewBefore, tradeSize, isBuy);

  const volRegime = volMetrics?.regime ?? classifyVolRegime(volMetrics?.realizedVol);
  const volAdjustmentBps = volRegime !== null ? calculateVolAdjustment(volRegime) : 0;

  const utilization = calculateUtilization(marketState.openInterestE6, marketState.maxOICapacityE6);
  const utilizationAdjustmentBps = calculateUtilizationAdjustment(utilization);

  const oracleDivergenceBps = calculateOracleDivergence(marketState.markPriceE6, marketState.oraclePriceE6);
  let spotDivergenceBps = 0;
  if (marketState.spotPriceE6 && hasSpotLiquidity(marketState.spotLiquidityE6)) {
    spotDivergenceBps = calculateSpotDivergence(marketState.markPriceE6, marketState.spotPriceE6);
    if (spotDivergenceBps > 30) {
      spotDivergenceBps = Math.max(spotDivergenceBps, Math.max(oracleDivergenceBps, spotDivergenceBps));
    }
  }

  const hasRealOracle = marketState.hasRealOracle !== false;
  const effectiveDivergenceBps = hasRealOracle ? Math.max(oracleDivergenceBps, spotDivergenceBps) : 0;
  const divergenceResult = calculateDivergenceAdjustment(effectiveDivergenceBps, DIVERGENCE_THRESHOLD_BPS);

  const crankFreshness = checkCrankFreshness(
    marketState.crankLastSlot,
    marketState.currentSlot,
    marketState.maxCrankStalenessSlots
  );
  const oracleFreshness = checkOracleFreshness(
    marketState.oracleLastSlot,
    marketState.currentSlot
  );

  let guardState: GuardState = "normal";
  let guardTriggered = false;
  let guardReason: string;

  if (!crankFreshness.fresh) {
    guardState = "halted";
    guardTriggered = true;
    guardReason = "CRANK_STALE";
  } else if (hasRealOracle && divergenceResult.shouldHalt) {
    guardState = "halted";
    guardTriggered = true;
    guardReason = "ORACLE_DIVERGENCE";
  } else if (divergenceResult.adjustment > 20) {
    guardState = "widened";
    guardTriggered = true;
    guardReason = "ORACLE_DIVERGENCE";
  } else if (skewAdjustmentBps > 20) {
    guardState = "widened";
    guardTriggered = true;
    guardReason = "SKEW";
  } else if (volAdjustmentBps > 20) {
    guardState = "widened";
    guardTriggered = true;
    guardReason = "VOL";
  } else if (utilizationAdjustmentBps > 20) {
    guardState = "widened";
    guardTriggered = true;
    guardReason = "UTILIZATION";
  } else {
    guardReason = "within thresholds";
  }

  if (guardState !== "halted") {
    totalSpreadBps += skewAdjustmentBps;
    totalSpreadBps += volAdjustmentBps;
    totalSpreadBps += utilizationAdjustmentBps;
    if (hasRealOracle) totalSpreadBps += divergenceResult.adjustment;
  }
  totalSpreadBps = Math.min(totalSpreadBps, maxTotalBps);

  const inventoryDelta = isBuy ? tradeSize : -tradeSize;
  const inventoryAfter = marketState.inventoryBase - inventoryDelta;
  const skewAfter = calculateSkew(inventoryAfter, marketState.maxInventoryAbs);

  return {
    spreadBps: totalSpreadBps,
    skewAdjustmentBps,
    volAdjustmentBps,
    utilizationAdjustmentBps,
    divergenceAdjustmentBps: divergenceResult.adjustment,
    guardState,
    guardTriggered,
    pricingContext: {
      spreadBps: totalSpreadBps,
      skewBefore,
      skewAfter,
      volRegime,
      utilization,
      oracleFreshnessSlots: hasRealOracle ? oracleFreshness.slotsSince : null,
      oracleDivergenceBps: hasRealOracle ? oracleDivergenceBps : null,
      crankFreshnessSlots: crankFreshness.slotsSince,
      guardState,
      guardTriggered,
      guardReason,
      markPriceE6: marketState.markPriceE6,
      oraclePriceE6: marketState.oraclePriceE6,
      divergenceThresholdBps: DIVERGENCE_THRESHOLD_BPS,
      divergenceHaltBps: DIVERGENCE_HALT_BPS,
    },
  };
}
