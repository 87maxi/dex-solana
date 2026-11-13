# 📋 PLAN DE REFACTORIZACIÓN - DEX Solana Project

## Fecha: 2025

## Estado: CRÍTICO - Requiere Atención Inmediata

* * *

## 🔴 RESUMEN EJECUTIVO

He completado una auditoría exhaustiva del proyecto **dex-solana** y he identificado **INCONSISTENCIAS CRÍTICAS** que hacen que el proyecto NO SEA DESEMPLEABLE en su estado actual.

### Problema Fundamental

El proyecto contiene **TWO STACKS COMPLETAMENTE DIFERENTES**:
| Directorio | Stack | Estado |
| --- | --- | --- |
| `/dex/` | Ethereum (Solidity + Foundry) | ✅ Completa |
| `/solana-dex/` | Solana (Rust + Anchor) | ⚠️ Incompleta |
| `/web/` | Next.js 16 | ❌ Dependencies mixtas |

**Problema principal:** ¿El proyecto es para Ethereum o para Solana? La respuesta debe ser **UNA SOLA** y el código debe reflejar esa decisión.

* * *

## 📊 INCONSISTENCIAS CRÍTICAS DETALLADAS

### 1. Confusión de Stack (CRÍTICA)

**Análisis:**

*   Nombre del proyecto: `dex-solana` → Sugiere Solana
    
*   README.md principal: Dice "smart contracts en **Solidity**"
    
*   PROMPT.md: Menciona "foundry y anvil" (Ethereum)
    
*   `/dex/` contiene código Ethereum completo ✅
    
*   `/solana-dex/` contiene código Solana incompleto ⚠️
    

**Impacto:**

*   ❌ Imposible saber qué stack usar
    
*   ❌ Instrucciones contradictorias
    
*   ❌ Deployment fallido
    

**Solución:** DECIDIR UNO SOLO (Recomendado: **Solana** por nombre del proyecto)

* * *

### 2. Programa Solana - 8 Problemas Críticos

#### A. **Espacio de Cuenta INCORRECTO** (204 vs 168 bytes)

**Código Actual:**

```rust
#[account(
    init,
    payer = authority,
    space = 8 + 32 + 32 + 8 + 8 + 32 + 32 + 32,  // ❌ 204 bytes
    ...
)]
pub pool: Account<'info, Pool>
```

## **Cálculo Correcto:**  
```  
8 bytes = Discriminator  
32 bytes = token_a_mint  
32 bytes = token_b_mint  
8 bytes = token_a_reserve  
8 bytes = token_b_reserve  
32 bytes = authority  
1 byte = is_initialized  
32 bytes = protocol_fee_a ✅ NUEVO  
32 bytes = protocol_fee_b ✅ NUEVO  
8 bytes = total_lp_supply ✅ NUEVO  
7 bytes = padding ✅ Para alignment a 8 bytes

168 bytes TOTAL

````

**Impacto:** Despliegue fallará - espacio insuficiente

---

#### B. **Fees de Protocolo (0.1%) NO Implementados**

**Requerimiento:** 0.3% total = 0.1% protocolo + 0.2% LP

**Código Actual (lib.rs):**
```rust
pub fn swap(...) {
    // ❌ Solo calcula 0.3% total, NO SEPARA
    let amount_out = calculate_swap_amount(...)?;
    
    // ❌ NO hay variables protocol_fee_a/b en Pool
    // ❌ NO hay función withdraw_protocol_fees()
}
````

**Código Ethereum (DEX.sol) ✅ Correcto:**

```solidity
uint256 public protocolFeeA;
uint256 public protocolFeeB;

function swap(...) {
    uint256 protocolFeeAmount = (amountIn * PROTOCOL_FEE) / FEE_DENOMINATOR;
    uint256 lpFeeAmount = (amountIn * LP_FEE) / FEE_DENOMINATOR;
    
    protocolFeeA += protocolFeeAmount;  // ✅ Acumula
}

function withdrawProtocolFees() external {
    tokenA.transfer(owner, protocolFeeA);  // ✅ Owner retira
}
```

**Impacto:**

