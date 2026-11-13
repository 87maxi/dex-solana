---
name: withdrawProtocolFees Service
description: DEXService method to withdraw accumulated protocol fees from smart contract
type: project
category: code_standard
keywords:
  - "withdrawProtocolFees"
  - "protocol fees withdrawal"
  - "DEXService"
  - "owner authority"
  - "fee collection"
  - "smart contract call"
usage_scenarios:
  - "Retirar fees acumulados de protocolo"
  - "Implementar servicio de withdrawal en frontend"
  - "Ejecutar withdraw_protocol_fees del contrato"
---

## Regla/Facto

El servicio DEXService incluye el método `withdrawProtocolFees()` que permite al owner retirar los fees de protocolo acumulados del smart contract.

## Why:

La capacidad de retirar fees es esencial porque:
1. **Revenue Collection**: Protocol necesita recolectar fees acumulados
2. **Authority Control**: Solo el owner autorizado puede retirar
3. **Token Distribution**: Fees se acumulan en tokenA y tokenB separately
4. **Business Model**: 0.1% de cada swap genera revenue recurrente

## How to apply:

**En dex-service.ts - Service Method:**
```typescript
/**
 * Withdraw protocol fees (owner only)
 */
static async withdrawProtocolFees(
  wallet: WalletAdapter,
  connection: Connection
): Promise<string> {
  try {
    const provider = new AnchorProvider(connection, wallet, {
      commitment: "processed",
    });

    const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
    const program = new Program(IDL as SolanaDexIDL, programId, provider);

    const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
    const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

    const poolAddress = await this.getPoolAddress(
      programId, 
      tokenAMintPubkey, 
      tokenBMintPubkey
    );
    
    const ownerTokenA = await this.getTokenAccount(
      connection, 
      wallet.publicKey, 
      tokenAMintPubkey
    );
    const ownerTokenB = await this.getTokenAccount(
      connection, 
      wallet.publicKey, 
      tokenBMintPubkey
    );
    const dexTokenA = await this.getTokenAccount(
      connection, 
      poolAddress, 
      tokenAMintPubkey
    );
    const dexTokenB = await this.getTokenAccount(
      connection, 
      poolAddress, 
      tokenBMintPubkey
    );

    if (!ownerTokenA || !ownerTokenB || !dexTokenA || !dexTokenB) {
      throw new Error("Token accounts not found.");
    }

    const tx = await program.methods
      .withdrawProtocolFees()
      .accounts({
        owner: wallet.publicKey,
        pool: poolAddress,
        tokenAMint: tokenAMintPubkey,
        tokenBMint: tokenBMintPubkey,
        ownerTokenA,
        ownerTokenB,
        dexTokenA,
        dexTokenB,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: PublicKey.default,
      })
      .rpc();

    return tx;
  } catch (error) {
    console.error("Withdraw protocol fees error:", error);
    throw error;
  }
}
```

**En Smart Contract (lib.rs):**
```rust
pub fn withdraw_protocol_fees(
    &self,
    ctx: Context<WithdrawProtocolFees>,
) -> Result<()> {
    // Verify owner authority
    require!(
        ctx.accounts.owner.key() == self.authority.key(),
        DexError::InvalidAuthority
    );
    
    // Withdraw protocol_fee_a
    let protocol_fee_a = self.protocol_fee_a;
    self.protocol_fee_a = 0;
    
    // Withdraw protocol_fee_b
    let protocol_fee_b = self.protocol_fee_b;
    self.protocol_fee_b = 0;
    
    // Transfer to owner
    // ... implementation
    
    emit!(FeeWithdrawal {
        amount_a: protocol_fee_a,
        amount_b: protocol_fee_b,
        owner: *ctx.accounts.owner.key,
    });
    
    Ok(())
}
```

**En Frontend - UI Usage:**
```tsx
// Componente para UI de withdrawal (futuro)
async function handleWithdrawFees(): Promise<void> {
  try {
    const txHash = await DEXService.withdrawProtocolFees(
      wallet.adapter,
      connection
    );
    alert(`Protocol fees withdrawn! Transaction: ${txHash}`);
  } catch (err) {
    console.error("Withdraw error:", err);
    setStatus((err instanceof Error ? err.message : String(err)).slice(0, 120));
  }
}
```

## Security Notes:
- **Authority Check**: Solo el owner del programa puede retirar fees
- **Account Validation**: Todos los token accounts deben existir
- **Zeroing**: protocol_fee_a/b se resetean a 0 después del withdrawal
- **Events**: Se emite FeeWithdrawal event para tracking

## Future UI Components:
- `ProtocolFeesCard.tsx` - Panel para ver y retirar fees
- Fee display with accumulation tracking
- "Withdraw" button for owner only

## Related Files:
- `web/lib/services/dex-service.ts` - withdrawProtocolFees() method
- `solana-dex/programs/solana-dex/src/lib.rs` - withdraw_protocol_fees() smart contract
- `solana-dex/programs/solana-dex/src/fees.rs` - FeeBreakdown calculation
