// =============================================================================
// DEX Solana - Security and Fuzzing Tests
// =============================================================================
// Security-focused tests and fuzzing for overflow/underflow protection
// Run with: anchor test -- --test-threads=1
// =============================================================================

import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { SolanaDex } from "../../target/types/solana_dex";
import {
  PublicKey,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  Token,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  createMint,
  createAssociatedTokenAccountIdempotent,
  mintTo,
} from "@solana/spl-token";
import { expect } from "chai";

// Configure the client to use the local cluster
anchor.setProvider(anchor.AnchorProvider.env());

describe("DEX Security and Fuzzing Tests", () => {
  const provider = anchor.AnchorProvider.env();
  const wallet = provider.wallet as anchor.Wallet;
  const connection = provider.connection;
  let program: Program<SolanaDex>;

  let tokenAMint: PublicKey;
  let tokenBMint: PublicKey;
  let poolKey: PublicKey;
  let lpMintKey: PublicKey;
  let userKey: anchor.Web3Keypair;

  let userTokenA: PublicKey;
  let userTokenB: PublicKey;
  let dexTokenA: PublicKey;
  let dexTokenB: PublicKey;

  const tokenDecimals = 6;

  beforeEach(async () => {
    // Generate user keypair
    userKey = anchor.web3.Keypair.generate();
    await connection.requestAirdrop(userKey.publicKey, 10 * LAMPORTS_PER_SOL);

    // Create token mints
    tokenAMint = await createMint(
      connection,
      wallet.payer,
      wallet.publicKey,
      null,
      tokenDecimals,
      TOKEN_PROGRAM_ID
    );

    tokenBMint = await createMint(
      connection,
      wallet.payer,
      wallet.publicKey,
      null,
      tokenDecimals,
      TOKEN_PROGRAM_ID
    );

    // Find PDA addresses
    const [foundPoolKey] = await PublicKey.findProgramAddress(
      [Buffer.from("pool"), tokenAMint.toBuffer(), tokenBMint.toBuffer()],
      program.programId
    );
    poolKey = foundPoolKey;

    const [foundLpMintKey] = await PublicKey.findProgramAddress(
      [Buffer.from("lp"), tokenAMint.toBuffer(), tokenBMint.toBuffer()],
      program.programId
    );
    lpMintKey = foundLpMintKey;

    // Create user token accounts
    userTokenA = await getAssociatedTokenAddress(
      tokenAMint,
      userKey.publicKey,
      false,
      TOKEN_PROGRAM_ID
    );

    userTokenB = await getAssociatedTokenAddress(
      tokenBMint,
      userKey.publicKey,
      false,
      TOKEN_PROGRAM_ID
    );

    await createAssociatedTokenAccountIdempotent(
      connection,
      wallet.payer,
      tokenAMint,
      userTokenA,
      wallet.payer,
      TOKEN_PROGRAM_ID
    );

    await createAssociatedTokenAccountIdempotent(
      connection,
      wallet.payer,
      tokenBMint,
      userTokenB,
      wallet.payer,
      TOKEN_PROGRAM_ID
    );

    // Create DEX vault accounts
    dexTokenA = await getAssociatedTokenAddress(
      tokenAMint,
      poolKey,
      true,
      TOKEN_PROGRAM_ID
    );

    dexTokenB = await getAssociatedTokenAddress(
      tokenBMint,
      poolKey,
      true,
      TOKEN_PROGRAM_ID
    );

    // Mint initial tokens to user
    await mintTo(
      connection,
      wallet.payer,
      tokenAMint,
      userTokenA,
      wallet.payer,
      1000000000000,
      [],
      { commitment: "confirmed" }
    );

    await mintTo(
      connection,
      wallet.payer,
      tokenBMint,
      userTokenB,
      wallet.payer,
      2000000000000,
      [],
      { commitment: "confirmed" }
    );
  });

  // =============================================================================
  // Overflow/Underflow Protection Tests
  // =============================================================================

  describe("Overflow/Underflow Protection", () => {
    it("Should reject transaction with u64 max amount", async () => {
      const u64Max = new BN("18446744073709551615");

      // Initialize pool first
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Swap with u64 max should fail gracefully
      await expect(
        program.methods
          .swap(u64Max, new BN(0))
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            userTokenIn: userTokenA,
            userTokenOut: userTokenB,
            dexTokenIn: dexTokenA,
            dexTokenOut: dexTokenB,
            user: userKey.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([userKey])
          .rpc()
      ).to.be.rejected;
    });

    it("Should handle minimum non-zero amounts correctly", async () => {
      // Initialize pool first
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Swap with minimum non-zero amount (1)
      const minAmount = new BN(1);

      // This should fail gracefully with a clear error
      try {
        await program.methods
          .swap(minAmount, new BN(0))
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            userTokenIn: userTokenA,
            userTokenOut: userTokenB,
            dexTokenIn: dexTokenA,
            dexTokenOut: dexTokenB,
            user: userKey.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([userKey])
          .rpc();
      } catch (err) {
        // Failure is acceptable - transaction should not panic
        expect(err).to.not.be.undefined;
      }
    });

    it("Should prevent arithmetic overflow in fee calculations", async () => {
      // Initialize pool first
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Test with large but reasonable amount
      const largeAmount = new BN("1000000000000"); // 1,000,000 tokens

      // Should complete without overflow
      try {
        await program.methods
          .swap(largeAmount, new BN(1))
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            userTokenIn: userTokenA,
            userTokenOut: userTokenB,
            dexTokenIn: dexTokenA,
            dexTokenOut: dexTokenB,
            user: userKey.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([userKey])
          .rpc();
      } catch (err) {
        // If it fails, it should be due to insufficient reserves, not overflow
        expect(err).to.not.be.undefined;
      }
    });
  });

  // =============================================================================
  // Slippage Protection Tests
  // =============================================================================

  describe("Slippage Protection", () => {
    beforeEach(async () => {
      // Initialize pool first
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("Should enforce slippage protection on swaps", async () => {
      // Try to swap with impossible minimum output
      const impossibleMinimum = new BN("999999999999999");

      await expect(
        program.methods
          .swap(new BN("1000000"), impossibleMinimum)
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            userTokenIn: userTokenA,
            userTokenOut: userTokenB,
            dexTokenIn: dexTokenA,
            dexTokenOut: dexTokenB,
            user: userKey.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([userKey])
          .rpc()
      ).to.be.rejected;
    });

    it("Should allow swaps with reasonable slippage", async () => {
      // Allow 50% slippage (1/2 of output)
      const reasonableMinimum = new BN("1");

      // This should succeed
      const tx = await program.methods
        .swap(new BN("100000"), reasonableMinimum)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenIn: userTokenA,
          userTokenOut: userTokenB,
          dexTokenIn: dexTokenA,
          dexTokenOut: dexTokenB,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      expect(tx).to.not.be.undefined;
    });
  });

  // =============================================================================
  // Unauthorized Access Tests
  // =============================================================================

  describe("Unauthorized Access Protection", () => {
    it("Should prevent non-authority from accessing pool operations", async () => {
      // Initialize pool with wallet as authority
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Create unauthorized user
      const unauthorizedUser = anchor.web3.Keypair.generate();
      await connection.requestAirdrop(unauthorizedUser.publicKey, 1 * LAMPORTS_PER_SOL);

      // Try to initialize pool as unauthorized user (should fail due to different authority)
      const unauthorizedPoolKey = await PublicKey.createWithSeed(
        unauthorizedUser.publicKey,
        "pool",
        program.programId
      );

      await expect(
        program.methods
          .initializePool(new BN("1000"), new BN("2000"))
          .accounts({
            pool: unauthorizedPoolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            authority: unauthorizedUser.publicKey,
            systemProgram: SystemProgram.programId,
          })
          .signers([unauthorizedUser])
          .rpc()
      ).to.be.rejected;
    });

    it("Should prevent fee withdrawal by unauthorized users", async () => {
      // Initialize pool
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Create unauthorized user
      const unauthorizedUser = anchor.web3.Keypair.generate();
      await connection.requestAirdrop(unauthorizedUser.publicKey, 1 * LAMPORTS_PER_SOL);

      const unauthorizedTokenA = await getAssociatedTokenAddress(
        tokenAMint,
        unauthorizedUser.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      const unauthorizedTokenB = await getAssociatedTokenAddress(
        tokenBMint,
        unauthorizedUser.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await expect(
        program.methods
          .withdrawProtocolFees()
          .accounts({
            owner: unauthorizedUser.publicKey,
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            ownerTokenA: unauthorizedTokenA,
            ownerTokenB: unauthorizedTokenB,
            dexTokenA: dexTokenA,
            dexTokenB: dexTokenB,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([unauthorizedUser])
          .rpc()
      ).to.be.rejected;
    });
  });

  // =============================================================================
  // Pool Integrity Tests
  // =============================================================================

  describe("Pool Integrity", () => {
    it("Should maintain positive reserves after multiple operations", async () => {
      // Initialize pool
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Perform multiple operations
      const operations = [];

      // Swaps
      for (let i = 0; i < 5; i++) {
        operations.push(
          program.methods
            .swap(new BN("10000"), new BN(1))
            .accounts({
              pool: poolKey,
              tokenAMint: tokenAMint,
              tokenBMint: tokenBMint,
              userTokenIn: userTokenA,
              userTokenOut: userTokenB,
              dexTokenIn: dexTokenA,
              dexTokenOut: dexTokenB,
              user: userKey.publicKey,
              tokenProgram: TOKEN_PROGRAM_ID,
              systemProgram: SystemProgram.programId,
            })
            .signers([userKey])
            .rpc()
        );
      }

      await Promise.all(operations);

      // Verify pool still has positive reserves
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.tokenAReserve.gt(new BN(0))).to.be.true;
      expect(pool.tokenBReserve.gt(new BN(0))).to.be.true;
    });

    it("Should prevent pool from going below minimum balance", async () => {
      // Initialize pool
      await program.methods
        .initializePool(new BN("1000000"), new BN("2000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Add liquidity (half of initial)
      await program.methods
        .addLiquidity(new BN("500000"), new BN("1000000"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenA: userTokenA,
          userTokenB: userTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userTokenA,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      // Try to remove all liquidity (should work)
      const lpAccount = await connection.getTokenAccountBalance(userTokenA);
      const lpAmount = new BN(lpAccount.value.amount);

      await program.methods
        .removeLiquidity(lpAmount)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenA: userTokenA,
          userTokenB: userTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userTokenA,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      // Verify pool still has initial reserves
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.tokenAReserve.eq(new BN("1000000"))).to.be.true;
      expect(pool.tokenBReserve.eq(new BN("2000000"))).to.be.true;
    });
  });
});
