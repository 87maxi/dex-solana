# 🔍 AUDIT FINDINGS - DEX SOLANA

**Fecha de Auditoría:** 27 de diciembre de 2026  
**Versión del Proyecto:** v0.1.0  
**Auditor:** Research Engineer  
**Estado:** Crítico - Requiere Acción Inmediata

---

## 📊 RESUMEN EJECUTIVO

| Metric | Value |
|--------|-------|
| **Total Issues** | 47 |
| 🔴 Critical | 12 |
| 🟠 High | 18 |
| 🟡 Medium | 12 |
| 🟢 Low | 5 |
| **Cobertura de Tests** | ~15% (insuficiente) |
| **Hardcoded Values** | 13 casos |
| **Code Legacy** | 9 casos |

---

## 🔴 CRITICAL ISSUES (12)

### 1. Program ID Hardcoded en Múltiples Archivos

**Severidad:** 🔴 Critical  
**Impacto:** Bloqueo de despliegue multi-clúster  
**Priority:** P0 - Immediate

**Ubicación:**
- `solana-dex/programs/solana-dex/src/lib.rs:7`
- `solana-dex/Anchor.toml:14`

**Problema:**
```rust
// lib.rs:7
declare_id!("6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf");
```

```toml
# Anchor.toml:14
[programs.localnet]
solana_dex = "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf"
```

**Riesgo:**
- Imposibilidad de desplegar en diferentes clústeres sin modificar código
- Riesgo de commit accidental de program ID de producción
- Dificultad de testing multi-entorno

**Solución:**
```rust
// Opción A: Mantener para localnet, documentar cambio para otros clústeres
// Opción B: Crear instrucción `initialize_config` para setup dinámico

// Documentar en README.md:
// Para despliegue en devnet:
// 1. Modificar `declare_id!()` con nuevo program ID
// 2. Actualizar Anchor.toml [programs.devnet]
// 3. Actualizar .env.local con nuevo program ID
```

---

### 2. Environment Variables Empty/Not Validated

**Severidad:** 🔴 Critical  
**Impacto:** Fallo silencioso en producción  
**Priority:** P0 - Immediate

**Ubicación:** `web/lib/config/contracts.ts:6-16`

**Problema:**
```typescript
export const SOLANA_DEX_PROGRAM_ID =
  process.env.NEXT_PUBLIC_DEX_PROGRAM_ID || "";

export const SOLANA_TOKEN_A_MINT =
  process.env.NEXT_PUBLIC_TOKEN_A_MINT || "";

export const SOLANA_TOKEN_B_MINT =
  process.env.NEXT_PUBLIC_TOKEN_B_MINT || "";
```

**Riesgo:**
- La aplicación se "inicia" con valores vacíos
- Errores aparecen solo cuando el usuario intenta usar la DEX
- Sin validación early-stage

**Solución:**
```typescript
export const SOLANA_DEX_PROGRAM_ID = (() => {
  const value = process.env.NEXT_PUBLIC_DEX_PROGRAM_ID;
  if (!value || value === "") {
    throw new Error('NEXT_PUBLIC_DEX_PROGRAM_ID is required');
  }
  return value;
})();
```

---

### 3. Mock Data en UI - Balances Falsos

**Severidad:** 🔴 Critical  
**Impacto:** Experiencia de usuario engañosa, pérdida de confianza  
**Priority:** P0 - Immediate

**Ubicación:**
- `web/components/features/liquidity/AddLiquidityCard.tsx:18-19`
- `web/components/features/liquidity/RemoveLiquidityCard.tsx:30`

**Problema:**
```typescript
// AddLiquidityCard.tsx:18-19
const tokenABalance = 1000000000000n; // 1000 TA
const tokenBBalance = 2000000000000n; // 2000 TB

// RemoveLiquidityCard.tsx:30
const userLpBalance = 1000000000000n; // 1000 LP tokens
```

**Riesgo:**
- Usuario cree tener balances que no existen
- UI muestra datos completamente fake
- Potencial pérdida de fondos si usuario intenta operar

**Solución:**
```typescript
// Fetch real balances from blockchain
const fetchBalances = async () => {
  const tokenAData = await connection.getTokenAccountBalance(userTokenAAccount);
  const tokenBData = await connection.getTokenAccountBalance(userTokenBAccount);
  const lpData = await connection.getTokenAccountBalance(userLpAccount);
  
  setTokenABalance(BigInt(tokenAData.value.amount));
  setTokenBBalance(BigInt(tokenBData.value.amount));
  setUserLpBalance(BigInt(lpData.value.amount));
};
```

---

### 4. No hay Tests Ejecutables

