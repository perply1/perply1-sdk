/**
 * perply-sdk
 * Matcher context, pricing engine, and market quality — shared with the web app.
 */

export const PERPLY_SDK_VERSION = "0.1.0";

// Matcher context (Solana account parsing + fetch)
export {
  parseMatcherContext,
  fetchMatcherContext,
  type MatcherContext,
} from "./matcher-context";

// Pricing engine (guardrails, skew, utilization, divergence)
export {
  calculateSkew,
  calculateUtilization,
  calculateOracleDivergence,
  calculateSpotDivergence,
  hasSpotLiquidity,
  classifyVolRegime,
  calculateSkewAdjustment,
  calculateVolAdjustment,
  calculateUtilizationAdjustment,
  calculateDivergenceAdjustment,
  checkCrankFreshness,
  checkOracleFreshness,
  computePricing,
  DIVERGENCE_THRESHOLD_BPS,
  DIVERGENCE_HALT_BPS,
  type VolRegime,
  type GuardState,
  type PricingParams,
  type MarketState,
  type VolatilityMetrics,
  type PricingResult,
} from "./pricing-engine";

// Market quality scoring
export {
  calculateMarketQuality,
  getQualityColor,
  getQualityBgColor,
  type MarketQualityFactors,
  type MarketQualityScore,
} from "./market-quality";
