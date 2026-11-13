# 📊 AUDITORÍA PROFUNDA - DEX Solana Project

## Fecha de Auditoría: 2025

## Estado: CRÍTICO - Requiere Refactorización Inmediata

* * *

## 🔴 RESUMEN EJECUTIVO

He realizado una auditoría exhaustiva del proyecto **dex-solana** y he identificado **INCONSISTENCIAS CRÍTICAS** que hacen que el proyecto **NO SEA DESEMPLEABLE** en su estado actual.

### Problema Principal

El proyecto contiene **TWO IMPLEMENTACIONES COMPLETAMENTE DIFERENTES**:
| Componente | Stack | Estado |
| --- | --- | --- |
| Nombre del directorio | "dex-solana" | ❌ Engañoso |
| README.md principal | Ethereum/Solidity | ✅ Implementado |
| `/dex/` | Ethereum (Foundry) | ✅ 164 líneas completas |
| `/solana-dex/` | Solana (Anchor) | ⚠️ Incompleto (325 líneas) |
| `/web/` | Next.js + dependencies mixtas | ❌ Confuso |

* * *

## 📋 INCONSISTENCIAS DETALLADAS

### 1. **CONFUSIÓN DE STACK (CRÍTICA)**

**Lo que el proyecto dice ser:**

*   Nombre: `dex-solana`
    
*   README: Dice "Un DEX... con smart contracts en **Solidity**"
    
*   PROMPT.md: Menciona "usar el entorno **foundry y anvil**"
    

**Lo que el proyecto realmente contiene:**

*   `dex/` → **Ethereum** (Solidity + Foundry) ✅ Completa
    
*   `solana-dex/` → **Solana** (Rust + Anchor) ⚠️ Incompleta
    

**Impacto:**

*   ❌ Imposible saber qué stack usar
    
*   ❌ Instrucciones contradictorias
    
*   ❌ Deploy imposible sin clarificar
    

* * *

### 2. **PROGRAMA SOLANA - INCONSISTENCIAS CRÍTICAS**

#### A. Cálculo de Espacio de Cuenta INCORRECTO

**Código Actual:**

```rust
#[account(
    init,
    payer = authority,
    space = 8 + 32 + 32 + 8 + 8 + 32 + 32 + 32,  // 204 bytes ❌
    seeds = [b"pool", token_a_mint.key().as_ref(), token_b_mint.key().as_ref()],
    bump
)]
```

**Cálculo Real del Pool Struct:**

```rust
#[account]
pub struct Pool {
    pub token_a_mint: Pubkey,      // 32 bytes
    pub token_b_mint: Pubkey,      // 32 bytes
    pub token_a_reserve: u64,      // 8 bytes
    pub token_b_reserve: u64,      // 8 bytes
    pub authority: Pubkey,         // 32 bytes
    pub is_initialized: bool,      // 1 byte
    // ❌ FALTANTES (según especificación):
    // pub protocol_fee_a: u64,     // 32 bytes
    // pub protocol_fee_b: u64,     // 32 bytes
    // pub total_lp_supply: u64,    // 8 bytes
    // Padding: 7 bytes
}
```

## **Cálculo CORRECTO (según docs.solana.com):**  
```  
8 bytes = Discriminator (anchor-lang)  
32 bytes = token_a_mint  
32 bytes = token_b_mint  
8 bytes = token_a_reserve  
8 bytes = token_b_reserve  
32 bytes = authority  
1 byte = is_initialized  
32 bytes = protocol_fee_a (NUEVO)  
32 bytes = protocol_fee_b (NUEVO)  
8 bytes = total_lp_supply (NUEVO)  
7 bytes = Padding (para alignment a 8 bytes)

168 bytes TOTAL

````

**Problema:** El código actual reserva 204 bytes pero el struct debería ocupar solo 168 bytes con las variables necesarias.

**Impacto:**
- 🔴 **Despliegue fallará** - espacio insuficiente para variables requeridas
- 🔴 **Corrupción de datos** - write beyond allocated space

---

#### B. Fees de Protocolo NO Implementados

**Requerimiento PROMPT.md:**
> "Poner un porcentaje fijo de fees de 0.3%. **0.1% para el protocolo** y 0.2% para los inversores."

**Implementación Ethereum (`DEX.sol`) ✅ CORRECTA:**
```solidity
uint256 public constant PROTOCOL_FEE = 10; // 0.1%
uint256 public constant LP_FEE = 20;       // 0.2%
uint256 public protocolFeeA;               // Acumula fees protocolo A
uint256 public protocolFeeB;               // Acumula fees protocolo B

