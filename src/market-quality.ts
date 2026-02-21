/**
 * Market Quality Score
 * Computes a quality score (0-100) for devnet markets.
 */

export interface MarketQualityFactors {
  oracleHealth: "healthy" | "stale" | "unknown";
  crankFreshnessSlots: number;
  maxCrankStalenessSlots: number;
  programUpgradeable: boolean;
  upgradeAuthority: string | null;
  matcherInitialized: boolean;
  matcherMode?: "passive" | "vamm" | "propamm";
  utilization?: number;
  hasLPCapital: boolean;
}

export interface MarketQualityScore {
  score: number;
  breakdown: {
    oracle: number;
    crank: number;
    security: number;
    pricing: number;
    utilization: number;
  };
  grade: "A" | "B" | "C" | "D" | "F";
}

export function calculateMarketQuality(factors: MarketQualityFactors): MarketQualityScore {
  let oracleScore = 0;
  let crankScore = 0;
  let securityScore = 0;
  let pricingScore = 0;
  let utilizationScore = 0;

  switch (factors.oracleHealth) {
    case "healthy": oracleScore = 25; break;
    case "stale": oracleScore = 10; break;
    case "unknown": oracleScore = 5; break;
  }

  const crankFresh = factors.crankFreshnessSlots <= factors.maxCrankStalenessSlots;
  if (crankFresh) {
    const freshnessRatio = Math.max(0, 1 - (factors.crankFreshnessSlots / factors.maxCrankStalenessSlots));
    crankScore = 20 * freshnessRatio;
  } else {
    const stalenessRatio = Math.min(1, (factors.crankFreshnessSlots - factors.maxCrankStalenessSlots) / factors.maxCrankStalenessSlots);
    crankScore = Math.max(0, 20 * (1 - stalenessRatio * 2));
  }

  if (!factors.programUpgradeable) securityScore = 25;
  else if (factors.upgradeAuthority === null) securityScore = 20;
  else securityScore = 10;

  if (factors.matcherInitialized) {
    if (factors.matcherMode === "propamm" || factors.matcherMode === "vamm") pricingScore = 20;
    else pricingScore = 10;
  }

  if (factors.utilization !== undefined) {
    if (factors.utilization < 0.5) utilizationScore = 10;
    else if (factors.utilization < 0.8) utilizationScore = 10 * (1 - (factors.utilization - 0.5) / 0.3);
    else utilizationScore = Math.max(0, 10 * (1 - (factors.utilization - 0.8) / 0.2));
  } else {
    utilizationScore = 5;
  }
  if (factors.hasLPCapital) utilizationScore += 5;

  const totalScore = oracleScore + crankScore + securityScore + pricingScore + utilizationScore;
  const clampedScore = Math.max(0, Math.min(100, totalScore));

  let grade: "A" | "B" | "C" | "D" | "F";
  if (clampedScore >= 90) grade = "A";
  else if (clampedScore >= 75) grade = "B";
  else if (clampedScore >= 60) grade = "C";
  else if (clampedScore >= 40) grade = "D";
  else grade = "F";

  return {
    score: clampedScore,
    breakdown: { oracle: oracleScore, crank: crankScore, security: securityScore, pricing: pricingScore, utilization: utilizationScore },
    grade,
  };
}

export function getQualityColor(grade: "A" | "B" | "C" | "D" | "F"): string {
  switch (grade) {
    case "A": return "text-emerald-400";
    case "B": return "text-green-400";
    case "C": return "text-yellow-400";
    case "D": return "text-orange-400";
    case "F": return "text-red-400";
  }
}

export function getQualityBgColor(grade: "A" | "B" | "C" | "D" | "F"): string {
  switch (grade) {
    case "A": return "bg-emerald-500/10 border-emerald-500/20";
    case "B": return "bg-green-500/10 border-green-500/20";
    case "C": return "bg-yellow-500/10 border-yellow-500/20";
    case "D": return "bg-orange-500/10 border-orange-500/20";
    case "F": return "bg-red-500/10 border-red-500/20";
  }
}