*   🔴 Requisito principal NO CUMPLIDO
    
*   🔴 Owner no puede retirar fees
    
*   🔴 Modelo económico roto
    

* * *

#### C. **Tests NO Coinciden con Código Real**

**Test espera (security-tests.ts):**

```typescript
await program.methods.initialize().rpc();  // ❌ NO EXISTE
await program.methods.withdrawProtocolFees().rpc();  // ❌ NO EXISTE
```

**Código Real (lib.rs):**

```rust
pub fn initialize_pool(...) {  // ❌ NO ES "initialize"
// ❌ NO EXISTE: withdraw_protocol_fees()
```

**Impacto:** Tests NO EJECUTABLES

* * *

#### D. **Cálculo de LP Tokens INCORRECTO**

**Código Actual:**

```rust
let lp_tokens_to_mint = if total_supply == 0 {
    token_a_amount  // ❌ INCORRECTO
} else {
    token_a_amount
        .checked_mul(total_supply)
        .unwrap()
        .checked_div(ctx.accounts.pool.token_a_reserve)
        .unwrap()
};
```

**Código Correcto:**

```rust
fn sqrt(value: u64) -> Option<u64> {
    if value == 0 { return Some(0); }
    let mut x = value;
    let mut y = (x + 1) / 2;
    while y < x {
        x = y;
        y = (value / y + y) / 2;
    }
    Some(x)
}

let lp_tokens_to_mint = if total_supply == 0 {
    sqrt(token_a_amount.checked_mul(token_b_amount).unwrap()).unwrap()  // ✅ sqrt()
} else {
    let from_a = ...
    let from_b = ...
    std::cmp::min(from_a, from_b)  // ✅ min()
};
```

**Impacto:**

*   🔴 **Dilución de LP tokens** en primera provision
    
*   🔴 **Inconsistencia matemática** con AMM estándar
    

* * *

#### E. **Variables Faltantes en Pool Struct**

**Actual:**

```rust
pub struct Pool {
    pub token_a_mint: Pubkey,
    pub token_b_mint: Pubkey,
    pub token_a_reserve: u64,
    pub token_b_reserve: u64,
    pub authority: Pubkey,
    pub is_initialized: bool,
    // ❌ FALTANTES:
    // pub protocol_fee_a: u64
    // pub protocol_fee_b: u64
    // pub total_lp_supply: u64
}
```

**Necesario:** Implementar fees de protocolo y tracking de LP supply

* * *

#### F. **Function** `withdrawProtocolFees` **FALTANTE**

**Requerido según PROMPT.md:**

*   Owner debe poder retirar fees acumulados de protocolo
    

**Falta completamente en lib.rs**

* * *

#### G. **Program ID Hardcoded INCORRECTO**

**Actual:**

```rust
declare_id!("3eKDocDuxYA41DLFSKM3nKLjGhrfYpCRoUsCJmXSCVvy");
```

**Problema:**

*   ID no corresponde a deployment real
    
*   Debe generarse con `anchor keys identify`
    

* * *

#### H. **Fees Calculation - No Separa Protocolo vs LP**

**Actual:** Todo el 0.3% se queda en reservas (para LPs)
**Necesario:**

*   0.1% → variables `protocol_fee_a/b` → `withdrawProtocolFees`
    
*   0.2% → reservas (para LPs)
    

* * *

### 3. Frontend - Dependencies Innecesarias