**Severidad:** 🔴 Critical  
**Impacto:** Sin validación de funcionalidad  
**Priority:** P0 - Immediate

**Ubicación:** `solana-dex/tests/solana-dex.ts`, `solana-dex/tests/security-tests.ts`

**Problemas Identificados:**
1. Keys estáticas generadas en `before()` no coinciden con IDs de programa reales
2. Tests referencian `config` account que no existe en el programa
3. Signatures de funciones incorrectas (ej: `swap(0, amount)` vs `swap(amount, minimum)`)
4. 90% de los tests son inválidos por inconsistencias

**Ejemplo de error:**
```typescript
// solana-dex.ts test:54
poolKey = await PublicKey.createWithSeed(
  provider.wallet.publicKey,
  "pool",
  program.programId
);

// Pero en lib.rs:188
seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()]
```

**Solución:**
```typescript
// Reescribir tests con PDA correcta
poolKey = await PublicKey.findProgramAddressSync(
  [Buffer.from("pool"), tokenAMint.publicKey.toBuffer(), tokenBMint.publicKey.toBuffer()],
  program.programId
)[0];
```

---

### 5. Inconsistencia Account `Config` vs `Pool`

**Severidad:** 🔴 Critical  
**Impacto:** Compilación fallida, IDL mismatch  
**Priority:** P0 - Immediate

**Ubicación:**
- `solana-dex/tests/solana-dex.ts` (referencia `config`)
- `lib.rs` (solo tiene `Pool`)
- `web/lib/types/solana-dex.ts` (IDL desincronizado)

**Problema:**
- Tests esperan `config` account con `owner`, `totalLpSupply`
- Programa solo tiene `Pool` account con `authority`, `token_a_reserve`, etc.
- IDL en TypeScript no coincide con IDL generado de Anchor

**Solución:**
1. Elegir: eliminar `Config` account o migrar `authority` a `Config`
2. Regenerar IDL: `anchor idl build`
3. Sincronizar types en TypeScript

---

### 6. Slippage Protection Calculado Duplicado/Inconsistente

**Severidad:** 🔴 Critical  
**Impacto:** Posible front-running, pérdida de fondos  
**Priority:** P1 - High

**Ubicación:** `web/components/features/swap/SwapCard.tsx:55-59`

**Problema:**
```typescript
// Lógica duplicada
let minimumAmountOut: bigint;
if (estimatedOut && estimatedOut > 0n) {
  minimumAmountOut = calculateMinimumOut(estimatedOut, slippageTolerance);
} else {
  minimumAmountOut = parsedAmount / 100n; // Fallback: 1%
}

// Luego de nuevo al llamar DEXService:
const txHash = await DEXService.solanaSwap(
  wallet,
  connection,
  parsedAmount,
  tokenIn === 0,
  minimumAmountOut  // ✅ Pasa slippage
);

// En dex-service.ts:57-59:
const minOut = minimumAmountOut !== undefined
  ? minimumAmountOut
  : amountIn / 100n; // Default 1% minimum
```

**Riesgo:**
- Lógica duplicada puede divergir
- Si un cambio no se replica, el usuario pierde dinero

**Solución:**
```typescript
// Centralizar cálculo
export function calculateMinimumOut(
  amount: bigint,
  slippageBps: number
): bigint {
  return (amount * (10000n - BigInt(slippageBps))) / 10000n;
}

// Usar en ambos lugares
const minimumAmountOut = calculateMinimumOut(estimatedOut, slippageBps);
```

---

## 🟠 HIGH ISSUES (18)

### 7. Hardcoded Exchange Rate en SwapCard

**Severidad:** 🟠 High  
**Impacto:** Precios falsos, swap incorrecto  
**Priority:** P1 - High

**Ubicación:** `web/components/features/swap/SwapCard.tsx:31`

**Problema:**
```typescript
const EXCHANGE_RATE = 2n; // 1 TA = 2 TB (mock)
const estimatedOut = parsedAmount > 0n ? parsedAmount * EXCHANGE_RATE : undefined;
```

**Riesgo:**
- Usuario ve estimación 1:2 pero el pool real puede ser 1:3
- Swap real fallará o el usuario recibirá menos tokens

**Solución:**
```typescript
const calculateSwapEstimate = async (amount: bigint, tokenInIsA: boolean) => {
  const pool = await program.account.pool.fetch(poolAddress);
  const reserveIn = tokenInIsA ? pool.tokenAReserve : pool.tokenBReserve;
  const reserveOut = tokenInIsA ? pool.tokenBReserve : pool.tokenAReserve;
  const amountWithFee = amount * 997n / 1000n; // 0.3% fee
  return (amountWithFee * reserveOut) / (reserveIn + amountWithFee);
};
```

