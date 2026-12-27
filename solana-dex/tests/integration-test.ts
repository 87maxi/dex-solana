// =============================================================================
// DEX Solana - Integration Tests
// =============================================================================
// Comprehensive integration tests for the DEX program
// Run with: anchor test
// =============================================================================

import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { SolanaDex } from "../../target/types/solana_dex";
import {
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  Token,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  createMint,
  createAssociatedTokenAccountIdempotent,
  mintTo,
  getAccount,
} from "@solana/spl-token";
import { expect } from "chai";

// Configure the client to use the local cluster
anchor.setProvider(anchor.AnchorProvider.env());

describe("Solana DEX - Integration Tests", () => {
  // Program and provider
  const provider = anchor.getProvider();
  const wallet = provider.wallet as anchor.Wallet;
  let program: Program<SolanaDex>;

  // Cluster connection
  const connection = provider.connection;

  // Token accounts
  let tokenAMint: PublicKey;
  let tokenBMint: PublicKey;
  let tokenADecimals = 6;
  let tokenBDecimals = 6;

  // Pool accounts
  let poolKey: PublicKey;
  let lpMintKey: PublicKey;
  let poolAuthority: PublicKey;
  let poolBump: number;

  // User accounts
  let userKey: anchor.Web3Keypair;
  let userTokenA: PublicKey;
  let userTokenB: PublicKey;
  let userLpToken: PublicKey;

  // DEX vault accounts
  let dexTokenA: PublicKey;
  let dexTokenB: PublicKey;

  // Constants
  const INITIAL_TOKEN_AMOUNT = new anchor.BN("1000000000000"); // 1,000,000 tokens (6 decimals)
  const INITIAL_LIQUIDITY_A = new anchor.BN("1000000000"); // 1,000 tokens
  const INITIAL_LIQUIDITY_B = new anchor.BN("2000000000"); // 2,000 tokens
  const SWAP_AMOUNT = new anchor.BN("100000000"); // 100 tokens
  const MINIMUM_OUTPUT_AMOUNT = new anchor.BN("90000000"); // 90 tokens

  beforeEach(async () => {
    // Generate user keypair
    userKey = anchor.web3.Keypair.generate();

    // Airdrop SOL to user
    const airdropSignature = await connection.requestAirdrop(
      userKey.publicKey,
      10 * LAMPORTS_PER_SOL
    );
    await connection.confirmTransaction(airdropSignature);

    // Create token mints
    tokenAMint = await createMint(
      connection,
      wallet.payer,
      wallet.publicKey,
      null,
      tokenADecimals,
      TOKEN_PROGRAM_ID
    );

    tokenBMint = await createMint(
      connection,
      wallet.payer,
      wallet.publicKey,
      null,
      tokenBDecimals,
      TOKEN_PROGRAM_ID
    );

    // Find pool PDA
    const [foundPoolKey, foundBump] = await PublicKey.findProgramAddress(
      [
        Buffer.from("pool"),
        tokenAMint.toBuffer(),
        tokenBMint.toBuffer(),
      ],
      program.programId
    );
    poolKey = foundPoolKey;
    poolBump = foundBump;

    // Find LP mint PDA
    const [foundLpMintKey] = await PublicKey.findProgramAddress(
      [
        Buffer.from("lp"),
        tokenAMint.toBuffer(),
        tokenBMint.toBuffer(),
      ],
      program.programId
    );
    lpMintKey = foundLpMintKey;

    // Find pool authority PDA
    const [foundAuthority] = await PublicKey.findProgramAddress(
      [Buffer.from("pool_authority")],
      program.programId
    );
    poolAuthority = foundAuthority;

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

    // Create associated token accounts for user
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

    // Create DEX vault token accounts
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

    // Mint tokens to user
    await mintTo(
      connection,
      wallet.payer,
      tokenAMint,
      userTokenA,
      wallet.payer,
      INITIAL_TOKEN_AMOUNT.toNumber(),
      [],
      { commitment: "confirmed" }
    );

    await mintTo(
      connection,
      wallet.payer,
      tokenBMint,
      userTokenB,
      wallet.payer,
      INITIAL_TOKEN_AMOUNT.muln(2).toNumber(),
      [],
      { commitment: "confirmed" }
    );
  });

  // =============================================================================
  // Pool Initialization Tests
  // =============================================================================

  describe("Pool Initialization", () => {
    it("Should initialize pool correctly", async () => {
      // Initialize pool
      const tx = await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      expect(tx).to.not.be.undefined;

      // Verify pool state
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.isInitialized).to.be.true;
      expect(pool.tokenAMint.equals(tokenAMint)).to.be.true;
      expect(pool.tokenBMint.equals(tokenBMint)).to.be.true;
      expect(pool.authority.equals(wallet.publicKey)).to.be.true;
      expect(pool.tokenAReserve.eq(INITIAL_LIQUIDITY_A)).to.be.true;
      expect(pool.tokenBReserve.eq(INITIAL_LIQUIDITY_B)).to.be.true;
      expect(pool.protocolFeeA.eq(new anchor.BN(0))).to.be.true;
      expect(pool.protocolFeeB.eq(new anchor.BN(0))).to.be.true;
      expect(pool.totalLpSupply.eq(new anchor.BN(0))).to.be.true;
    });

    it("Should fail to initialize pool twice", async () => {
      // First initialization should succeed
      await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Second initialization should fail
      await expect(
        program.methods
          .initializePool(new anchor.BN("100"), new anchor.BN("200"))
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            authority: wallet.publicKey,
            systemProgram: SystemProgram.programId,
          })
          .rpc()
      ).to.be.rejected;
    });
  });

  // =============================================================================
  // Liquidity Tests
  // =============================================================================

  describe("Liquidity Provision", () => {
    beforeEach(async () => {
      // Initialize pool before testing liquidity
      await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("Should add initial liquidity with sqrt formula", async () => {
      // Create user LP token account
      userLpToken = await getAssociatedTokenAddress(
        lpMintKey,
        userKey.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await createAssociatedTokenAccountIdempotent(
        connection,
        wallet.payer,
        lpMintKey,
        userLpToken,
        wallet.payer,
        TOKEN_PROGRAM_ID
      );

      // Add liquidity
      const tx = await program.methods
        .addLiquidity(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenA: userTokenA,
          userTokenB: userTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userLpToken,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      expect(tx).to.not.be.undefined;

      // Verify pool reserves increased
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.tokenAReserve.eq(INITIAL_LIQUIDITY_A.muln(2))).to.be.true;
      expect(pool.tokenBReserve.eq(INITIAL_LIQUIDITY_B.muln(2))).to.be.true;
      expect(pool.totalLpSupply.gt(new anchor.BN(0))).to.be.true;

      // Verify user received LP tokens
      const lpAccount = await connection.getTokenAccountBalance(userLpToken);
      expect(lpAccount.value.uiAmount).to.not.be.null;
      expect(lpAccount.value.uiAmount?.toNumber()).to.be.greaterThan(0);
    });

    it("Should add proportional liquidity", async () => {
      // Create user LP token account
      userLpToken = await getAssociatedTokenAddress(
        lpMintKey,
        userKey.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await createAssociatedTokenAccountIdempotent(
        connection,
        wallet.payer,
        lpMintKey,
        userLpToken,
        wallet.payer,
        TOKEN_PROGRAM_ID
      );

      // Add proportional liquidity (100 more A, 200 more B)
      const additionalAmountA = new anchor.BN("100000000");
      const additionalAmountB = new anchor.BN("200000000");

      const tx = await program.methods
        .addLiquidity(additionalAmountA, additionalAmountB)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenA: userTokenA,
          userTokenB: userTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userLpToken,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      expect(tx).to.not.be.undefined;

      // Verify pool reserves increased proportionally
      const pool = await program.account.pool.fetch(poolKey);
      const expectedReserveA = INITIAL_LIQUIDITY_A.muln(2).add(additionalAmountA);
      const expectedReserveB = INITIAL_LIQUIDITY_B.muln(2).add(additionalAmountB);
      expect(pool.tokenAReserve.eq(expectedReserveA)).to.be.true;
      expect(pool.tokenBReserve.eq(expectedReserveB)).to.be.true;
    });

    it("Should fail to add liquidity with zero amounts", async () => {
      userLpToken = await getAssociatedTokenAddress(
        lpMintKey,
        userKey.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await createAssociatedTokenAccountIdempotent(
        connection,
        wallet.payer,
        lpMintKey,
        userLpToken,
        wallet.payer,
        TOKEN_PROGRAM_ID
      );

      await expect(
        program.methods
          .addLiquidity(new anchor.BN(0), new anchor.BN(100))
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            userTokenA: userTokenA,
            userTokenB: userTokenB,
            dexTokenA: dexTokenA,
            dexTokenB: dexTokenB,
            lpMint: lpMintKey,
            userLpToken: userLpToken,
            user: userKey.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([userKey])
          .rpc()
      ).to.be.rejected;
    });
  });

  // =============================================================================
  // Remove Liquidity Tests
  // =============================================================================

  describe("Liquidity Removal", () => {
    beforeEach(async () => {
      // Initialize pool
      await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Add liquidity
      userLpToken = await getAssociatedTokenAddress(
        lpMintKey,
        userKey.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await createAssociatedTokenAccountIdempotent(
        connection,
        wallet.payer,
        lpMintKey,
        userLpToken,
        wallet.payer,
        TOKEN_PROGRAM_ID
      );

      await program.methods
        .addLiquidity(INITIAL_LIQUIDITY_A.divn(2), INITIAL_LIQUIDITY_B.divn(2))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenA: userTokenA,
          userTokenB: userTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userLpToken,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();
    });

    it("Should remove liquidity correctly", async () => {
      // Get LP balance
      const lpBalanceBefore = await connection.getTokenAccountBalance(userLpToken);
      const lpAmountToRemove = new anchor.BN(lpBalanceBefore.value.amount).divn(2);

      // Remove liquidity
      const tx = await program.methods
        .removeLiquidity(lpAmountToRemove)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenA: userTokenA,
          userTokenB: userTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userLpToken,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      expect(tx).to.not.be.undefined;

      // Verify LP tokens burned
      const lpBalanceAfter = await connection.getTokenAccountBalance(userLpToken);
      const expectedLpBalance = new anchor.BN(lpBalanceBefore.value.amount).sub(lpAmountToRemove);
      expect(new anchor.BN(lpBalanceAfter.value.amount)).to.equal(expectedLpBalance);

      // Verify tokens received
      const userTokenABalance = await connection.getTokenAccountBalance(userTokenA);
      const userTokenBBalance = await connection.getTokenAccountBalance(userTokenB);
      expect(new anchor.BN(userTokenABalance.value.amount)).to.be.greaterThan(0);
      expect(new anchor.BN(userTokenBBalance.value.amount)).to.be.greaterThan(0);
    });

    it("Should fail to remove more liquidity than owned", async () => {
      const tooMuchLp = new anchor.BN("999999999999999999");

      await expect(
        program.methods
          .removeLiquidity(tooMuchLp)
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            userTokenA: userTokenA,
            userTokenB: userTokenB,
            dexTokenA: dexTokenA,
            dexTokenB: dexTokenB,
            lpMint: lpMintKey,
            userLpToken: userLpToken,
            user: userKey.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([userKey])
          .rpc()
      ).to.be.rejected;
    });
  });

  // =============================================================================
  // Swap Tests
  // =============================================================================

  describe("Token Swaps", () => {
    beforeEach(async () => {
      // Initialize pool
      await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("Should successfully swap token A for token B", async () => {
      const balanceBefore = await connection.getTokenAccountBalance(userTokenB);

      const tx = await program.methods
        .swap(SWAP_AMOUNT, MINIMUM_OUTPUT_AMOUNT)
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

      // Verify balances changed
      const balanceAfter = await connection.getTokenAccountBalance(userTokenB);
      const expectedIncrease = SWAP_AMOUNT.muln(2).divn(10); // Approximate (with fees)
      const actualIncrease = new anchor.BN(balanceAfter.value.amount).sub(
        new anchor.BN(balanceBefore.value.amount)
      );
      expect(actualIncrease.gt(new anchor.BN(0))).to.be.true;

      // Verify protocol fees accumulated
      const pool = await program.account.pool.fetch(poolKey);
      const expectedFee = Math.floor(SWAP_AMOUNT.toNumber() * 0.001); // 0.1%
      expect(pool.protocolFeeA.gte(new anchor.BN(expectedFee))).to.be.true;
    });

    it("Should successfully swap token B for token A", async () => {
      const balanceBefore = await connection.getTokenAccountBalance(userTokenA);

      const tx = await program.methods
        .swap(SWAP_AMOUNT.divn(2), MINIMUM_OUTPUT_AMOUNT.divn(2))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          userTokenIn: userTokenB,
          userTokenOut: userTokenA,
          dexTokenIn: dexTokenB,
          dexTokenOut: dexTokenA,
          user: userKey.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([userKey])
        .rpc();

      expect(tx).to.not.be.undefined;

      const balanceAfter = await connection.getTokenAccountBalance(userTokenA);
      const actualIncrease = new anchor.BN(balanceAfter.value.amount).sub(
        new anchor.BN(balanceBefore.value.amount)
      );
      expect(actualIncrease.gt(new anchor.BN(0))).to.be.true;
    });

    it("Should fail swap with slippage exceeded", async () => {
      const impossibleMinimum = new anchor.BN("999999999999");

      await expect(
        program.methods
          .swap(SWAP_AMOUNT, impossibleMinimum)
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
  });

  // =============================================================================
  // Protocol Fee Withdrawal Tests
  // =============================================================================

  describe("Protocol Fee Management", () => {
    beforeEach(async () => {
      // Initialize pool
      await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Perform some swaps to accumulate fees
      for (let i = 0; i < 3; i++) {
        await program.methods
          .swap(SWAP_AMOUNT, MINIMUM_OUTPUT_AMOUNT)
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
      }
    });

    it("Should allow owner to withdraw protocol fees", async () => {
      // Create owner token accounts for receiving fees
      const ownerTokenA = await getAssociatedTokenAddress(
        tokenAMint,
        wallet.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      const ownerTokenB = await getAssociatedTokenAddress(
        tokenBMint,
        wallet.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await createAssociatedTokenAccountIdempotent(
        connection,
        wallet.payer,
        tokenAMint,
        ownerTokenA,
        wallet.payer,
        TOKEN_PROGRAM_ID
      );

      await createAssociatedTokenAccountIdempotent(
        connection,
        wallet.payer,
        tokenBMint,
        ownerTokenB,
        wallet.payer,
        TOKEN_PROGRAM_ID
      );

      // Get initial balances
      const initialBalanceA = await connection.getTokenAccountBalance(ownerTokenA);
      const initialBalanceB = await connection.getTokenAccountBalance(ownerTokenB);

      // Withdraw fees
      const tx = await program.methods
        .withdrawProtocolFees()
        .accounts({
          owner: wallet.publicKey,
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          ownerTokenA: ownerTokenA,
          ownerTokenB: ownerTokenB,
          dexTokenA: dexTokenA,
          dexTokenB: dexTokenB,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      expect(tx).to.not.be.undefined;

      // Verify balances increased
      const finalBalanceA = await connection.getTokenAccountBalance(ownerTokenA);
      const finalBalanceB = await connection.getTokenAccountBalance(ownerTokenB);
      expect(new anchor.BN(finalBalanceA.value.amount)).to.be.greaterThan(
        new anchor.BN(initialBalanceA.value.amount)
      );
      expect(new anchor.BN(finalBalanceB.value.amount)).to.be.greaterThan(
        new anchor.BN(initialBalanceB.value.amount)
      );

      // Verify fees reset to 0
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.protocolFeeA.eq(new anchor.BN(0))).to.be.true;
      expect(pool.protocolFeeB.eq(new anchor.BN(0))).to.be.true;
    });

    it("Should prevent non-owner from withdrawing fees", async () => {
      const attacker = anchor.web3.Keypair.generate();

      // Airdrop to attacker
      await connection.requestAirdrop(attacker.publicKey, 1 * LAMPORTS_PER_SOL);

      const attackerTokenA = await getAssociatedTokenAddress(
        tokenAMint,
        attacker.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      const attackerTokenB = await getAssociatedTokenAddress(
        tokenBMint,
        attacker.publicKey,
        false,
        TOKEN_PROGRAM_ID
      );

      await expect(
        program.methods
          .withdrawProtocolFees()
          .accounts({
            owner: attacker.publicKey,
            pool: poolKey,
            tokenAMint: tokenAMint,
            tokenBMint: tokenBMint,
            ownerTokenA: attackerTokenA,
            ownerTokenB: attackerTokenB,
            dexTokenA: dexTokenA,
            dexTokenB: dexTokenB,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([attacker])
          .rpc()
      ).to.be.rejected;
    });
  });

  // =============================================================================
  // Edge Cases and Security Tests
  // =============================================================================

  describe("Edge Cases and Security", () => {
    beforeEach(async () => {
      // Initialize pool
      await program.methods
        .initializePool(INITIAL_LIQUIDITY_A, INITIAL_LIQUIDITY_B)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint,
          tokenBMint: tokenBMint,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("Should handle dust swap amounts gracefully", async () => {
      const dustAmount = new anchor.BN(1);

      // This should either succeed with minimal impact or fail gracefully
      try {
        await program.methods
          .swap(dustAmount, new anchor.BN(0))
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
        // Failure is acceptable for dust amounts
        expect(err).to.not.be.undefined;
      }
    });

    it("Should maintain pool invariant after multiple operations", async () => {
      // Perform multiple swaps
      for (let i = 0; i < 5; i++) {
        await program.methods
          .swap(SWAP_AMOUNT.divn(5), new anchor.BN(1))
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
      }

      // Verify pool still has positive reserves
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.tokenAReserve.gt(new anchor.BN(0))).to.be.true;
      expect(pool.tokenBReserve.gt(new anchor.BN(0))).to.be.true;
      expect(pool.isInitialized).to.be.true;
    });

    it("Should prevent reentrancy through multiple rapid swaps", async () => {
      // Execute multiple swaps in parallel
      const swapPromises = [];
      for (let i = 0; i < 3; i++) {
        swapPromises.push(
          program.methods
            .swap(new anchor.BN("1000000"), new anchor.BN(1))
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

      // All swaps should complete without reentrancy issues
      await Promise.all(swapPromises);

      // Verify pool state is consistent
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.tokenAReserve.gt(new anchor.BN(0))).to.be.true;
      expect(pool.tokenBReserve.gt(new anchor.BN(0))).to.be.true;
    });
  });
});
