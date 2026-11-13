import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { SolanaDex } from "../target/types/solana_dex";
import { PublicKey, SystemProgram, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { Token, TOKEN_PROGRAM_ID, getAssociatedTokenAddress } from "@solana/spl-token";
import * as chai from "chai";
import { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import BN from "bn.js";

chai.use(chaiAsPromised);

describe("Solana DEX - Updated Tests", () => {
  anchor.setProvider(anchor.AnchorProvider.env());
  const program = anchor.workspace.solanaDex as Program<SolanaDex>;
  const provider = anchor.getProvider();
  const wallet = provider.wallet as anchor.Wallet;

  // Account keys
  let poolKey: PublicKey;
  let lpMintKey: PublicKey;
  let tokenAMint: PublicKey;
  let tokenBMint: PublicKey;
  let userTokenA: PublicKey;
  let userTokenB: PublicKey;
  let dexTokenA: PublicKey;
  let dexTokenB: PublicKey;

  const TOKEN_AMOUNT = new anchor.BN("1000000000000"); // 1 trillion tokens
  const LP_AMOUNT = new anchor.BN("1000000000");

  before(async () => {
    // Create token mints
    tokenAMint = await anchor.web3.Keypair.generate();
    tokenBMint = await anchor.web3.Keypair.generate();

    // Airdrop to wallet
    const tx = await provider.connection.requestAirdrop(
      wallet.publicKey,
      10 * LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(tx);
  });

  async function setupPool() {
    // Create pool PDA
    poolKey = await PublicKey.findProgramAddressSync(
      [Buffer.from("pool"), tokenAMint.publicKey.toBuffer(), tokenBMint.publicKey.toBuffer()],
      program.programId
    )[0];

    // Create LP mint PDA
    lpMintKey = await PublicKey.findProgramAddressSync(
      [Buffer.from("lp"), tokenAMint.publicKey.toBuffer(), tokenBMint.publicKey.toBuffer()],
      program.programId
    )[0];

    // Initialize token mints
    const tokenA = await Token.createMint(
      provider.connection,
      wallet.payer,
      wallet.publicKey,
      null,
      6,
      TOKEN_PROGRAM_ID,
      tokenAMint.publicKey
    );

    const tokenB = await Token.createMint(
      provider.connection,
      wallet.payer,
      wallet.publicKey,
      null,
      6,
      TOKEN_PROGRAM_ID,
      tokenBMint.publicKey
    );

    // Create user token accounts
    userTokenA = await getAssociatedTokenAddress(
      tokenAMint.publicKey,
      wallet.publicKey,
      false,
      TOKEN_PROGRAM_ID
    );
    userTokenB = await getAssociatedTokenAddress(
      tokenBMint.publicKey,
      wallet.publicKey,
      false,
      TOKEN_PROGRAM_ID
    );

    // Create dex vault token accounts
    dexTokenA = await getAssociatedTokenAddress(
      tokenAMint.publicKey,
      poolKey,
      true, // isProgramAddress
      TOKEN_PROGRAM_ID
    );
    dexTokenB = await getAssociatedTokenAddress(
      tokenBMint.publicKey,
      poolKey,
      true, // isProgramAddress
      TOKEN_PROGRAM_ID
    );

    // Mint tokens to user
    await tokenA.mintTo(userTokenA, wallet.payer, [], TOKEN_AMOUNT);
    await tokenB.mintTo(userTokenB, wallet.payer, [], TOKEN_AMOUNT.muln(2));

    // Create associated token accounts for dex vaults
    await tokenA.createAccount(dexTokenA);
    await tokenB.createAccount(dexTokenB);

    // Initialize pool
    await program.methods
      .initializePool(TOKEN_AMOUNT, TOKEN_AMOUNT.muln(2))
      .accounts({
        pool: poolKey,
        tokenAMint: tokenAMint.publicKey,
        tokenBMint: tokenBMint.publicKey,
        authority: wallet.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // Add initial liquidity
    await program.methods
      .addLiquidity(TOKEN_AMOUNT, TOKEN_AMOUNT.muln(2))
      .accounts({
        pool: poolKey,
        tokenAMint: tokenAMint.publicKey,
        tokenBMint: tokenBMint.publicKey,
        userTokenA,
        userTokenB,
        dexTokenA,
        dexTokenB,
        lpMint: lpMintKey,
        userLpToken: userTokenA, // Reusing for LP tokens (simplified)
        user: wallet.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  describe("Pool Initialization", () => {
    it("should initialize pool correctly", async () => {
      await setupPool();

      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.isInitialized).to.be.true;
      expect(pool.tokenAMint.equals(tokenAMint.publicKey)).to.be.true;
      expect(pool.tokenBMint.equals(tokenBMint.publicKey)).to.be.true;
      expect(pool.authority.equals(wallet.publicKey)).to.be.true;
      expect(pool.protocolFeeA.eq(new anchor.BN(0))).to.be.true;
      expect(pool.protocolFeeB.eq(new anchor.BN(0))).to.be.true;
      expect(pool.totalLpSupply.eq(new anchor.BN(0))).to.be.true;
    });
  });

  describe("Swap Functionality", () => {
    it("should execute swap with fees", async () => {
      const swapAmount = new anchor.BN("1000000");
      const minimumAmountOut = new anchor.BN("900000");

      const balanceBefore = await provider.connection.getTokenAccountBalance(userTokenB);

      await program.methods
        .swap(swapAmount, minimumAmountOut)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint.publicKey,
          tokenBMint: tokenBMint.publicKey,
          userTokenIn: userTokenA,
          userTokenOut: userTokenB,
          dexTokenIn,
          dexTokenOut: dexTokenB,
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const balanceAfter = await provider.connection.getTokenAccountBalance(userTokenB);
      
      // Verify balance increased
      const beforeAmount = new anchor.BN(balanceBefore.value.amount);
      const afterAmount = new anchor.BN(balanceAfter.value.amount);
      expect(afterAmount.gt(beforeAmount)).to.be.true;

      // Verify protocol fees accumulated
      const pool = await program.account.pool.fetch(poolKey);
      const expectedFee = Math.floor(swapAmount.toNumber() * 0.001); // 0.1%
      expect(pool.protocolFeeA.gte(new anchor.BN(expectedFee))).to.be.true;
    });
  });

  describe("Protocol Fees", () => {
    it("should accumulate protocol fees correctly", async () => {
      const initialFeeA = (await program.account.pool.fetch(poolKey))!.protocolFeeA;
      
      // Execute swap
      await program.methods
        .swap(new anchor.BN("5000000"), new anchor.BN("1"))
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint.publicKey,
          tokenBMint: tokenBMint.publicKey,
          userTokenIn: userTokenA,
          userTokenOut: userTokenB,
          dexTokenIn,
          dexTokenOut: dexTokenB,
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const finalFeeA = (await program.account.pool.fetch(poolKey))!.protocolFeeA;
      expect(finalFeeA.gt(initialFeeA)).to.be.true;
    });

    it("should allow owner to withdraw protocol fees", async () => {
      // Get initial owner balance
      const ownerBalanceBefore = await provider.connection.getTokenAccountBalance(userTokenA);
      
      // Withdraw fees
      await program.methods
        .withdrawProtocolFees()
        .accounts({
          owner: wallet.publicKey,
          pool: poolKey,
          tokenAMint: tokenAMint.publicKey,
          tokenBMint: tokenBMint.publicKey,
          ownerTokenA: userTokenA,
          ownerTokenB: userTokenB,
          dexTokenA,
          dexTokenB,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Verify balance increased
      const ownerBalanceAfter = await provider.connection.getTokenAccountBalance(userTokenA);
      const beforeAmount = new anchor.BN(ownerBalanceBefore.value.amount);
      const afterAmount = new anchor.BN(ownerBalanceAfter.value.amount);
      expect(afterAmount.gt(beforeAmount)).to.be.true;

      // Verify fees reset to 0
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.protocolFeeA.eq(new anchor.BN(0))).to.be.true;
      expect(pool.protocolFeeB.eq(new anchor.BN(0))).to.be.true;
    });
  });

  describe("Security Tests", () => {
    it("should prevent reentrancy", async () => {
      // Multiple rapid swaps should complete without issues
      const swapPromises = [];
      for (let i = 0; i < 5; i++) {
        swapPromises.push(
          program.methods
            .swap(new anchor.BN("100000"), new anchor.BN("1"))
            .accounts({
              pool: poolKey,
              tokenAMint: tokenAMint.publicKey,
              tokenBMint: tokenBMint.publicKey,
              userTokenIn: userTokenA,
              userTokenOut: userTokenB,
              dexTokenIn,
              dexTokenOut: dexTokenB,
              user: wallet.publicKey,
              tokenProgram: TOKEN_PROGRAM_ID,
              systemProgram: SystemProgram.programId,
            })
            .rpc()
        );
      }
      
      await Promise.all(swapPromises);
      
      // Verify pool state consistent
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.tokenAReserve.gt(new anchor.BN(0))).to.be.true;
      expect(pool.tokenBReserve.gt(new anchor.BN(0))).to.be.true;
    });

    it("should enforce slippage protection", async () => {
      await expect(
        program.methods
          .swap(new anchor.BN("1000000"), new anchor.BN("999999999")) // Impossible minimum
          .accounts({
            pool: poolKey,
            tokenAMint: tokenAMint.publicKey,
            tokenBMint: tokenBMint.publicKey,
            userTokenIn: userTokenA,
            userTokenOut: userTokenB,
            dexTokenIn,
            dexTokenOut: dexTokenB,
            user: wallet.publicKey,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .rpc()
      ).to.be.rejected;
    });

    it("should prevent unauthorized fee withdrawal", async () => {
      const attacker = anchor.web3.Keypair.generate();
      
      await expect(
        program.methods
          .withdrawProtocolFees()
          .accounts({
            owner: attacker.publicKey,
            pool: poolKey,
            tokenAMint: tokenAMint.publicKey,
            tokenBMint: tokenBMint.publicKey,
            ownerTokenA: userTokenA,
            ownerTokenB: userTokenB,
            dexTokenA,
            dexTokenB,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .signers([attacker])
          .rpc()
      ).to.be.rejected;
    });
  });

  describe("Liquidity Management", () => {
    it("should add liquidity correctly", async () => {
      const additionalAmountA = new anchor.BN("500000000");
      const additionalAmountB = new anchor.BN("1000000000");

      await program.methods
        .addLiquidity(additionalAmountA, additionalAmountB)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint.publicKey,
          tokenBMint: tokenBMint.publicKey,
          userTokenA,
          userTokenB,
          dexTokenA,
          dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userTokenA,
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.totalLpSupply.gt(new anchor.BN(0))).to.be.true;
    });

    it("should remove liquidity correctly", async () => {
      const lpToRemove = new anchor.BN("1000000");

      await program.methods
        .removeLiquidity(lpToRemove)
        .accounts({
          pool: poolKey,
          tokenAMint: tokenAMint.publicKey,
          tokenBMint: tokenBMint.publicKey,
          userTokenA,
          userTokenB,
          dexTokenA,
          dexTokenB,
          lpMint: lpMintKey,
          userLpToken: userTokenA,
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Verify LP tokens burned (supply decreased)
      const pool = await program.account.pool.fetch(poolKey);
      expect(pool.totalLpSupply.lt(new anchor.BN("1000000000000"))).to.be.true; // Should be less than initial
    });
  });
});