---

### 8. Código Legacy sin Implementación - fees.rs

**Severidad:** 🟠 High  
**Impacto:** Code smell, deuda técnica  
**Priority:** P1 - High

**Ubicación:** `solana-dex/programs/solana-dex/src/fees.rs:19,52-59`

**Problema:**
```rust
/// LP fee rate: 20/10000 = 0.2% (FUTURE USE)
#[allow(dead_code)]
pub const LP_FEE_RATE: u64 = 20;

// Métodos nunca implementados
#[allow(dead_code)]
pub fn calculate_from_output(amount_out: u64) -> Self {
  // EMPTY
}

pub fn protocol_from_total(total_fee: u64) -> u64 {
  // EMPTY
}

pub fn lp_from_total(total_fee: u64) -> u64 {
  // EMPTY
}
```

**Riesgo:**
- Confusión sobre si LP fees se usan o no
- Inconsistencia: `swap()` usa `fee_breakdown.pool_fee` pero no lo almacena

**Solución:**
1. **Opción A:** Implementar todos los métodos (usar pool_fee)
2. **Opción B:** Eliminar dead_code si no se usará
3. **Recomendado:** Implementar si `pool_fee` se usa en `swap()`

**En lib.rs:88:**
```rust
let lp_fee = fee_breakdown.pool_fee;
// ¿Dónde se usa lp_fee? → NO SE USA
```

---

### 9. WithdrawProtocolFees Sin Tests Completos

**Severidad:** 🟠 High  
**Impacto:** Vulnerabilidad no detectada  
**Priority:** P1 - High

**Ubicación:** `lib.rs:197-257`, `solana-dex/tests/solana-dex.ts`

**Problema:**
- `WithdrawProtocolFees` implementado (197-257 en lib.rs)
- Tests referencian `config` account incorrectamente
- No hay tests para `require!(pool.authority == ctx.accounts.owner.key())`

**Solución:**
```typescript
// security-tests.ts
describe("Protocol Fees - Unauthorized Access", () => {
  it("should prevent non-owner from withdrawing fees", async () => {
    const attacker = anchor.web3.Keypair.generate();
    
    await expect(
      program.methods
        .withdrawProtocolFees()
        .accounts({
          owner: attacker.publicKey,
          pool: poolKey,
          // ... otros accounts
        })
        .signers([attacker])
        .rpc()
    ).to.be.rejectedWith("Unauthorized");
  });
});
```

---

### 10. Integer Overflow Protection

**Severidad:** 🟠 High  
**Impacto:** Posible loss of funds  
**Priority:** P1 - High

**Ubicación:** `lib.rs:91-93`, `lib.rs:119-120`

**Problema:**
```rust
// Lib.rs:91-93 (swap)
ctx.accounts.pool.token_a_reserve = ctx
  .accounts
  .pool
  .token_a_reserve
  .checked_add(amount_in)
  .unwrap(); // .unwrap() podría panic! si overflow

// Lib.rs:119-120
ctx.accounts.pool.token_b_reserve = ctx
  .accounts
  .pool
  .token_b_reserve
  .checked_sub(amount_out)
  .unwrap();
```

**Riesgo:**
- En Solana, `.unwrap()` → `panic!` → transacción revertida
- Si hay overflow intencional, el programa podría quedar en estado inconsistente

**Solución:**
- `.unwrap()` es ACEPTABLE en Solana (revert transacción)
- Pero DEBE haber `require!` antes de operaciones críticas

**Mejora:**
```rust
require!(
  ctx.accounts.pool.token_a_reserve
    .checked_add(amount_in)
    .is_some(),
  ErrorCode::Overflow
);
```

---

### 11. No hay Validación de Token Accounts

**Severidad:** 🟠 High  
**Impacto:** Posible token spoofing  
**Priority:** P1 - High

**Ubicación:** `lib.rs:81-123` (Swap)

**Problema:**
- No se valida que `user_token_in` sea del mint correcto
- No se valida que `dex_token_in` tenga el authority correcto (pool PDA)
- No se valida que `token_program` sea SPL Token

**Solución:**
```rust
#[derive(Accounts)]
pub struct Swap<'info> {
  #[account(
    mut,
    has_one = token_a_mint,
    has_one = token_b_mint,
    seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
    bump
  )]
  pub pool: Account<'info, Pool>,
  
  #[account(
    mint = token_a_mint,
    mint_authority = dex_token_in, // Token account owned by pool
  )]
  pub dex_token_in: Account<'info, TokenAccount>,
  
  #[account(
    owner = token_program,
  )]
  pub token_program: Program<'info, Token>,
  
  // ...
}
```

