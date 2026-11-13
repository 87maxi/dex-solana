---
name: integerSqrt Frontend Display
description: integerSqrt calculation display in AddLiquidityCard for transparency
type: project
category: code_standard
keywords:
  - "integerSqrt display"
  - "LP token calculation"
  - "AddLiquidityCard"
  - "transparent calculation"
  - "first provision"
  - "sqrt formula"
usage_scenarios:
  - "Mostrar cálculo de LP tokens al usuario"
  - "Explicar fórmula sqrt en UI"
  - "Primera provision de liquidez"
---

## Regla/Facto

El componente AddLiquidityCard muestra explícitamente el cálculo de LP tokens usando:
**`sqrt(tokenA_amount × tokenB_amount)`**

Esta transparencia educa al usuario sobre cómo se generan los LP tokens.

## Why:

Mostrar el cálculo es importante porque:
1. **Transparencia**: Usuario entiende cómo se calculan los LP tokens
2. **Educación**: Explica la relación geométrica entre inputs y outputs
3. **Confianza**: Muestra que no hay cálculo arbitrario o sesgado
4. **Debug**: Permite verificar que el cálculo es correcto

## How to apply:

**En AddLiquidityCard.tsx - State Calculation:**
```tsx
// useEffect para calcular LP tokens en tiempo real
useEffect(() => {
  if (parsedAmountA > 0n && parsedAmountB > 0n) {
    // First liquidity provision: use sqrt(tokenA * tokenB)
    // This ensures fair LP token distribution
    const lpTokens = integerSqrt(parsedAmountA * parsedAmountB);
    setEstimatedLPTokens(lpTokens);
  } else {
    setEstimatedLPTokens(undefined);
  }
}, [parsedAmountA, parsedAmountB]);
```

**En AddLiquidityCard.tsx - Info Display:**
```tsx
{estimatedLPTokens !== undefined && (
  <div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100">
    <div className="flex items-center justify-between">
      <span className="text-slate-500 font-medium">
        LP Tokens Expected
      </span>
      <span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm">
        {fmt(estimatedLPTokens)}
      </span>
    </div>
    
    <div className="flex items-center justify-between">
      <span className="text-slate-500 font-medium">
        Price Ratio
      </span>
      <span className="font-mono text-slate-600">
        1 TA = 2.00 TB
      </span>
    </div>
    
    {/* Slippage and Calculation display */}
    <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between">
      <span className="text-slate-500 font-medium">
        Slippage Tolerance
      </span>
      <span className="text-teal font-bold uppercase tracking-tight">
        0.5%
      </span>
    </div>
    
    <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between">
      <span className="text-slate-500 font-medium">
        Calculation
      </span>
      <span className="text-teal font-bold">
        sqrt({parsedAmountA} × {parsedAmountB})
      </span>
    </div>
  </div>
)}
```

**En AddLiquidityCard.tsx - integerSqrt Import:**
```tsx
import { fmt, integerSqrt } from "@/lib/utils";

// integerSqrt se usa para calcular LP tokens
// La fórmula sqrt(A * B) es el estándar AMM constant product
```

## UI Design Notes:
- Cálculo se muestra en sección azul clara con border
- `text-teal font-bold` destaca la fórmula sqrt
- Valores numéricos usan font-mono para precisión visual
- Separado por border-t para organizar información

## Algorithm Notes:
```typescript
// integerSqrt en utils/index.ts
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
// Newton-Raphson method para sqrt en integers
// Converge rápidamente para u64/BigInt
```

## Related Files:
- `web/components/features/liquidity/AddLiquidityCard.tsx` - Componente UI
- `web/lib/utils/index.ts` - integerSqrt() implementation
- `solana-dex/programs/solana-dex/src/lib.rs` - integer_sqrt() smart contract