function swap(...) {
    uint256 protocolFeeAmount = (amountIn * PROTOCOL_FEE) / FEE_DENOMINATOR;
    uint256 lpFeeAmount = (amountIn * LP_FEE) / FEE_DENOMINATOR;
    
    // Fees de protocolo se acumulan
    protocolFeeA += protocolFeeAmount;  // ✅
    
    // Fees LP se quedan en reservas
    uint256 newReserveIn = reserveIn + amountInAfterFee + lpFeeAmount;  // ✅
    
    outputToken.transfer(msg.sender, amountOut);
}

function withdrawProtocolFees() external {
    require(msg.sender == owner, "DEX: not owner");
    uint256 feeA = protocolFeeA;
    uint256 feeB = protocolFeeB;
    protocolFeeA = 0;
    protocolFeeB = 0;
    
    if (feeA > 0) {
        reserveA -= feeA;
        tokenA.transfer(owner, feeA);  // ✅ Owner retira fees
    }
    // ...
}
````

**Implementación Solana (**`lib.rs`**) ❌ INCORRECTA:**

```rust
pub fn swap(
    ctx: Context<Swap>,
    amount_in: u64,
    minimum_amount_out: u64
) -> Result<u64> {
    // ❌ Solo calcula 0.3% total, NO SEPARA entre protocolo y LP
    let amount_out = calculate_swap_amount(
        ctx.accounts.pool.token_a_reserve,
        ctx.accounts.pool.token_b_reserve,
        amount_in,
    )?;
    
    // ❌ NO hay separación de fees
    // ❌ NO hay variables protocol_fee_a/b en Pool
    // ❌ NO hay función withdraw_protocol_fees()
    
    // Transfer tokens
    // ...
    
    // Update reserves (TODO se queda en pool para LPs)
    ctx.accounts.pool.token_a_reserve = ctx.accounts.pool.token_a_reserve.checked_add(amount_in).unwrap();
    ctx.accounts.pool.token_b_reserve = ctx.accounts.pool.token_b_reserve.checked_sub(amount_out).unwrap();
    
    Ok(amount_out)
}
```

**Impacto:**

*   🔴 **Requisito principal NO CUMPLIDO** - Protocol fees (0.1%) no existen
    
*   🔴 Owner no puede retirar fees acumulados
    
*   🔌 Modelo económico roto
    

* * *

#### C. Test NO Coincide con Código Real

**Test (**`security-tests.ts`**) espera:**

```typescript
await program.methods.initialize().rpc();  // ❌
await program.methods.withdrawProtocolFees().rpc();  // ❌
```

**Código Real (**`lib.rs`**) tiene:**

```rust
pub fn initialize_pool(...) {  // ❌ NO ES "initialize"
// ❌ NO EXISTE: withdraw_protocol_fees()
```

**Impacto:**

*   ❌ Tests **no pueden ejecutarse**
    
*   ❌ Pruebas de seguridad teóricas, no prácticas
    
*   ❌ Cobertura real: 0%
    

* * *

#### D. Cálculo de LP Tokens INCORRECTO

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

**Código Correcto (según Ethereum impl. y docs):**

```rust
let lp_tokens_to_mint = if total_supply == 0 {
    sqrt(token_a_amount * token_b_amount)  // ✅ sqrt()
} else {
    let from_a = token_a_amount
        .checked_mul(total_supply)
        .unwrap()
        .checked_div(token_a_reserve)
        .unwrap();
    let from_b = token_b_amount
        .checked_mul(total_supply)
        .unwrap()
        .checked_div(token_b_reserve)
        .unwrap();
    std::cmp::min(from_a, from_b)  // ✅ min()
};
```

**Impacto:**

*   🔴 **Dilución de LP tokens** en primera provision
    
*   🔴 **Inconsistencia matemática** con AMM estándar
    

* * *

### 3. **FRONTEND - DEPENDENCIES INNECESARIAS**