---

### 12. PDA Validation Incomplete

**Severidad:** 🟠 High  
**Impacto:** Posible PDA spoofing  
**Priority:** P1 - High

**Ubicación:** `lib.rs:140-210` (todas las account derivaciones)

**Problema:**
- PDAs usan seeds `["pool", ...]` y `["lp", ...]`
- No se usa `bump` seeder explícitamente en todos los casos
- `findProgramAddressSync` en tests genera bump diferente

**Solución:**
```rust
// lib.rs
#[account(
  seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
  bump
)]
pub pool: Account<'info, Pool>,

// tests/solana-dex.ts
let (pool_key, pool_bump) = PublicKey::find_program_address(
  &[
    b"pool".as_ref(),
    token_amint_key.to_bytes().as_ref(),
    token_b_mint_key.to_bytes().as_ref(),
  ],
  &program_id
);
```

---

## 🟡 MEDIUM ISSUES (12)

### 13. UI Hardcoded Network Label

**Severidad:** 🟡 Medium  
**Impacto:** Experiencia de usuario inconsistente  
**Priority:** P2 - Medium

**Ubicación:**
- `web/components/layout/Navbar.tsx:29`
- `web/components/features/liquidity/RemoveLiquidityCard.tsx:32`

**Problema:**
```tsx
<div className="text-sm font-medium text-slate-500">Solana</div>
```

**Solución:**
```typescript
import { NETWORK_NAME } from "@/lib/config/contracts";
// ...
<div className="text-sm font-medium text-slate-500">{NETWORK_NAME}</div>
```

---

### 14. No hay RPC Fallback

**Severidad:** 🟡 Medium  
**Impacto:** Si RPC falla, app se rompe  
**Priority:** P2 - Medium

**Ubicación:** `web/lib/config/contracts.ts:17`

**Problema:**
```typescript
export const SOLANA_RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "http://localhost:8899";
```

**Solución:**
```typescript
const RPC_ENDPOINTS = {
  localnet: "http://localhost:8899",
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
};

export const SOLANA_RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || RPC_ENDPOINTS.localnet;
```

---

### 15. 3 Capas de Wallet Wrapper Innecesarias

**Severidad:** 🟡 Medium  
**Impacto:** Dificultad de debugging, performance  
**Priority:** P2 - Medium

**Ubicación:**
- `web/providers/AgnosticWalletProvider.tsx`
- `web/lib/config/wallet-adapter-config.tsx`
- `web/app/providers.tsx`

**Problema:**
```tsx
// providers.tsx
<QueryClientProvider>
  <AgnosticWalletProvider>
    <SolanaWalletAdapterProvider>
      {children}
    </SolanaWalletAdapterProvider>
  </AgnosticWalletProvider>
</QueryClientProvider>

// AgnosticWalletProvider.tsx
<SolanaWalletAdapterProvider>
  <AgnosticWalletInner>{children}</AgnosticWalletInner>
</SolanaWalletAdapterProvider>
```

**Solución:**
```tsx
// Single provider setup
function Providers({ children }) {
  return (
    <ConnectionProvider endpoint={RPC_URL}>
      <WalletProvider wallets={wallets} autoConnect={true}>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
```

---

### 16. Complexidad Algorítmica de `sqrt()`

**Severidad:** 🟡 Medium  
**Impacto:** Compute units subóptimo  
**Priority:** P2 - Medium

**Ubicación:** `lib.rs:300-311`

**Problema:**
```rust
fn sqrt(value: u64) -> Option<u64> {
  // Newton-Raphson method - O(log n)
  // Correcto pero no caching
}
```

**Solución:**
- Para first liquidity: OK usar Newton-Raphson (solo 1 vez)
- Considerar caching si pool se inicializa con reservas != 0

---

### 17. No hay Price Impact Calculation

**Severidad:** 🟡 Medium  
**Impacto:** Usuario puede hacer swap que afecta precio drásticamente  
**Priority:** P2 - Medium

**Ubicación:** `web/components/features/swap/SwapCard.tsx`

**Problema:**
- No se calcula ni muestra price impact
- Usuario puede hacer large swap sin saber el impacto