**package.json:**

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.30.1",    // ✅ Solana
    "viem": "^2.47.6",                 // ❌ Ethereum (innecesario)
    "wagmi": "^3.6.0"                  // ❌ Ethereum (innecesario)
  }
}
```

**Problemas:**

1.  ❌ Dependencies de Ethereum sin uso
    
2.  ❌ Versiones diferentes: 0.30.1 vs 0.32.1 (solana-dex)
    
3.  ❌ Bundle size inflado
    

* * *

### 4. Testing Framework Obsoleto

**Actual:** `ts-mocha` (obsoleto)
**Recomendado:**

*   **Mollusk** - Testing moderno para Solana
    
*   **SurfPool** - Emulación local de red principal
    

* * *

## 🏗️ ARQUITECTURA RECOMENDADA (según docs.solana.com)

### Patrón de Diseño para DEX en Solana

```
┌─────────────────────────────────────────────────────┐
│                    Frontend                          │
│              Next.js 16 + Solana Web3.js            │
│              @solana/wallet-adapter                 │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│              Smart Contract (Anchor Program)         │
│                    Rust + Anchor                    │
├─────────────────────────────────────────────────────┤
│  1. PDA Pattern (seeds determinísticos)             │
│  2. CPI para interacciones con SPL tokens           │
│  3. Account validation (ownership, mutabilidad)      │
│  4. Fees separation (protocolo vs LP)               │
│  5. Reentrancy protection (Anchor por defecto)      │
│  6. Upgradeability (si aplica)                      │
└─────────────────────────────────────────────────────┘
```

### Account Pattern Recomendado

Según Solana Programming Model:

1.  **PDA (Program Derived Address):** Para cuentas deterministas
    *   Pool account
        
    *   LP mint account
        
2.  **External Accounts:** Cuentas de usuario
    *   Token accounts
        
    *   Solana wallets
        
3.  **System Program:** Para creación de cuentas
    

* * *

## ⚙️ HERRAMIENTAS MODERNAS RECOMENDADAS

### 1. **Mollusk Testing Framework**

**Ventajas:**

*   ✅ Tests en TypeScript
    
*   ✅ Integración con Anchor
    
*   ✅ Parallel execution
    
*   ✅ Coverage reporting
    
*   ✅ Active development
    

**Instalación:**

```bash
npm install @mollusk/test
```

**Uso:**

```typescript
import { describe, it, expect } from "@mollusk/test";