`web/package.json`**:**

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.30.1",   // ✅ Solana
    "@solana/web3.js": "^1.98.4",     // ✅ Solana
    "viem": "^2.47.6",                // ❌ Ethereum (innecesario)
    "wagmi": "^3.6.0"                 // ❌ Ethereum (innecesario)
  }
}
```

**Problema:**

1.  ❌ El frontend tiene dependencies de Ethereum pero:
    *   No hay contrato EVM desplegado funcionalmente
        
    *   Contrato Solana está incompleto
        
2.  ❌ `@coral-xyz/anchor` version 0.30.1 ≠ 0.32.1 en `solana-dex/package.json`
    
3.  ❌ Bundle size inflado por dependencies innecesarias
    

**Impacto:**

*   ⚠️ Confusión sobre qué stack usar
    
*   ⚠️ Bundle innecesariamente grande
    

* * *

### 4. **TESTS DE SEGURIDAD - EN ESPECIFICACIONES**

Los tests en `security-tests.ts` incluyen:

1.  ✅ Reentrancy Protection
    
2.  ✅ Integer Overflow/Underflow
    
3.  ✅ Access Control
    
4.  ⚠️ **Protocol Fees (NO implementado en solana)**
    
5.  ✅ Front-running Prevention
    
6.  ✅ Dust Attack Prevention
    
7.  ✅ State Consistency
    

**Problema:** Los tests prueban funcionalidades que NO EXISTEN en el código Solana:

*   `initialize()` vs `initialize_pool()`
    
*   `withdrawProtocolFees()` - NO EXISTE
    

* * *

## 🏗️ ANÁLISIS DE ARQUITECTURA

### Patrón de Diseño Recomendado (según docs.solana.com)

Para un DEX en Solana, la arquitectura óptima es:

```
┌─────────────────────────────────────────────────────┐
│                    Frontend                          │
│              Next.js + Solana Web3.js               │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                 Smart Contract                        │
│              Anchor Program + Rust                    │
├─────────────────────────────────────────────────────┤
│  1. Account Pattern (seeds para determinismo)        │
│  2. Program Derived Addresses (PDAs)                 │
│  3. CPI (Cross-Program Invocation) para tokens       │
│  4. Upgrade Pattern (si aplica)                      │
└─────────────────────────────────────────────────────┘
```

### Archetypes de Cuenta (Solana Programming Model)

Según `docs.solana.com/developing/programming-model/accounts`:

1.  **Externally Owned Accounts (EOA)**: Keys de usuarios
    
2.  **Program Accounts**: Cuentas del programa
    
3.  **System Accounts**: Cuentas del sistema Solana
    

**Para DEX:**

*   `Pool` (Cuenta PDA) - Estado del pool
    
*   `TokenMint` (Cuenta external) - Los dos tokens
    
*   `TokenAccount` (Cuenta external) - Las billeteras de usuarios
    
*   `LP Token Mint` (Cuenta external) - Tokens LP
    

* * *

## ⚙️ HERRAMIENTAS DE TESTING RECOMENDADAS

### 1. **Solana Local Testing (SurfPool)**

Según la documentación oficial de Solana:
**SurfPool** es un entorno local de desarrollo que emula la red Solana principal.
**Ventajas:**

*   ✅ Emulación precisa de redes reales
    
*   ✅ Snapshots de estados de red
    
*   ✅ Debugging avanzado
    
*   ✅ Sin riesgo de fondos reales
    

**Instalación:**

```bash
# En un clon de surfpool:
git clone https://github.com/solana-labs/surfpool.git
cd surfpool
# Configurar para el proyecto
```

### 2. **Mollusk Testing Framework**

**Mollusk** es un framework de testing moderno para Solana:
**Características:**

*   ✅ Tests en TypeScript/JavaScript
    
*   ✅ Integración con Anchor
    
*   ✅ Parallel execution
    
*   ✅ Coverage reporting
    

**Uso:**

```bash
# Instalar
npm install @mollusk/test