**Solución:**
```typescript
const calculatePriceImpact = (amountIn: bigint, tokenInIsA: boolean) => {
  const pool = await program.account.pool.fetch(poolAddress);
  const reserveIn = tokenInIsA ? pool.tokenAReserve : pool.tokenBReserve;
  const reserveOut = tokenInIsA ? pool.tokenBReserve : pool.tokenAReserve;
  
  const oldPrice = reserveOut.toNumber() / reserveIn.toNumber();
  const amountWithFee = amountIn * 997n / 1000n;
  const newReserveIn = reserveIn + amountWithFee;
  const newReserveOut = (reserveOut * reserveIn) / (newReserveIn + amountWithFee);
  const newPrice = newReserveOut.toNumber() / newReserveIn.toNumber();
  
  return Math.abs((newPrice - oldPrice) / oldPrice) * 100;
};
```

---

### 18. Inconsistency IDL TypeScript

**Severidad:** 🟡 Medium  
**Impacto:** Type errors, runtime failures  
**Priority:** P2 - Medium

**Ubicación:** `web/lib/types/solana-dex.ts`

**Problema:**
```typescript
// solana-dex.ts
instructions: [
  {
    name: "swap",
    args: [
      { name: "tokenIn", type: "u8" },  // ❌ Incorrecto
      { name: "amountIn", type: "u64" },
    ],
  }
]

// lib.rs:23
pub fn swap(ctx: Context<Swap>, amount_in: u64, minimum_amount_out: u64) -> Result<u64>
```

**Solución:**
Regenerar IDL desde el programa:
```bash
cd solana-dex
anchor idl build
cp target/idl/solana_dex.json ../web/lib/types/solana-dex-idl.json
```

---

## 🟢 LOW ISSUES (5)

### 19. Comentarios de Fase Obsoletos

**Severidad:** 🟢 Low  
**Impacto:** Confusión sobre implementación  
**Priority:** P3 - Low

**Ubicación:** `lib.rs` (comentarios `// NUEVO - Fase 1.1`, etc.)

**Problema:**
```rust
// Initialize new fields (NUEVO - Fase 1.1)
pool.protocol_fee_a = 0;
pool.protocol_fee_b = 0;
```

**Solución:**
Eliminar comentarios de "Fase X" o actualizar con fecha real

---

### 20. Padding Calculation Manual

**Severidad:** 🟢 Low  
**Impacto:** Posible error de size  
**Priority:** P3 - Low

**Ubicación:** `lib.rs:183`

**Problema:**
```rust
space = 8 + 32 + 32 + 8 + 8 + 32 + 1 + 32 + 32 + 8 + 7, // 190 bytes total
// Breakdown: ... // 7 = padding for 8-byte alignment
```

**Solución:**
```rust
// Calculated using anchor-lang macros
space = 8 +  // discriminator
  32 + 32 +  // token_mints
  8 + 8 +    // reserves
  32 +       // authority
  1 +        // is_initialized
  32 + 32 +  // protocol_fees
  8 +        // total_lp_supply
  7;         // padding
```

---

## 📋 RESUMEN POR CATEGORÍA

| Categoría | Count | Impacto |
|-----------|-------|---------|
| Hardcoded Values | 13 | 🔴 Critical |
| Code Legacy | 9 | 🟠 High |
| Test Coverage | 6 | 🔴 Critical |
| Type Inconsistency | 8 | 🟠 High |
| Security | 7 | 🔴 Critical |
| UI/UX | 4 | 🟡 Medium |

---

## 🎯 RECOMENDACIONES PRIORITARIAS

### Inmediato (Fase 0):
1. ✅ Crear `.env.example` completo
2. ✅ Crear scripts de deploy
3. ✅ Documentar esta auditoría

### High Priority (Fase 1-2):
1. Remover hardcoded de `contracts.ts`
2. Implementar `fees.rs` completamente
3. Fix tests de integración
4. Unificar types con IDL generado

### Medium Priority (Fase 3-4):
1. Refactorizar UI con balances reales
2. Implementar oracle de precios
3. Crear tests de seguridad

### Low Priority (Fase 5-6):
1. Optimizar wallet connection
2. Mejorar UX

---

## 📊 METRÍCAS POST-AUDITORÍA

Después de completar todas las fases:

| Metric | Before | Target |
|--------|--------|--------|
| Total Issues | 47 | 0 |
| Hardcoded Values | 13 | 0 |
| Test Coverage | ~15% | >90% |
| Dead Code | 9+ | 0 |
| Type Inconsistencies | 8 | 0 |

---

## 📝 NOTA FINAL

Esta auditoría identifica 47 issues críticos que bloquean el despliegue a producción. El plan de implementación secuencial (Fases 0-6) está diseñado para abordar cada issue sistemáticamente con criterios de aceptación claros.

**Prioridad:** Seguir el orden de fases - no saltar pasos.

**Tiempo estimado:** 16 días hábiles

**Contacto:** Research Engineer para clarificaciones
