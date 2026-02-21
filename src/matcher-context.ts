/**
 * Matcher Context Parser
 * Parses matcher context account data (unified MatcherCtx layout)
 */

import type { Connection } from "@solana/web3.js";
import { PublicKey } from "@solana/web3.js";

const MATCHER_MAGIC = BigInt("0x504552434d415443"); // "PERCMATC"
const CTX_VAMM_OFFSET = 64; // Matcher context starts at offset 64 in account

export interface MatcherContext {
  /** Matcher kind: 0 = Passive, 1 = vAMM, 2 = PropAMM */
  kind: number;
  /** Trading fee (basis points) */
  tradingFeeBps: number;
  /** Base spread (basis points) */
  baseSpreadBps: number;
  /** Max total spread (basis points) */
  maxTotalBps: number;
  /** Impact multiplier (vAMM only, basis points) */
  impactKBps: number;
  /** Liquidity notional (e6, vAMM only) */
  liquidityNotionalE6: bigint;
  /** Max fill size (base units) */
  maxFillAbs: bigint;
  /** Current inventory (base units, positive = long, negative = short) */
  inventoryBase: bigint;
  /** Last oracle price (e6) */
  lastOraclePriceE6: bigint;
  /** Last execution price (e6) */
  lastExecPriceE6: bigint;
  /** Max inventory limit (base units) */
  maxInventoryAbs: bigint;
}

/**
 * Parse matcher context from account data
 */
export function parseMatcherContext(data: Buffer): MatcherContext | null {
  if (data.length < CTX_VAMM_OFFSET + 256) {
    return null;
  }

  const offset = CTX_VAMM_OFFSET;

  const magic = data.readBigUInt64LE(offset);
  if (magic !== MATCHER_MAGIC) {
    return null;
  }

  const kind = data[offset + 12];
  const tradingFeeBps = data.readUInt32LE(offset + 48);
  const baseSpreadBps = data.readUInt32LE(offset + 52);
  const maxTotalBps = data.readUInt32LE(offset + 56);
  const impactKBps = data.readUInt32LE(offset + 60);
  const liquidityNotionalE6 = data.readBigUInt64LE(offset + 64) +
    (data.readBigUInt64LE(offset + 72) << 64n);
  const maxFillAbs = data.readBigUInt64LE(offset + 80) +
    (data.readBigUInt64LE(offset + 88) << 64n);
  const inventoryLow = data.readBigUInt64LE(offset + 96);
  const inventoryHigh = data.readBigUInt64LE(offset + 104);
  const inventoryBase = BigInt.asIntN(128, inventoryLow + (inventoryHigh << 64n));
  const lastOraclePriceE6 = data.readBigUInt64LE(offset + 112);
  const lastExecPriceE6 = data.readBigUInt64LE(offset + 120);
  const maxInventoryAbs = data.readBigUInt64LE(offset + 128) +
    (data.readBigUInt64LE(offset + 136) << 64n);

  return {
    kind,
    tradingFeeBps,
    baseSpreadBps,
    maxTotalBps,
    impactKBps,
    liquidityNotionalE6,
    maxFillAbs,
    inventoryBase,
    lastOraclePriceE6,
    lastExecPriceE6,
    maxInventoryAbs,
  };
}

/**
 * Fetch and parse matcher context from account
 */
export async function fetchMatcherContext(
  connection: Connection,
  matcherContextPubkey: PublicKey
): Promise<MatcherContext | null> {
  try {
    const accountInfo = await connection.getAccountInfo(matcherContextPubkey);
    if (!accountInfo) return null;
    return parseMatcherContext(Buffer.from(accountInfo.data));
  } catch {
    return null;
  }
}
