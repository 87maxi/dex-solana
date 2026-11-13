---
name: Slippage Protection
description: minimum_amount_out validation for swap operations with dynamic control
type: project
category: code_standard
keywords:
  - "slippage protection"
  - "minimum_amount_out"
  - "price volatility"
  - "swap validation"
  - "user protection"
usage_scenarios:
  - "Proteger usuarios de precios adversos en swaps"
  - "Validar mínimos de recepción en smart contract"
  - "Configurar tolerancia de slippage en frontend"
---

## Regla/Facto

Los swaps implementan protección contra slippage mediante:
- **Smart Contract**: `swap(amountIn, minimumAmountOut)` con validación
- **Frontend**: Selector dinámico de slippage (0.1%, 0.5%, 1.0%, 2.0%)
- **Cálculo**: `minimumAmountOut = amountOut * (100 - slippage%) / 100`

## Why:

La protección de slippage es crítica para:
1. **Volatilidad**: Protege contra movimientos de precio durante la tx
2. **MEV**: Reduce exposición a front-running y sandwich attacks
3. **Experiencia Usuario**: Permite configurar tolerancia según contexto
4. **Seguridad**: Fail-fast si el precio se mueve adversamente

Sin slippage protection, una tx lenta podría ejecutarse a un precio muy adverso.

## How to apply:

**En Smart Contract (lib.rs):**
```rust
pub fn swap(
    &self,
    ctx: Context<Swap>,
    amount_in: u64,
    minimum_amount_out: u64,  // ✅ Parameter para protección
) -> Result<()> {
    // Calcular amount_out basado en el swap
    let amount_out = calculate_amount_out(...);
    
    // Validar minimum_amount_out
    require!(
        amount_out >= minimum_amount_out,
        DexError::SlippageTooHigh
    );
    
    // Ejecutar transferencias...
    Ok(())
}
```

**En Frontend (utils/index.ts):**
```typescript
export function calculateMinimumOut(
  amountOut: bigint, 
  slippagePercent: string
): bigint {
  const slippage = BigInt(slippagePercent);
  return (amountOut * (100n - slippage)) / 100n;
}

// Ejemplo: amountOut=1000, slippage=0.5%
// minimumOut = 1000 * 99.5 / 100 = 995
```

**En SwapCard.tsx:**
```tsx
const [slippageTolerance, setSlippageTolerance] = useState("0.5");

<select
  value={slippageTolerance}
  onChange={(e) => setSlippageTolerance(e.target.value)}
>
  <option value="0.1">0.1%</option>  // Ultra conservador
  <option value="0.5">0.5%</option>  // Default balance
  <option value="1.0">1.0%</option>  // Normal volatility
  <option value="2.0">2.0%</option>  // Alta volatilidad
</select>

// En handleSwap:
const minimumAmountOut = calculateMinimumOut(estimatedOut, slippageTolerance);

await DEXService.solanaSwap(
  wallet.adapter,
  connection,
  parsedAmount,
  tokenIn === 0,
  minimumAmountOut  // ✅ Pass slippage protection
);
```

## UI Display:
```tsx
<div className="flex items-center justify-between">
  <span className="text-slate-500 font-medium">
    Slippage Tolerance
  </span>
  <select value={slippageTolerance} ...>
    {/* Options 0.1%, 0.5%, 1.0%, 2.0% */}
  </select>
</div>
<div className="flex items-center justify-between">
  <span className="text-slate-500 font-medium">
    Minimum Received
  </span>
  <span className="font-mono text-slate-600 text-teal">
    {fmt(calculateMinimumOut(estimatedOut, slippageTolerance))}
  </span>
</div>
```

## Security Notes:
- Si minimum_amount_out no se especifica, usa fallback de 1%: `amountIn / 100n`
- La validación es inmutable en smart contract (no skippable)
- Frontend muestra claramente el minimum received antes de confirmar

## Related Files:
- `solana-dex/programs/solana-dex/src/lib.rs` - swap() con minimum_amount_out
- `web/lib/utils/index.ts` - calculateMinimumOut()
- `web/components/features/swap/SwapCard.tsx` - UI selector