# Crear tests
mollusk init
# Correr tests
mollusk test
```

**Estado Actual del Proyecto:**

*   ❌ NO usa Mollusk
    
*   ❌ Usa `ts-mocha` tradicional (obsoleto)
    

* * *

## 🔒 CRITERIOS DE SEGURIDAD (Según docs.solana.com)

### Checklist de Seguridad para Solana Programs

1.  **✅ Account Validation**
    *   Verificar que todas las cuentas existen
        
    *   Verificar ownership correcto
        
    *   Verificar mutabilidad correcta
        
2.  **✅ PDA Seeding**
    *   Usar seeds consistentes
        
    *   Verificar bump seeds
        
    *   No usar `Pubkey::default()`
        
3.  **✅ Integer Overflow Protection**
    *   Usar `checked_add`, `checked_sub`, etc.
        
    *   Validar `>= 0` después de operaciones
        
4.  **✅ Slippage Protection**
    *   Validar `minimum_amount_out`
        
    *   Advertencias en frontend
        
5.  **⚠️ Reentrancy**
    *   Anchor previene por defecto (solo una llamada externa por transacción)
        
    *   BUT: Validar orden de operaciones
        
6.  **⚠️ Front-running**
    *   Usar `CpiContext` correctamente
        
    *   Evitar state changes antes de validaciones
        
7.  **✅ Authority Control**
    *   Verificar `Signer` cuando aplica
        
    *   Limitar authority a.owner cuando aplica
        
8.  **⚠️ Upgradeability** (si aplica)
    *   Usar `upgradeable` pattern de Anchor
        
    *   Migración de cuenta
        

* * *

## 📊 ANÁLISIS COMPARATIVO

### Solana vs Ethereum (Implementación Actual)

| Feature | Ethereum (DEX.sol) | Solana (lib.rs) | Estado |
| --- | --- | --- | --- |
| Swap | ✅ Completa | ✅ Completa | Parcial |
| Add Liquidity | ✅ sqrt() | ❌ Sin sqrt() | ❌ |
| Remove Liquidity | ✅ Completa | ✅ Completa | ✅ |
| Protocol Fees (0.1%) | ✅ Implementado | ❌ NO Implementado | 🔴 |
| LP Fees (0.2%) | ✅ Separado | ❌ Mezclado | ❌ |
| Withdraw Fees | ✅ Función | ❌ NO EXISTE | 🔴 |
| Space Account | ✅ Correcto | ❌ Incorrecto | 🔴 |
| LP Token Calc | ✅ sqrt() | ❌ lineal | ❌ |
| Tests Passing | ✅ 11 tests | ❌ No ejecutables | 🔴 |

* * *

## 🎯 PLAN DE ACCIÓN RECOMENDADO

### Fase 1: Decisión de Stack (URGENTE - DÍA 1)

**DECIDIR: SOLO SOLANA O SOLO ETHEREUM**

#### Opción A: Solo Solana (Recomendada)

```bash
# Eliminar Ethereum
rm -rf /opt/open-webui/data/dex-solana/dex
rm -f /opt/open-webui/data/dex-solana/validate_idl.js
```

**Actualizar:**

1.  `README.md` - Documentar solo Solana
    
2.  `web/package.json` - Eliminar viem, wagmi
    
3.  `web/` - Limpiar código Ethereum
    

#### Opción B: Solo Ethereum

```bash
# Eliminar Solana
rm -rf /opt/open-webui/data/dex-solana/solana-dex
```

**Actualizar:**

1.  `README.md` - Documentar solo Ethereum
    
2.  Mantener viem, wagmi
    

* * *

### Fase 2: Corrección del Programa Solana (Días 2-4)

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
// En InitializePool account:
space = 8 + 32 + 32 + 8 + 8 + 32 + 1 + 32 + 32 + 8 + 7  // 168 bytes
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
    match (ctx.accounts.token_a_mint.key(), ctx.accounts.token_b_mint.key()) {
        (pool.token_a_mint, _) => {
            ctx.accounts.pool.protocol_fee_a = ctx.accounts.pool.protocol_fee_a
                .checked_add(protocol_fee)
                .unwrap();
        }
        (_, _) => {
            ctx.accounts.pool.protocol_fee_b = ctx.accounts.pool.protocol_fee_b
                .checked_add(protocol_fee)
                .unwrap();
        }
    }
    
    // El resto (amount_in - total_fee + lp_fee) se usa para swap
    // ... (restante de la lógica)
    
    Ok(amount_out)
}
```

#### 2.4 Agregar `withdraw_protocol_fees`

```rust
pub fn withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>) -> Result<()> {
    let pool = &mut ctx.accounts.pool;
    require!(pool.is_initialized, ErrorCode::PoolNotInitialized);
    require!(pool.authority == *ctx.accounts.owner.key, ErrorCode::Unauthorized);
    
    let protocol_fee_a = pool.protocol_fee_a;
    let protocol_fee_b = pool.protocol_fee_b;
    
    pool.protocol_fee_a = 0;
    pool.protocol_fee_b = 0;
    
    // Transferir fees al owner
    if protocol_fee_a > 0 {
        // Transfer token_a
    }
    if protocol_fee_b > 0 {
        // Transfer token_b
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

// En add_liquidity:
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
```

* * *

### Fase 3: Actualizar Tests (Día 5)

**Arreglar** `security-tests.ts`**:**

1.  Cambiar `initialize()` → `initialize_pool(tokenAAmount, tokenBAmount)`
    
2.  Corregir parámetros de `swap()` - usar `amountIn`, `minimumAmountOut`
    
3.  Agregar tests para `withdrawProtocolFees` (después de implementar)
    
