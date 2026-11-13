---
name: Protocol Fees Implementation
description: Fee separation (0.1% protocol + 0.2% LP) and fee withdrawal mechanism
type: project
category: code_standard
keywords:
  - "protocol fees 0.1%"
  - "LP fees 0.2%"
  - "fee separation"
  - "withdraw_protocol_fees"
  - "FeeBreakdown struct"
  - "pool.protocol_fee_a"
usage_scenarios:
  - "Implementar fees de protocolo en smart contract"
  - "Retirar fees acumulados de protocolo"
  - "Calcular distribución de fees en swaps"
---

## Regla/Facto

El sistema DEX Solana implementa fee separation con dos componentes:
- **Protocol Fee (0.1%)**: Se retiene y acumula en `pool.protocol_fee_a/b` para retirarse posteriormente con `withdraw_protocol_fees()`
- **LP Fee (0.2%)**: Permanece en las reservas del pool como incentivo para liquidity providers

## Why:

Esta separación es crítica para:
1. **Modelo de negocio**: El protocolo gana ingresos recurrentes del 0.1% de cada swap
2. **Incentivos LP**: Los LPs reciben 0.2% para compensar impermanent loss y proveer liquidez
3. **Transparencia**: Los fees de protocolo están claramente trackeados y separados
4. **Seguridad**: Los fees acumulados pueden retirarse solo por el owner autorizado

## How to apply:

**En Smart Contract (fees.rs):**
```rust
pub const PROTOCOL_FEE_BPS: u64 = 10; // 0.1% = 10 bps
pub const LP_FEE_BPS: u64 = 20;      // 0.2% = 20 bps

pub struct FeeBreakdown {
    pub amount_in: u64,
    pub protocol_fee_a: u64,
    pub protocol_fee_b: u64,
    pub lp_fee_a: u64,
    pub lp_fee_b: u64,
    /// amount_out: amount after all fees deducted
    pub amount_out: u64,
}

// En swap:
let fee_breakdown = calculate_fees(amount_in, token_a_is_b);
// protocol_fee_A/B se añaden a pool.protocol_fee_a/b
// lp_fee_A/B permanecen en reserves
```

**En Frontend (dex-service.ts):**
```typescript
static async withdrawProtocolFees(
  wallet: WalletAdapter,
  connection: Connection
): Promise<string> {
  // Llama a withdraw_protocol_fees() del smart contract
  // Solo el owner puede retirar fees
}
```

## Security Notes:
- Authority verification: solo el owner puede llamar a `withdraw_protocol_fees()`
-所有 arithmetic uses checked operations (checked_mul, checked_div)
- Protocol fees están trackeados por separado en el Pool struct

## Related Files:
- `solana-dex/programs/solana-dex/src/fees.rs` - Lógica de fees
- `solana-dex/programs/solana-dex/src/lib.rs` - Pool struct, swap, withdraw_protocol_fees
- `web/lib/services/dex-service.ts` - withdrawProtocolFees() frontend