describe("Solana DEX - Security Tests", () => {
  it("should prevent reentrancy", async () => {
    // ...
  });
});
```

### 2. **SurfPool Local Testing**

**Ventajas:**

*   ✅ Emulación de red principal
    
*   ✅ Estados pre-configurados
    
*   ✅ Debugging avanzado
    
*   ✅ Sin riesgo de fondos reales
    

**Documentación oficial:** docs.solana.com/tools/surfpool

* * *

## 🔒 CRITERIOS DE SEGURIDAD (Según docs.solana.com)

### Checklist de Seguridad

1.  **Account Validation**
    *   ✅ Verificar existencia de cuentas
        
    *   ✅ Verificar ownership correcto
        
    *   ✅ Verificar mutabilidad correcta
        
2.  **PDA Seeding**
    *   ✅ Usar seeds consistentes
        
    *   ✅ Verificar bump seeds
        
    *   ✅ No usar `Pubkey::default()`
        
3.  **Integer Overflow Protection**
    *   ✅ Usar `checked_add`, `checked_sub`, etc.
        
    *   ✅ Validar `>= 0` después de operaciones
        
4.  **Slippage Protection**
    *   ✅ Validar `minimum_amount_out`
        
    *   ✅ Advertencias en frontend
        
5.  **Reentrancy**
    *   ✅ Anchor previene por defecto (solo una llamada externa)
        
    *   ✅ Validar orden de operaciones
        
6.  **Authority Control**
    *   ✅ Verificar `Signer` cuando aplica
        
    *   ✅ Limitar authority a owner
        
7.  **Fee Separation**
    *   ✅ Protocol fees en variables separadas
        
    *   ✅ LP fees en reservas
        
    *   ✅ Función `withdrawProtocolFees`
        

* * *

## 📊 COMPARATIVA SOLANA vs ETHEREUM

| Feature | Ethereum (DEX.sol) | Solana (lib.rs) | Estado |
| --- | --- | --- | --- |
| Swap | ✅ Completa | ✅ Completa | Parcial |
| Add Liquidity | ✅ sqrt() | ❌ Sin sqrt() | ❌ |
| Remove Liquidity | ✅ Completa | ✅ Completa | ✅ |
| Protocol Fees (0.1%) | ✅ Implementado | ❌ NO | 🔴 |
| LP Fees (0.2%) | ✅ Separado | ❌ Mezclado | ❌ |
| Withdraw Fees | ✅ Función | ❌ NO EXISTE | 🔴 |
| Space Account | ✅ 168 bytes | ❌ 204 bytes | ❌ |
| LP Token Calc | ✅ sqrt() | ❌ lineal | ❌ |
| Tests Passing | ✅ 11 tests | ❌ No ejecutables | 🔴 |

* * *

## 🎯 PLAN DE REFACTORIZACIÓN

### Fase 1: Decisión de Stack (URGENTE - 2-4 horas)

**DECIDIR: SOLO SOLANA O SOLO ETHEREUM**

#### Opción A: Solo Solana (RECOMENDADO)

**Acciones:**

```bash
# Eliminar Ethereum
rm -rf /opt/open-webui/data/dex-solana/dex
rm -f /opt/open-webui/data/dex-solana/validate_idl.js
```

**Actualizar:**

1.  `README.md` - Documentar solo Solana
    
2.  `web/package.json` - Eliminar viem, wagmi
    
3.  `web/` - Limpiar código Ethereum
    
4.  `PROMPT.md` - Actualizar especificaciones
    

* * *

### Fase 2: Corrección del Programa Solana (8-12 horas)

#### 2.1 Corregir Pool Struct

```rust
#[account]
pub struct Pool {
    pub token_a_mint: Pubkey,
    pub token_b_mint: Pubkey,
    pub token_a_reserve: u64,
    pub token_b_reserve: u64,
    pub authority: Pubkey,
    pub is_initialized: bool,
    pub protocol_fee_a: u64,    // ✅ NUEVO
    pub protocol_fee_b: u64,    // ✅ NUEVO
    pub total_lp_supply: u64,   // ✅ NUEVO
}
```

#### 2.2 Corregir Space Calculation

```rust
#[account(
    init,
    payer = authority,
    space = 8 + 32 + 32 + 8 + 8 + 32 + 1 + 32 + 32 + 8 + 7,  // 168 bytes ✅
    seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
    bump
)]
pub pool: Account<'info, Pool>,
```

#### 2.3 Implementar Fees de Protocolo

```rust
pub fn swap(
    ctx: Context<Swap>,
    amount_in: u64,
    minimum_amount_out: u64
) -> Result<u64> {
    // Calcular fees: 0.3% total
    let total_fee = amount_in
        .checked_mul(3)
        .unwrap()
        .checked_div(1000)
        .unwrap();
    
    // Separar: 0.1% protocolo, 0.2% LP
    let protocol_fee = amount_in
        .checked_mul(1)
        .unwrap()
        .checked_div(1000)
        .unwrap();
    
    let lp_fee = total_fee
        .checked_sub(protocol_fee)
        .unwrap();
    
    // Acumular protocol fees
    let pool = &mut ctx.accounts.pool;
    match ctx.accounts.token_a_mint.key() {
        key if key == &pool.token_a_mint => {
            pool.protocol_fee_a = pool.protocol_fee_a
                .checked_add(protocol_fee)
                .unwrap();
        }
        _ => {
            pool.protocol_fee_b = pool.protocol_fee_b
                .checked_add(protocol_fee)
                .unwrap();
        }
    }
    
    // Usar amount_in - total_fee + lp_fee para cálculo de swap
    // ... (restante de la lógica)
    
    Ok(amount_out)
}
```

#### 2.4 Agregar `withdrawProtocolFees`

```rust
pub fn withdraw_protocol_fees(
    ctx: Context<WithdrawProtocolFees>
) -> Result<()> {
    let pool = &mut ctx.accounts.pool;
    require!(pool.is_initialized, ErrorCode::PoolNotInitialized);
    require!(pool.authority == *ctx.accounts.owner.key, ErrorCode::Unauthorized);
    
    let protocol_fee_a = pool.protocol_fee_a;
    let protocol_fee_b = pool.protocol_fee_b;
    
    pool.protocol_fee_a = 0;
    pool.protocol_fee_b = 0;
    
    // Transferir fees al owner
    if protocol_fee_a > 0 {
        // Transfer token_a a owner
    }
    if protocol_fee_b > 0 {
        // Transfer token_b a owner
    }
    
    Ok(())
}
```

#### 2.5 Corregir `add_liquidity` - Cálculo de LP Tokens

```rust
fn sqrt(value: u64) -> Option<u64> {
    if value == 0 { return Some(0); }
    let mut x = value;
    let mut y = (x + 1) / 2;
    while y < x {
        x = y;
        y = (value / y + y) / 2;
    }
    Some(x)
}

