# Frontend Refactoring Plan - DEX Solana

**Fecha:** 2026-11-12  
**Estado:** Plan de Refactorización  
**Objetivo:** Frontend consistente con smart contract actualizado

---

## 📋 RESUMEN EJECUTIVO

El frontend actual del DEX Solana tiene **inconsistencias críticas** con el smart contract refactorizado. Este plan detalla todos los cambios necesarios para alineación completa.

**Problemas Críticos Identificados:**
1. ✅ Anchor version mismatch (0.30.1 vs 0.32.1)
2. ✅ Program ID incorrecto hardcodeado
3. ✅ Method signatures inconsistentes
4. ✅ Faltan funcionalidades de fees
5. ✅ Cálculo de LP tokens incorrecto

---

## 🎯 OBJETIVOS DE REFACTORIZACIÓN

### Prioridad ALTA (Crítico)
- [ ] Actualizar @coral-xyz/anchor a 0.32.1
- [ ] Corregir program ID: `6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf`
- [ ] Fixar method signatures en swap
- [ ] Implementar withdraw protocol fees UI
- [ ] Agregar slippage control

### Prioridad MEDIA
- [ ] Eliminar viem/wagmi dependencies
- [ ] Actualizar tipos de datos para Pool
- [ ] Implementar balances reales de tokens
- [ ] Corregir cálculo de LP tokens

### Prioridad BAJA (Mejoras)
- [ ] Mostrar fees acumulados en UI
- [ ] Agregar feedback de fees
- [ ] Mejorar UX para liquidity operations

---

## 🔧 INCONSISTENCIAS DETALLADAS

### 1. Anchor Version Mismatch 🔴 CRÍTICO

**Problema:**
- Frontend: `@coral-xyz/anchor@^0.30.1`
- Programa: `anchor_version = "0.32.1"`

**Impacto:** IDL incompatibilidad, posibles errores de serialización

**Solución:**
```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.32.1"  // Actualizar de 0.30.1
  }
}
```

---

### 2. Program ID Incorrecto 🔴 CRÍTICO

**Código Actual (CORRECTO):**
```rust
declare_id!("6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf");
```

**Código Frontend (INCORRECTO):**
```typescript
const programId = new PublicKey(
  "5p8iy2yZWb4xjHj17AAoZwAFzFY4Zh4c2e3dV32uRRH3"  // ❌ INCORRECTO
);
```

**Impacto:** Transacciones fallidas, programa no encontrado

**Solución:**
```typescript
// Agregar a solana-dex/.env.local
NEXT_PUBLIC_DEX_PROGRAM_ID=6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf

// Actualizar en contracts.ts
export const SOLANA_DEX_PROGRAM_ID = process.env.NEXT_PUBLIC_DEX_PROGRAM_ID || "6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf";
```

---

### 3. Method Signature Inconsistency 🔴 CRÍTICO

**Smart Contract (CORRECTO):**
```rust
pub fn swap(ctx: Context<Swap>, amount_in: u64, minimum_amount_out: u64) -> Result<u64>
```

**Frontend (INCORRECTO):**
```typescript
// ❌ Wrong signature
swap(tokenInIsA, amount)

// ✅ Should be
swap(amount, minimumAmountOut)
```

**Impacto:** Transacciones fallidas, errors de validación

**Solución:**
```typescript
// DexService
async solanaSwap(
  wallet,
  connection,
  amountIn: bigint,
  tokenInIsA: boolean,
  minimumAmountOut?: bigint  // Optional slippage
) {
  const program = new Program(IDL, provider);
  
  const tx = await program.methods
    .swap(amountIn, minimumAmountOut || 0n)  // ✅ Correct signature
    .accounts({...})
    .rpc();
}
```

---

### 4. Missing Protocol Fees UI 🔴 CRÍTICO

**Smart Contract:**
```rust
pub fn withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>) -> Result<()>
```

