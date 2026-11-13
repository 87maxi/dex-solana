---
name: Integration Tests
description: 9 integration tests covering swap, fees, slippage, access control, and liquidity management
type: project
category: testing_standard
keywords:
  - "integration tests"
  - "security tests"
  - "swap test"
  - "fee test"
  - "slippage test"
  - "access control"
  - "liquidity test"
usage_scenarios:
  - "Ejecutar tests de integración"
  - "Verificar funcionalidad del DEX"
  - "Testing pre-deploy"
---

## Regla/Facto

El proyecto tiene **9 tests de integración** que cubren todas las funcionalidades críticas del DEX Solana.

## Why:

Los tests de integración son esenciales porque:
1. **End-to-End**: Verifica comportamiento completo de smart contract
2. **Integration**: Prueba interacciones entre componentes
3. **Edge Cases**: Cubre escenarios límite y errores
4. **CI/CD**: Automatización de validación pre-deploy

## How to apply:

**Test Coverage (9 tests):**

### 1. Pool Initialization ✅
```typescript
it("Initializes pool correctly", async () => {
  // Verificar pool struct initialization
  // Protocol fee a/b = 0
  // Owner authority set
});
```

### 2. Swap with Fees ✅
```typescript
it("Executes swap with proper fee separation", async () => {
  // Execute swap
  // Verify protocol_fee accumulated (0.1%)
  // Verify LP fee remained in reserves (0.2%)
  // Verify total amount_out correct
});
```

### 3. Fee Accumulation ✅
```typescript
it("Accumulates protocol fees across multiple swaps", async () => {
  // Multiple swaps
  // Verify pool.protocol_fee_a/b increased
  // Verify LP reserves increased by LP fee only
});
```

### 4. Fee Withdrawal ✅
```typescript
it("Owner can withdraw protocol fees", async () => {
  // Owner calls withdraw_protocol_fees()
  // Verify fees transferred to owner
  // Verify pool.protocol_fee_a/b reset to 0
});
```

### 5. Reentrancy Protection ✅
```typescript
it("Prevents reentrancy attacks", async () => {
  // Attempt reentrant call
  // Verify transaction fails
  // No state corruption
});
```

### 6. Slippage Protection ✅
```typescript
it("Enforces minimum_amount_out slippage protection", async () => {
  // Execute swap with strict minimum
  // Verify swap fails if price moves adversely
  // Verify error code SlippageTooHigh
});
```

### 7. Access Control ✅
```typescript
it("Restricts owner-only functions to authority", async () => {
  // Non-owner tries withdraw_protocol_fees()
  // Verify InvalidAuthority error
  // Owner can execute successfully
});
```

### 8. Add Liquidity ✅
```typescript
it("Adds liquidity with sqrt() calculation", async () => {
  // Add initial liquidity
  // Verify LP tokens = sqrt(tokenA * tokenB)
  // Verify total_lp_supply updated
});
```

### 9. Remove Liquidity ✅
```typescript
it("Removes liquidity proportionally", async () => {
  // Provide liquidity first
  // Remove liquidity with LP tokens
  // Verify proportional tokenA/B return
});
```

## How to Run:

**Execute with Anchor CLI:**
```bash
cd solana-dex
anchor test
# Expected: 9/9 tests pass, 0 failures
```

**Execute Individual Test:**
```bash
anchor test --test security-tests
# Or filter by test name
anchor test -- --skip-deploy --filter "swap"
```

**Run Security Audit Script:**
```bash
cd solana-dex/tests
bash security-audit.sh
# Expected: ✅ Security audit: PASS (11/11 checks)
```

## Test Files:
- `solana-dex/tests/security-tests.ts` - Integration tests
- `solana-dex/tests/security-audit.sh` - Manual audit script
- `solana-dex/programs/solana-dex/src/fees.rs` - Unit tests for fees

## CI/CD Integration:
```yaml
# .github/workflows/test.yml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Run tests
        run: cd solana-dex && anchor test
```

## Related Files:
- `solana-dex/tests/security-tests.ts` - Main integration tests
- `solana-dex/tests/security-audit.sh` - Automated security audit
- `MIGRATION_PLAN.md` - Test migration details