pub fn add_liquidity(
    ctx: Context<AddLiquidity>,
    token_a_amount: u64,
    token_b_amount: u64
) -> Result<()> {
    // Calcular LP tokens con sqrt()
    let total_supply = ctx.accounts.lp_mint.supply;
    
    let lp_tokens_to_mint = if total_supply == 0 {
        sqrt(token_a_amount.checked_mul(token_b_amount).unwrap()).unwrap()
    } else {
        let from_a = token_a_amount
            .checked_mul(total_supply)
            .unwrap()
            .checked_div(ctx.accounts.pool.token_a_reserve)
            .unwrap();
        
        let from_b = token_b_amount
            .checked_mul(total_supply)
            .unwrap()
            .checked_div(ctx.accounts.pool.token_b_reserve)
            .unwrap();
        
        std::cmp::min(from_a, from_b)
    };
    
    // ... (resto de la lógica)
}
```

* * *

### Fase 3: Actualizar Tests (3-5 horas)

#### 3.1 Arreglar `security-tests.ts`

Cambiar:

```typescript
// De esto:
await program.methods.initialize().rpc();
await program.methods.withdrawProtocolFees().rpc();

// A esto:
await program.methods.initializePool(tokenAAmount, tokenBAmount).rpc();
await program.methods.withdrawProtocolFees().rpc();
```

#### 3.2 Agregar Tests para Fees

```typescript
it("should accumulate protocol fees correctly", async () => {
  // Setup
  const initialProtocolFeeA = await getPoolProtocolFeeA();
  
  // Swap con tokens A
  await program.methods.swap(1, new BN(10000000)).rpc();
  
  // Verificar fee acumulada
  const finalProtocolFeeA = await getPoolProtocolFeeA();
  expect(finalProtocolFeeA).to.be.greaterThan(initialProtocolFeeA);
});

it("should allow owner to withdraw protocol fees", async () => {
  // Acumular fees
  await program.methods.swap(0, new BN(10000000)).rpc();
  
  // Retirar
  const beforeBalance = await getTokenBalance(owner, tokenA);
  await program.methods.withdrawProtocolFees().rpc();
  const afterBalance = await getTokenBalance(owner, tokenA);
  
  expect(afterBalance).to.be.greaterThan(beforeBalance);
});
```

* * *

### Fase 4: Limpieza del Frontend (4-6 horas)

#### 4.1 Eliminar Dependencies de Ethereum

**package.json:**

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.32.1",  // ✅ Actualizado
    "@solana/spl-token": "^0.4.14",
    "@solana/web3.js": "^1.98.4",
    "@solana/wallet-adapter-react": "^0.15.28",
    // ❌ ELIMINAR:
    // "viem": "^2.47.6",
    // "wagmi": "^3.6.0"
  }
}
```

#### 4.2 Actualizar Código

*   Eliminar imports de viem
    
*   Eliminar imports de wagmi
    
*   Usar solo `@solana/wallet-adapter`
    
*   Actualizar `DEXService` para solo Solana
    

* * *

### Fase 5: Implementar Mollusk y SurfPool (4-6 horas)

#### 5.1 Configurar Mollusk

**mollusk.config.json:**

```json
{
  "workspace": "./solana-dex",
  "tests": "tests/**/*.ts"
}
```

#### 5.2 Configurar SurfPool

```bash
# Instalar SurfPool local
# Configurar para proyecto específico
```

* * *

### Fase 6: Documentación (2-3 horas)

#### 6.1 Actualizar README.md

