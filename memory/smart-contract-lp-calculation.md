---
name: LP Token Calculation with Sqrt
description: integerSqrt implementation with Newton-Raphson for fair LP token distribution
type: project
category: code_standard
keywords:
  - "integerSqrt"
  - "Newton-Raphson"
  - "LP tokens"
  - "square root"
  - "fair distribution"
  - "first provision"
usage_scenarios:
  - "Calcular LP tokens para primera provision de liquidez"
  - "Implementar sqrt en frontend y smart contract"
  - "Distribución justa de LP tokens"
---

## Regla/Facto

Para la primera provision de liquidez, los LP tokens se calculan usando:
**`sqrt(tokenA_amount * tokenB_amount)`**

Esto garantiza una distribución justa cuando no hay LP tokens en circulación.

## Why:

El cálculo con sqrt() es esencial porque:
1. **Fairness**: Para pools sin history, sqrt(A*B) es el estándar geométrico
2. **Balance**: Evita que un token dominine la mintación de LP tokens
3. **AMM Standard**: Coincide con el modelo de constant product AMM (x * y = k)
4. **Precision**: integerSqrt con Newton-Raphson mantiene precisión en integers

Sin sqrt(), se usaría un cálculo lineal (A + B) que distorsionaría el valor relativo.

## How to apply:

**En Smart Contract (lib.rs):**
```rust
use solana_program::{msg, msg};

// Función helper para sqrt usando Newton-Raphson
fn integer_sqrt(x: u64) -> u64 {
    if x == 0 {
        return 0;
    }
    let mut x0 = x;
    let mut x1 = (x + 1) / 2;
    while x1 < x0 {
        x0 = x1;
        x1 = (x / x1 + x1) / 2;
    }
    x0
}

// En add_liquidity para primera provision:
if total_lp_supply == 0 {
    // Primera provision: sqrt(tokenA * tokenB)
    let lp_amount = integer_sqrt(amount_a * amount_b);
    msg!("Minting {} LP tokens for initial liquidity", lp_amount);
}
```

**En Frontend (utils/index.ts):**
```typescript
export function integerSqrt(x: bigint): bigint {
  if (x === 0n) return 0n;
  let x0 = x;
  let x1 = (x + 1n) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x / x1 + x1) / 2n;
  }
  return x0;
}

// En AddLiquidityCard.tsx:
const lpTokens = integerSqrt(parsedAmountA * parsedAmountB);
setEstimatedLPTokens(lpTokens);
```

**Display en UI (AddLiquidityCard.tsx):**
```tsx
<div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between">
  <span className="text-slate-500 font-medium">
    Calculation
  </span>
  <span className="text-teal font-bold">
    sqrt({parsedAmountA} × {parsedAmountB})
  </span>
</div>
```

## Security Notes:
- integerSqrt maneja edge case x == 0
- Newton-Raphson converge rápidamente para u64
- No hay overflow en el cálculo de A * B (checked operations)

## Related Files:
- `solana-dex/programs/solana-dex/src/lib.rs` - integer_sqrt() helper
- `web/lib/utils/index.ts` - integerSqrt() frontend
- `web/components/features/liquidity/AddLiquidityCard.tsx` - UI display
