# perply-sdk

SDK used by the Perply web app: matcher context, pricing engine, and market quality.

## Modules

| Module | Description |
|--------|-------------|
| **matcher-context** | Parse and fetch PropAMM/vAMM matcher context from Solana (spread, inventory, oracle price). |
| **pricing-engine** | Compute spread with guardrails: skew, volatility, utilization, oracle divergence; crank/oracle freshness. |
| **market-quality** | Score devnet markets 0–100 (oracle, crank, security, pricing, utilization) and grade A–F. |

## Usage

```ts
import {
  fetchMatcherContext,
  computePricing,
  calculateMarketQuality,
  checkCrankFreshness,
} from "perply-sdk";
```

## Structure

- `src/matcher-context.ts` — MatcherCtx account parsing + `fetchMatcherContext(connection, pubkey)`
- `src/pricing-engine.ts` — `computePricing`, `calculateSkew`, `checkCrankFreshness`, etc.
- `src/market-quality.ts` — `calculateMarketQuality`, `getQualityColor`, `getQualityBgColor`
- `src/index.ts` — re-exports all public API

## Dependencies

- `@solana/web3.js` — for `Connection` and `PublicKey` in matcher-context only.
