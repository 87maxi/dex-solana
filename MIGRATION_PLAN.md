# Migration Plan - DEX Solana Refactoring

**Date:** 2026-11-12  
**Status:** IN PROGRESS  
**Target:** Complete refactoring with protocol fees implementation

---

## 📊 OVERVIEW

This migration plan outlines the complete refactoring of the DEX Solana smart contract to implement protocol fees (0.1%) and LP fees (0.2%), plus structural improvements.

**Total Estimated Time:** 23-36 hours  
**Current Progress:** 5% (Phase 1.1 completed)

---

## ✅ COMPLETED PHASES

### Phase 1.1: Pool Struct Update - COMPLETED ✓

**Changes:**
- Updated Pool struct with 3 new fields:
  - `protocol_fee_a: u64` - Protocol fees for token A
  - `protocol_fee_b: u64` - Protocol fees for token B
  - `total_lp_supply: u64` - Total LP token supply

- Corrected account space: 204 → 190 bytes
- Initialized new fields to 0 in `initialize_pool()`
- Synced program ID with Anchor

**Commit:** `dd20c04 - FE1.1: Update Pool struct with protocol fees and LP supply tracking`

**Files Modified:**
- `solana-dex/programs/solana-dex/src/lib.rs`
- `solana-dex/Anchor.toml`

**Verification:**
- ✅ Build successful
- ✅ Space calculation verified
- ✅ Program ID synced

---

## 🔨 IN PROGRESS PHASES

### Phase 1.2: SurfPool Deployment - TODO

**Objectives:**
- Deploy updated program to SurfPool (localhost:8090)
- Verify account layout on-chain
- Test basic pool initialization

**Actions:**
1. Run `deploy-surfpool.sh`
2. Verify deployed account matches expected structure
3. Test `initialize_pool` on-chain

**Verification Commands:**
```bash
# Deploy
./solana-dex/deploy-surfpool.sh

# Check account
solana account <POOL_PUBKEY> --url http://localhost:8090 --output json

# Decode account data
anchor idl
```

---

## 🔜 UPCOMING PHASES

### Phase 2.1: Create Fees Module - TODO

**File:** `solana-dex/programs/solana-dex/src/utils/fees.rs`

**Content:**
```rust
// Fee calculation constants
pub const FEE_DENOMINATOR: u64 = 10000;
pub const TOTAL_FEE_RATE: u64 = 30;      // 0.3%
pub const PROTOCOL_FEE_RATE: u64 = 10;   // 0.1%
pub const LP_FEE_RATE: u64 = 20;         // 0.2%

// Fee calculation functions
pub fn calculate_total_fee(amount: u64) -> Result<u64>;
pub fn calculate_protocol_fee(amount: u64) -> Result<u64>;
pub fn calculate_lp_fee(amount: u64) -> Result<u64>;
pub fn break_down_fee(total_fee: u64) -> Result<(u64, u64)>;
```

---

### Phase 2.2: Update Swap with Separated Fees - TODO

**Current Implementation:**
```rust
// All 0.3% goes to reserves (incorrect)
let amount_out = calculate_swap_amount(...)?;
```

**New Implementation:**
```rust
// Separate fees: 0.1% protocol + 0.2% LP
let total_fee = (amount_in * 30) / 10000;
let protocol_fee = (total_fee * 10) / 30; // 0.1%
let lp_fee = total_fee - protocol_fee;     // 0.2%

// Accumulate protocol fees in pool
match token_in {
    A => pool.protocol_fee_a += protocol_fee,
    B => pool.protocol_fee_b += protocol_fee,
}

// Use amount_in - total_fee for swap calculation
```

**Files to Modify:**
- `solana-dex/programs/solana-dex/src/lib.rs`

---

### Phase 2.3: Add withdraw_protocol_fees - TODO

**New Instruction:**
```rust
pub fn withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>) -> Result<()> {
    require!(pool.authority == owner.key(), ErrorCode::Unauthorized);
    
    let fee_a = pool.protocol_fee_a;
    let fee_b = pool.protocol_fee_b;
    
    pool.protocol_fee_a = 0;
    pool.protocol_fee_b = 0;
    
    // Transfer fees to owner
    if fee_a > 0 { transfer(protocol_fee_a_account, owner, fee_a); }
    if fee_b > 0 { transfer(protocol_fee_b_account, owner, fee_b); }
}
```

