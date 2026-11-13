---
name: Slippage Selector UI
description: Dynamic slippage tolerance UI with 4 preset options (0.1%, 0.5%, 1.0%, 2.0%)
type: project
category: code_standard
keywords:
  - "slippage selector"
  - "UI control"
  - "slippage tolerance"
  - "user experience"
  - "SwapCard component"
  - "4 preset options"
usage_scenarios:
  - "Implementar selector de slippage en UI"
  - "Mostrar minimum received al usuario"
  - "Configurar tolerancia por volatilidad"
---

## Regla/Facto

El frontend implementa un selector de slippage tolerance con 4 opciones predefinidas:
- **0.1%** - Ultra conservador (mercados estables)
- **0.5%** - Default balance (recomendado para uso normal)
- **1.0%** - Volatilidad normal (mercados activos)
- **2.0%** - Alta volatilidad (eventos, news)

## Why:

Selector dinámico mejora la experiencia porque:
1. **Flexibilidad**: Usuario elige según contexto de mercado
2. **Educación**: Muestra relación entre slippage y minimum received
3. **Seguridad**: 0.1% para protección máxima, 2% para velocidad
4. **Transparencia**: UI muestra claramente el efecto de cada opción

## How to apply:

**En SwapCard.tsx - State:**
```tsx
const [slippageTolerance, setSlippageTolerance] = useState("0.5"); // Default 0.5%
```

**En SwapCard.tsx - UI Selector:**
```tsx
<select
  value={slippageTolerance}
  onChange={(e) => setSlippageTolerance(e.target.value)}
  className="text-teal font-bold uppercase tracking-tight bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm text-xs"
>
  <option value="0.1">0.1%</option>  // Ultra conservador
  <option value="0.5">0.5%</option>  // Default (recommended)
  <option value="1.0">1.0%</option>  // Normal volatility
  <option value="2.0">2.0%</option>  // High volatility
</select>
```

**En SwapCard.tsx - Display Minimum Received:**
```tsx
{parsedAmount > 0n && estimatedOut !== undefined && (
  <div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100">
    {/* Other info... */}
    
    <div className="flex items-center justify-between">
      <span className="text-slate-500 font-medium">
        Minimum Received
      </span>
      <span className="font-mono text-slate-600 text-teal">
        {fmt(calculateMinimumOut(estimatedOut, slippageTolerance))}
      </span>
    </div>
  </div>
)}
```

**En SwapCard.tsx - Handle Swap:**
```tsx
async function handleSwap(): Promise<void> {
  // Calculate minimum amount out based on slippage
  let minimumAmountOut: bigint;
  if (estimatedOut && estimatedOut > 0n) {
    minimumAmountOut = calculateMinimumOut(estimatedOut, slippageTolerance);
  } else {
    minimumAmountOut = parsedAmount / 100n; // Fallback: 1% of input
  }

  const txHash = await DEXService.solanaSwap(
    wallet.adapter,
    connection,
    parsedAmount,
    tokenIn === 0,
    minimumAmountOut  // ✅ Pass slippage protection
  );
}
```

## Design Notes:
- Selector está en sección de "info" antes del botón Swap
- minimum received se actualiza en tiempo real mientras usuario cambia slippage
- Default es 0.5% para balance entre protección y flexibilidad
- UI muestra claramente la relación: más slippage = más probabilidades de éxito

## Responsive Considerations:
- Selector es compacto (text-xs, padding reducido)
- No afecta layout principal
- Compatible con modo oscuro/light

## Related Files:
- `web/components/features/swap/SwapCard.tsx` - Componente principal
- `web/lib/utils/index.ts` - calculateMinimumOut() helper