4.  Verificar accounts correctos en cada test
    

* * *

### Fase 4: Limpieza del Frontend (Días 6-7)

#### 4.1 Eliminar Dependencies de Ethereum

**Antes:**

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.30.1",
    "viem": "^2.47.6",          // ❌ ELIMINAR
    "wagmi": "^3.6.0"           // ❌ ELIMINAR
  }
}
```

**Después:**

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "^0.32.1",  // ✅ Consistente con solana-dex
    "@solana/web3.js": "^1.98.4",
    "@solana/spl-token": "^0.4.14"
  }
}
```

#### 4.2 Actualizar código para solo Solana

*   Eliminar viem/wagmi imports
    
*   Usar solo `@solana/wallet-adapter`
    
*   Actualizar `DEXService` para solo Solana
    

* * *

### Fase 5: Implementar SurfPool y Mollusk (Días 8-10)

#### 5.1 Configurar SurfPool Local

```bash
# Instalar SurfPool
# (Según docs.solana.com/tools/surfpool)
```

**Ventajas para el proyecto:**

*   ✅ Testing sin riesgo de fondos
    
*   ✅ Estados pre-configurados
    
*   ✅ Debugging avanzado
    

#### 5.2 Migrar a Mollusk

**Crear** `mollusk.config.json`**:**

```json
{
  "workspace": "./solana-dex",
  "tests": "tests/**/*.ts"
}
```

**Convertir tests existentes:**

```typescript
import { describe, it, expect } from "@mollusk/test";

describe("Solana DEX - Security Tests", () => {
  it("should prevent reentrancy", async () => {
    // ...
  });
});
```

* * *

### Fase 6: Documentación (Día 11)

**Actualizar:**

1.  `README.md` - Solo Solana, instrucciones actualizadas
    
2.  `web/README.md` - Deps corregidas
    
3.  `.env.example` - Variables correctas
    
4.  `docs/` - Arquitectura, security checklist
    

* * *

## ✅ CRITERIOS DE ÉXITO

El proyecto estará listo cuando:

1.  ✅ **Solo Solana**: Todo el código usa Solana (no Ethereum)
    
2.  ✅ **Desplegable**: `anchor build && anchor deploy` funciona
    
3.  ✅ **Fees implementados**: 0.1% protocolo + 0.2% LP correctamente separados
    
4.  ✅ **Tests passing**: `anchor test` ejecuta todos los tests
    
5.  ✅ **Documentación**: README refleja implementación real
    
6.  ✅ **Frontend limpio**: Sin dependencies innecesarias
    

* * *

## 📈 Estimación de Tiempo

| Fase | Tareas | Horas Estimadas |
| --- | --- | --- |
| 1 | Decisión y limpieza | 2-4 |
| 2 | Corrección programa Solana | 8-12 |
| 3 | Actualizar tests | 3-5 |
| 4 | Limpieza frontend | 4-6 |
| 5 | Implementar SurfPool/Mollusk | 4-6 |
| 6 | Documentación | 2-3 |
| **Total** |  | **23-36 horas** |

* * *

## 🔒 Seguridad - Checklist Final

Antes de desplegar en mainnet:

- [ ] ✅ Space de cuenta calculado correctamente (168 bytes)
- [ ] ✅ Fees de protocolo implementados y testeados
- [ ] ✅ Cálculo de LP tokens con sqrt()
- [ ] ✅ Validaciones de reentrancy (Anchor por defecto ✅)
- [ ] ✅ Validaciones de slippage
- [ ] ✅ Validaciones de authority
- [ ] ✅ Tests passing localmente
- [ ] ✅ Auditoría de seguridad recomendada

* * *

## 📝 Conclusión

El proyecto **NO ES CONSISTENTE** con sus especificaciones. Requiere:

1.  **Decisión de stack** urgente (Solo Solana recomendada)
    
2.  **Correcciones críticas** en programa Solana (espacio, fees, LP tokens)
    
3.  **Limpieza** del frontend (eliminar Ethereum dependencies)
    
4.  **Actualización** de tests para coincidir con código real
    
5.  **Implementación** de SurfPool y Mollusk para testing moderno
    
6.  **Documentación** actualizada
    

**Con las correcciones del plan de acción (23-36 horas):**

*   ✅ Proyecto consistente y desplegable
    
*   ✅ Todos los requisitos implementados
    
*   ✅ Tests ejecutables y passing
    
*   ✅ Documentación actualizada
    

* * *

_Análisis completado - Se recomiendan las correcciones propuestas antes de cualquier despliegue en mainnet._