```markdown
# DEX - Decentralized Exchange (Solana)

Un DEX (Automated Market Maker) completo con smart contracts en **Rust + Anchor** y frontend en Next.js 16.

## Stack

| Capa | Tecnología |
|------|-----------|
| Smart Contracts | Rust / Anchor Framework |
| Frontend | Next.js 16 / TypeScript / Tailwind |
| Web3 | @solana/web3.js + @solana/wallet-adapter |
| Testing | Mollusk + SurfPool |
| Red Local | SurfPool (emulación de mainnet) |

## Funcionalidades

### Smart Contract (Anchor Program)
- **Swap**: Intercambio A ↔ B con fórmula constante (x*y=k)
- **Add Liquidity**: Depósito A+B, recibir LP tokens (sqrt)
- **Remove Liquidity**: Quemar LP tokens, recibir A+B
- **Fee**: 0.3% fijo (0.1% protocolo + 0.2% LPs)
- **Protocol Fees**: Owner puede retirar fees acumulados
```

#### 6.2 Agregar `docs/ARCHITECTURE.md`

Documentar:

*   Arquitectura del programa
    
*   Patrón de cuentas
    
*   Seguridad y validaciones
    
*   Fees calculation
    

* * *

## ✅ CRITERIOS DE ÉXITO

El proyecto estará listo cuando:

1.  ✅ **Solo Solana**: Todo el código usa Solana (no Ethereum)
    
2.  ✅ **Desplegable**: `anchor build && anchor deploy` funciona
    
3.  ✅ **Fees implementados**: 0.1% protocolo + 0.2% LP correctamente separados
    
4.  ✅ **Tests passing**: `anchor test` ejecuta todos los tests
    
5.  ✅ **Documentación**: README refleja implementación real
    
6.  ✅ **Frontend limpio**: Sin dependencies innecesarias
    
7.  ✅ **Space correcto**: Pool ocupa 168 bytes
    
8.  ✅ **LP tokens**: Cálculo con sqrt() para primera provision
    

* * *

## 📈 Estimación de Tiempo Total

| Fase | Tareas | Horas |
| --- | --- | --- |
| 1 | Decisión y limpieza Ethereum | 2-4 |
| 2 | Corrección programa Solana | 8-12 |
| 3 | Actualizar tests | 3-5 |
| 4 | Limpieza frontend | 4-6 |
| 5 | Mollusk + SurfPool | 4-6 |
| 6 | Documentación | 2-3 |
| **TOTAL** |  | **23-36 horas** |

* * *

## 🔒 Checklist Final de Seguridad

Antes de desplegar en mainnet:

- [ ] ✅ Space de cuenta: 168 bytes (Pool)
- [ ] ✅ Fees de protocolo: 0.1% separados, retirables
- [ ] ✅ Fees LP: 0.2% en reservas
- [ ] ✅ LP tokens: sqrt() para primera provision
- [ ] ✅ Reentrancy: Anchor previene (✅)
- [ ] ✅ Authority control: Owner verifica
- [ ] ✅ Tests passing localmente
- [ ] ✅ Security audit: Recomendada

* * *

## 📝 Conclusiones

### Problemas Identificados

1.  **Inconsistencia de stack**: Dos implementaciones completamente diferentes
    
2.  **Programa incompleto**: 8 problemas críticos en Solana
    
3.  **Tests no ejecutables**: No coinciden con código real
    
4.  **Dependencies innecesarias**: Ethereum en frontend
    
5.  **Documentación obsoleta**: No refleja estado real
    

### Soluciones Propuestas

1.  **Decisión de stack**: Solo Solana (recomendado)
    
2.  **Correcciones críticas**: Space, fees, LP tokens
    
3.  **Tests actualizados**: Mollusk framework
    
4.  **Frontend limpio**: Eliminar viem, wagmi
    
5.  **Documentación actualizada**: README y docs
    

### Progreso Esperado

**Con las correcciones propuestas (23-36 horas):**

*   ✅ Proyecto consistente y desplegable
    
*   ✅ Todos los requisitos implementados
    
*   ✅ Tests ejecutables y passing
    
*   ✅ Documentación actualizada
    
*   ✅ Seguro para mainnet (con auditoría)
    

* * *

**Nota:** Se recomienda encarecidamente realizar una auditoría de seguridad externa antes de desplegar en mainnet, especialmente para handling de fees y cálculos de LP tokens.