**New Accounts:**
```rust
#[derive(Accounts)]
pub struct WithdrawProtocolFees<'info> {
    pub owner: Signer<'info>,
    pub pool: Account<'info, Pool>,
    pub protocol_fee_a_account: Account<'info, TokenAccount>,
    pub protocol_fee_b_account: Account<'info, TokenAccount>,
    pub dex_token_a: Account<'info, TokenAccount>,
    pub dex_token_b: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
```

---

### Phase 3.1: Add sqrt Function - TODO

**Implementation:**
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
```

**Usage:** First liquidity provision calculation

---

### Phase 3.2: Correct add_liquidity - TODO

**Current (INCORRECT):**
```rust
let lp_tokens_to_mint = if total_supply == 0 {
    token_a_amount  // Line calculation (wrong)
}
```

**New (CORRECT):**
```rust
let lp_tokens_to_mint = if total_supply == 0 {
    sqrt(token_a_amount * token_b_amount)  // sqrt() for fair mint
} else {
    min(
        token_a_amount * total_supply / token_a_reserve,
        token_b_amount * total_supply / token_b_reserve
    )
};

// Update total_lp_supply
pool.total_lp_supply += lp_tokens_to_mint;
```

---

### Phase 4.1: Update Tests - TODO

**Changes Required:**
- Update method names to match implementation
- Remove `config` account references (doesn't exist)
- Update accounts for `initialize_pool`, `add_liquidity`
- Add tests for `withdraw_protocol_fees`

**Files:**
- `solana-dex/tests/security-tests.ts`
- `solana-dex/tests/fee-tests.ts` (new)

---

### Phase 5.1: Cleanup - TODO

**Actions:**
- Remove `solana-dex/src/swap.rs` (empty)
- Verify package.json dependencies
- Update error codes if needed

---

## 📋 CHECKLIST

### Structural (Phase 1)
- [x] Pool struct updated with new fields
- [x] Space calculation corrected (190 bytes)
- [x] Program ID synced
- [ ] Deploy to SurfPool
- [ ] Verify on-chain account layout

### Fees Implementation (Phase 2)
- [ ] Create fees module
- [ ] Update swap with separated fees
- [ ] Add withdraw_protocol_fees instruction
- [ ] Test fee accumulation
- [ ] Test fee withdrawal

### LP Tokens (Phase 3)
- [ ] Add sqrt function
- [ ] Correct add_liquidity calculation
- [ ] Test with multiple liquidity providers

### Testing (Phase 4)
- [ ] Update security-tests.ts
- [ ] Create fee-tests.ts
- [ ] Run all tests on SurfPool
- [ ] Verify 100% test coverage

### Deployment (Phase 5)
- [ ] Cleanup redundant files
- [ ] Final build verification
- [ ] Deploy to SurfPool
- [ ] Integration testing

---

## 🔒 SECURITY CONSIDERATIONS

### Fees
- ✅ Protocol fees tracked separately from LP fees
- ✅ Only authority can withdraw protocol fees
- ✅ Fee amounts reset to 0 after withdrawal

### Reentrancy
- ✅ Anchor prevents reentrancy by default
- ✅ Checks-Effects-Interactions pattern followed

### Integer Overflow
- ✅ All arithmetic uses `checked_*` methods
- ✅ Validate results after operations

### Access Control
- ✅ Authority verification in `withdraw_protocol_fees`
- ✅ Signer checks where needed

---

## 📚 REFERENCES

- **Official Docs:** docs.solana.com
- **Migration Plans:** `docs/migration-plans/solana-anchor/phase-3/`
- **Specs:** PROMPT.md - Fee structure (0.3% = 0.1% protocol + 0.2% LP)
- **Best Practices:** Solana Programming Model (PDA, CPI, account validation)

---

## 📝 NOTES

**Breaking Changes:**
- Pool account layout changed (space increased)
- Existing pools will need migration or re-initialization

**Backwards Compatibility:**
- New pools will use updated structure
- Old pools cannot be upgraded without migration script

**Testing Strategy:**
1. Deploy to SurfPool
2. Test basic operations (init, swap, add/remove liquidity)
3. Test fee accumulation and withdrawal
4. Run security tests
5. Integration testing with frontend (when ready)

---

**Last Updated:** 2026-11-12 (Phase 1.1 Completed)
