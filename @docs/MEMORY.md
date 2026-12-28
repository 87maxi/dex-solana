# 📝 Project Memories - DEX Solana

## 🧠 Smart Contract Features

| Memory | Description |
|--------|-------------|
| [`smart-contract-protocol-fees.md`](smart-contract-protocol-fees.md) | Protocol fees implementation (0.1%) with FeeBreakdown struct and accumulation |
| [`smart-contract-lp-calculation.md`](smart-contract-lp-calculation.md) | LP token calculation with integerSqrt (Newton-Raphson) for fair distribution |
| [`smart-contract-slippage.md`](smart-contract-slippage.md) | Slippage protection with minimum_amount_out validation |

## 🖥️ Frontend Features

| Memory | Description |
|--------|-------------|
| [`frontend-slippage-selector.md`](frontend-slippage-selector.md) | Dynamic slippage tolerance UI with 4 preset options (0.1%, 0.5%, 1.0%, 2.0%) |
| [`frontend-integer-sqrt.md`](frontend-integer-sqrt.md) | Frontend integerSqrt implementation for LP token display |
| [`frontend-withdraw-fees.md`](frontend-withdraw-fees.md) | withdrawProtocolFees service method for fee withdrawal |

## ⚙️ Build & Configuration

| Memory | Description |
|--------|-------------|
| [`anchor-version-config.md`](anchor-version-config.md) | Anchor framework version 0.32.1 (updated from 0.30.1) |
| [`program-id-configuration.md`](program-id-configuration.md) | Program ID tracking (6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf) |
| [`build-refactoring-v4-summary.md`](build-refactoring-v4-summary.md) | TypeScript errors and ESLint warnings resolved |

## 🔒 Security & Testing

| Memory | Description |
|--------|-------------|
| [`security-audit-checklist.md`](security-audit-checklist.md) | Manual security verification checklist (11/11 PASS) |
| [`security-tests-integration.md`](security-tests-integration.md) | 9 integration tests covering swap, fees, slippage, access control |

## 🚀 Deployment

| Memory | Description |
|--------|-------------|
| [`surfpool-deployment.md`](surfpool-deployment.md) | SurfPool local deployment configuration (localhost:8090) |

---

## Quick Reference

### Critical Values
- **Program ID:** `6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf`
- **Anchor Version:** `0.32.1`
- **Fee Structure:** 0.3% total (0.1% protocol + 0.2% LP)

### Security Status
- **Manual Audit:** ✅ 11/11 PASS
- **Unit Tests:** ✅ 5/5 PASS
- **Build Status:** ✅ Clean (0 warnings, 0 errors)

---

**Last Updated:** 2026-12-27
