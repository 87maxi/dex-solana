name: "Stabilization Plan for DEX Solana"
description: "Plan de estabilización del proyecto DEX Solana basado en auditoría profunda: fixes de lógica, eliminación de hardcoded, optimización de configuración y mejora de integración UI/UX"
type: "project"
category: "important_decision"
keywords: ["stabilization", "audit", "dex-solana", "hardcoded", "cleanup"]
usage_scenarios: [
  "Execute stabilization plan to fix identified issues",
  "Review stabilization progress after implementation",
  "Apply stabilization patterns to future project improvements"
]
---

# Plan de Estabilización DEX Solana - 2026-12-30

## Resumen Ejecutivo

Después de una auditoría profunda del proyecto DEX Solana, se identificaron **9 áreas críticas** que requieren atención para llevar el proyecto a un estado estable y production-ready:

### Problemas Identificados:

1. **Falta de archivo .env.example** - Los desarrolladores no tienen referencia de variables requeridas
2. **Configuración hardcoded en deployment scripts** - Program ID hardcodeado en scripts
3. **console.log en código de producción** - Múltiples calls que deben removerse o transformarse
4. **next.config.js ignorando TypeScript errors** - `ignoreBuildErrors: true` enmascara problemas
5. **Pool initialization logic** - Permite addLiquidity duplicada si pool ya está inicializado
6. **Falta de manejo de errores en DEXService** - Errores no tienen mensajes descriptivos
7. **Simulación sin validación completa** - Fee calculation duplicada entre frontend y backend
8. **Wallet adapter config con try-catch silencioso** - Fails silenciosos dificultan debugging
9. **Datos mock en ChartGráfico** - Datos generados aleatoriamente vs datos reales de chain

## Plan de Implementación

### Fase 1: Configuración y Environment (Prioridad Alta)
- [ ] Crear archivo `.env.example` con todas las variables documentadas
- [ ] Remover program ID hardcodeado de scripts y usar variables
- [ ] Validar que todas las variables estén documentadas

### Fase 2: Limpieza de Código (Prioridad Alta)
- [ ] Remover o transformar `console.log` a niveles adecuados
- [ ] Configurar error handling consistente
- [ ] Fix `next.config.js` para no ignorar TypeScript errors

### Fase 3: Corrección de Lógica (Prioridad Alta)
- [ ] Fix pool initialization para prevenir duplicación
- [ ] Mejorar error messages en DEXService
- [ ] Unificar fee calculation frontend/backend

### Fase 4: Mejoras de Calidad (Prioridad Media)
- [ ] Wallet adapter con mejores logs
- [ ] ChartGráfico con datos reales de pool
- [ ] Mejorar types y validaciones

### Fase 5: Documentación (Prioridad Baja)
- [ ] Actualizar README con variables de environment
- [ ] Documentar decisiones de arquitectura

## Detalles Técnicos

### 1. Archivo .env.example

```bash
# DEX Solana - Environment Configuration Template
# Copy this to .env.local and update values

# Network Configuration
NEXT_PUBLIC_RPC_URL=http://localhost:8899
NEXT_PUBLIC_NETWORK_NAME=Localnet

# Program Configuration (Update after deployment!)
NEXT_PUBLIC_DEX_PROGRAM_ID=6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf

# Token Configuration
NEXT_PUBLIC_TOKEN_A_MINT=So11111111111111111111111111111111111111112
NEXT_PUBLIC_TOKEN_B_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v

# Slippage Configuration (basis points, 100 = 1%)
NEXT_PUBLIC_DEFAULT_SLIPPAGE_BPS=50
NEXT_PUBLIC_MIN_SLIPPAGE_BPS=10
NEXT_PUBLIC_MAX_SLIPPAGE_BPS=500

# Feature Flags
NEXT_PUBLIC_SHOW_PRICE_IMPACT=true
NEXT_PUBLIC_PRICE_IMPACT_WARNING_THRESHOLD=1.0
NEXT_PUBLIC_PRICE_IMPACT_DANGER_THRESHOLD=5.0
NEXT_PUBLIC_ENABLE_SIMULATION=true

# Performance Configuration
NEXT_PUBLIC_MAX_FEE_SOL=0.01
NEXT_PUBLIC_RPC_TIMEOUT_MS=30000
NEXT_PUBLIC_REFRESH_INTERVAL_MS=30000

# Wallet Configuration
NEXT_PUBLIC_WALLET_PRIORITY=phantom,solflare,backpack
```

### 2. Hardcoded Values to Fix

**File: `scripts/deploy-surfpool-full.sh`**
- Line ~50: Program ID hardcoded - Extract to variable
- Line ~48: Token addresses hardcoded - Extract to variables

**File: `solana-dex/Anchor.toml`**
- Line ~9: `solana_dex = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"` - Should be documented as template

**File: `solana-dex/programs/solana-dex/src/lib.rs`**
- Line ~6: `declare_id!("6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf")` - This is correct (program ID), not hardcoded config

### 3. Console.log Cleanup

**Files with console.error/warn:**
- `web/lib/services/dex-service.ts` - 8 occurrences
- `web/lib/config/contracts.ts` - 9 occurrences (acceptable for config errors)
- `web/lib/config/wallet-adapter-config.tsx` - 4 occurrences (acceptable for graceful fallbacks)
- `web/components/features/swap/SwapCard.tsx` - 3 occurrences
- `web/components/features/liquidity/AddLiquidityCard.tsx` - 3 occurrences
- `web/components/features/liquidity/RemoveLiquidityCard.tsx` - 3 occurrences
- `web/components/features/dashboard/Dashboard.tsx` - 1 occurrence
- `web/components/shared/WalletConnectModal.tsx` - 1 occurrence