**Frontend:** ❌ **NO IMPLEMENTADO**

**Impacto:** Owner no puede retirar fees acumulados

**Solución - Nuevo Componente:**
```typescript
// components/features/fees/ProtocolFeesCard.tsx
export function ProtocolFeesCard() {
  const [protocolFeeA, setProtocolFeeA] = useState<bigint>(0n);
  const [protocolFeeB, setProtocolFeeB] = useState<bigint>(0n);
  
  const handleWithdraw = async () => {
    await DEXService.withdrawProtocolFees(wallet, connection);
  };
  
  return (
    <Card>
      <h3>Protocol Fees</h3>
      <div>Fee A: {formatFee(protocolFeeA)}</div>
      <div>Fee B: {formatFee(protocolFeeB)}</div>
      <Button onClick={handleWithdraw}>Withdraw Fees</Button>
    </Card>
  );
}
```

---

### 5. Missing Slippage Control 🔴 CRÍTICO

**Smart Contract:**
```rust
pub fn swap(ctx: Context<Swap>, amount_in: u64, minimum_amount_out: u64)
```

**Frontend:** ❌ **NO IMPLEMENTADO**

**Solución:**
```typescript
// Agregar en SwapCard
const [slippageTolerance, setSlippageTolerance] = useState("0.5"); // %

const minimumAmountOut = estimatedOut * (1n - BigInt(slippageTolerance) / 100n);

async handleSwap() {
  const minimumAmountOut = estimatedOut * (100n - BigInt(slippageTolerance)) / 100n;
  await DEXService.solanaSwap(wallet, connection, parsedAmount, tokenInIsA, minimumAmountOut);
}
```

---

### 6. Unnecessary EVM Dependencies 🟡 MEDIO

**Current Dependencies:**
```json
{
  "viem": "^2.47.6",      // ❌ Innecesario
  "wagmi": "^3.6.0"       // ❌ Innecesario
}
```

**Solución:**
```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.32.1",
    "@solana/spl-token": "^0.4.14",
    "@solana/web3.js": "^1.98.4",
    "@solana/wallet-adapter-react": "^0.15.28"
    // ❌ Eliminar: viem, wagmi
  }
}
```

---

### 7. Incomplete Pool Types 🟡 MEDIO

**Smart Contract Pool:**
```rust
pub struct Pool {
    pub token_a_mint: Pubkey,
    pub token_b_mint: Pubkey,
    pub token_a_reserve: u64,
    pub token_b_reserve: u64,
    pub authority: Pubkey,
    pub is_initialized: bool,
    pub protocol_fee_a: u64,
    pub protocol_fee_b: u64,
    pub total_lp_supply: u64,
}
```

**Frontend Types (CORRECTO):**
```typescript
export interface Pool {
  programId: string;
  tokenAMint: string;
  tokenBMint: string;
  tokenAReserve: bigint;
  tokenBReserve: bigint;
  protocolFeeA: bigint;      // ✅ Ya incluido
  protocolFeeB: bigint;      // ✅ Ya incluido
  totalLpSupply: bigint;     // ✅ Ya incluido
  authority: string;         // ✅ Ya incluido
  isInitialized: boolean;    // ✅ Ya incluido
}
```

---

### 8. Mock Balances 🟡 MEDIO

**Actual:**
```typescript
// Mock balances
setTokenABalance(1000000000000n); // ❌ Hardcoded
```

**Solución - Real Balances:**
```typescript
async function getRealBalances() {
  const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
    wallet.publicKey,
    { mint: tokenAMint }
  );
  const balance = tokenAccounts.value[0]?.account.data.parsed.info.tokenAmount.uiAmount || 0;
  setTokenABalance(BigInt(balance * 1e6)); // Convert to 6 decimals
}
```

---

### 9. AddLiquidity LP Token Calculation 🟡 MEDIO