**Recommended:** Transform to error logging service:
```typescript
// web/lib/utils/logger.ts
export const logger = {
  error: (message: string, ...args: any[]) => {
    if (process.env.NODE_ENV === 'development') {
      console.error(message, ...args);
    }
  },
  warn: (message: string, ...args: any[]) => {
    if (process.env.NODE_ENV === 'development') {
      console.warn(message, ...args);
    }
  },
  info: (message: string, ...args: any[]) => {
    console.info(message, ...args);
  }
};
```

### 4. Lógica de Pool Initialization

**Current Issue:** `add_liquidity` permite añadir liquidity inicial incluso si pool ya está initialized

**Fix Required:**
```rust
pub fn add_liquidity(
    ctx: Context<AddLiquidity>,
    token_a_amount: u64,
    token_b_amount: u64,
) -> Result<()> {
    let total_supply = ctx.accounts.lp_mint.supply;
    
    // NEW: Validate pool initialization state
    require!(!total_supply.eq(&0), ErrorCode::InvalidPool);
    
    // ... rest of logic
}
```

**Alternative Fix (Better):** Check `pool.is_initialized` explicitly:
```rust
require!(
    ctx.accounts.pool.is_initialized,
    ErrorCode::InvalidPool
);
```

### 5. Error Handling Improvement

**Current:** Generic error messages
```typescript
throw new Error("Token accounts not found.");
```

**Improved:**
```typescript
throw new Error(
  `Token accounts not found. Please ensure:\n` +
  `- Wallet is connected\n` +
  `- Associated token accounts exist for your tokens\n` +
  `- Program is deployed and configured correctly`
);
```

### 6. Next.js Configuration

**Current:**
```js
typescript: {
  ignoreBuildErrors: true,
}
```

**Improved:**
```js
typescript: {
  ignoreBuildErrors: false,
},
// Add proper type definitions
compiler: {
  // Enable strict mode
  strict: true,
}
```

### 7. Fee Calculation Unification

**Issue:** Frontend calculates fee as `(amountIn * 3n) / 1000n`
**Backend:** Uses `fees.rs` with constants `TOTAL_FEE_RATE = 30`, `FEE_DENOMINATOR = 10000`

**Fix:** Extract fee calculation to shared types/interface or use frontend constants:
```typescript
// web/lib/config/constants.ts
export const FEE_DENOMINATOR = 10000;
export const TOTAL_FEE_RATE = 30; // 0.3%
export const PROTOCOL_FEE_RATE = 10; // 0.1%
export const LP_FEE_RATE = 20; // 0.2%

export const calculateFee = (amount: bigint): { total: bigint; protocol: bigint; lp: bigint } => {
  const totalFee = (amount * BigInt(TOTAL_FEE_RATE)) / BigInt(FEE_DENOMINATOR);
  const protocolFee = (totalFee * BigInt(PROTOCOL_FEE_RATE)) / BigInt(TOTAL_FEE_RATE);
  const lpFee = totalFee - protocolFee;
  return { total: totalFee, protocol: protocolFee, lp: lpFee };
};
```

### 8. ChartGráfico Real Data

**Current:** Mock data generation
**Improved:** Real pool data feed

```typescript
// In Dashboard.tsx
useEffect(() => {
  if (!isConnected) return;
  
  const fetchAndStorePrice = async () => {
    const data = await DEXService.getSolanaPoolData(wallet, connection);
    
    setChartData(prev => {
      const newPoint = {
        time: new Date().toISOString(),
        price: data.currentPrice,
      };
      return [...prev.slice(-49), newPoint]; // Keep last 50 points
    });
  };
  
  fetchAndStorePrice();
  const interval = setInterval(fetchAndStorePrice, 60000); // 1 min refresh
  return () => clearInterval(interval);
}, [isConnected, wallet, connection]);
```

## Timeline de Implementación

| Fase | Descripción | Estimación |
|------|-------------|------------|
| 1 | Configuration & Environment | 30 min |
| 2 | Code Cleanup | 1 hour |
| 3 | Logic Fixes | 2 hours |
| 4 | Quality Improvements | 1.5 hours |
| 5 | Documentation | 30 min |
| **Total** | | **~6 hours** |

## Commits Propuestos

1. `FE13.0: Create .env.example with full documentation`
2. `FE13.1: Remove hardcoded program ID from deployment scripts`
3. `FE13.2: Replace console.log with structured logging service`
4. `FE13.3: Fix next.config.js TypeScript error handling`
5. `FE13.4: Fix pool initialization logic prevent duplicate addLiquidity`
6. `FE13.5: Improve error messages in DEXService`
7. `FE13.6: Unify fee calculation between frontend and backend`
8. `FE13.7: Improve wallet adapter error handling and logging`
9. `FE13.8: ChartGráfico with real pool data instead of mock`
10. `FE13.9: Final stabilization - Testing & verification`

## Verification Criteria

- ✅ `cargo check` produces 0 warnings, 0 errors
- ✅ `yarn build` completes without TypeScript errors
- ✅ All tests pass (`anchor test`)
- ✅ No hardcoded values in scripts
- ✅ `.env.example` matches `.env.local` structure
- ✅ Console logs removed from production code
- ✅ Error messages are descriptive and actionable
- ✅ Pool initialization logic validated
- ✅ Fee calculation consistent across layers
- ✅ Chart displays real chain data