**Smart Contract (CORRECTO):**
```rust
let lp_tokens_to_mint = if total_supply == 0 {
    sqrt(token_a_amount.checked_mul(token_b_amount).unwrap()).unwrap()
} else {
    std::cmp::min(from_a, from_b)
};
```

**Frontend (INCORRECTO):**
```typescript
// ❌ Wrong: simple addition
setEstimatedLPTokens(parsedAmountA + parsedAmountB);
```

**Solución:**
```typescript
// Implementar sqrt en frontend
function integerSqrt(x: bigint): bigint {
  if (x === 0n) return 0n;
  let x0 = x;
  let x1 = (x + 1n) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x / x1 + x1) / 2n;
  }
  return x0;
}

// En useEffect
useEffect(() => {
  if (parsedAmountA > 0n && parsedAmountB > 0n) {
    const lpTokens = integerSqrt(parsedAmountA * parsedAmountB);
    setEstimatedLPTokens(lpTokens);
  }
}, [parsedAmountA, parsedAmountB]);
```

---

## 📁 ARCHIVOS A MODIFICAR

### Fase 1: Correcciones Críticas

1. **`package.json`** - Actualizar anchor version
2. **`lib/config/contracts.ts`** - Agregar program ID correcto
3. **`lib/services/dex-service.ts`** - Corregir method signatures
4. **`components/features/swap/SwapCard.tsx`** - Agregar slippage control

### Fase 2: Nuevas Funcionalidades

5. **`components/features/fees/ProtocolFeesCard.tsx`** - NUEVO
6. **`lib/utils/format.ts`** - NUEVO utilities para fees
7. **`lib/services/fee-service.ts`** - NUEVO servicio de fees

### Fase 3: Mejoras

8. **`lib/services/dex-service.ts`** - Implementar balances reales
9. **`components/features/liquidity/AddLiquidityCard.tsx`** - Corregir LP calculation
10. **`app/page.tsx`** - Integrar nuevos componentes

---

## 🧪 TESTING PLAN

### Unit Tests (Frontend)
- [ ] Test DEXService methods
- [ ] Test swap with slippage
- [ ] Test LP token calculation
- [ ] Test fee withdrawal

### Integration Tests
- [ ] Test swap flow end-to-end
- [ ] Test add liquidity flow
- [ ] Test remove liquidity flow
- [ ] Test withdraw fees flow

---

## 📊 MÉTRICAS DE PROGRESO

| Fase | Status | Tareas | Tiempo Estimado |
|------|--------|--------|-----------------|
| 1 | TODO | 4 correcciones críticas | 2-3 horas |
| 2 | TODO | 3 nuevas funcionalidades | 3-4 horas |
| 3 | TODO | 3 mejoras UX | 2-3 horas |
| **Total** | **TODO** | **10 tareas** | **7-10 horas** |

---

## ✅ CHECKLIST DE VERIFICACIÓN

- [ ] Anchor version actualizado a 0.32.1
- [ ] Program ID correcto en todas las llamadas
- [ ] Method signatures consistentes
- [ ] Protocol fees UI implementada
- [ ] Slippage control implementado
- [ ] EVM dependencies eliminadas
- [ ] LP token calculation correcta
- [ ] Balances reales implementados
- [ ] Tests passing
- [ ] Build sin errors ni warnings

---

## 🚀 PRÓXIMOS PASOS

1. **Fase 1 (HOY)**: Correcciones críticas
   - Actualizar package.json
   - Corregir program ID
   - Fix swap method signatures
   - Agregar slippage control

2. **Fase 2 (MAÑANA)**: Nuevas funcionalidades
   - Protocol fees UI
   - Fee withdrawal
   - Fee display

3. **Fase 3 (SIGUIENTE)**: Mejoras
   - Balances reales
   - LP calculation correcta
   - Testing exhaustivo

---

**Estado del Plan:** Listo para ejecución  
**Fecha:** 2026-11-12  
**Prioridad:** CRÍTICA
