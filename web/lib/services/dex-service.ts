// =============================================================================
// DEX Solana - Service Layer
// =============================================================================
// Core service for interacting with the DEX program
// =============================================================================

import { PublicKey, Connection } from "@solana/web3.js";
import { Program, AnchorProvider } from "@coral-xyz/anchor";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  getMint,
} from "@solana/spl-token";
import { IDL } from "@/lib/types/solana-dex";
import {
  SOLANA_DEX_PROGRAM_ID,
  SOLANA_TOKEN_A_MINT,
  SOLANA_TOKEN_B_MINT,
  ENABLE_SIMULATION,
} from "@/lib/config/contracts";
import {
  calculateMinimumOut,
  calculatePriceImpact,
  fmt,
} from "@/lib/utils";
import { logger } from "@/lib/utils/logger";
import { calculateSwapOutput, calculateFeeBreakdown } from "@/lib/constants";

export class DEXService {
  /**
   * Helper to get account info for a token account
   */
  static async getTokenAccount(
    connection: Connection,
    owner: PublicKey,
    mint: PublicKey
  ): Promise<PublicKey | null> {
    try {
      return await getAssociatedTokenAddress(
        mint,
        owner,
        false,
        TOKEN_PROGRAM_ID
      );
    } catch {
      return null;
    }
  }

  /**
   * Get pool PDA address
   */
  static async getPoolAddress(
    programId: PublicKey,
    tokenAMint: PublicKey,
    tokenBMint: PublicKey
  ): Promise<PublicKey> {
    const [poolAddress] = await PublicKey.findProgramAddress(
      [
        Buffer.from("pool"),
        tokenAMint.toBuffer(),
        tokenBMint.toBuffer(),
      ],
      programId
    );
    return poolAddress;
  }

  /**
   * Get LP mint PDA address
   */
  static async getLpMintAddress(
    programId: PublicKey,
    tokenAMint: PublicKey,
    tokenBMint: PublicKey
  ): Promise<PublicKey> {
    const [lpMint] = await PublicKey.findProgramAddress(
      [
        Buffer.from("lp"),
        tokenAMint.toBuffer(),
        tokenBMint.toBuffer(),
      ],
      programId
    );
    return lpMint;
  }

  /**
   * Get pool data from chain
   */
  static async getPoolData(
    connection: Connection,
    program: Program,
    poolAddress: PublicKey
  ) {
    try {
      const pool = await (program as any).account.pool.fetch(poolAddress);
      
      // Calculate current price
      const currentPrice = pool.tokenBReserve > 0n && pool.tokenAReserve > 0n
        ? Number(pool.tokenBReserve) / Number(pool.tokenAReserve)
        : 0;

      return {
        tokenAMint: pool.tokenA,
        tokenBMint: pool.tokenB,
        tokenAReserve: pool.tokenAReserve,
        tokenBReserve: pool.tokenBReserve,
        totalLpSupply: pool.totalLpSupply,
        protocolFeeA: pool.protocolFeeA,
        protocolFeeB: pool.protocolFeeB,
        currentPrice,
      };
    } catch (error) {
      logger.error("Error fetching pool data", error);
      return null;
    }
  }

  /**
   * Swap tokens with slippage protection
   * 
   * @param wallet - Solana wallet adapter
   * @param connection - Solana connection
   * @param amountIn - Input amount in smallest units
   * @param tokenInIsA - Whether token A is the input
   * @param minimumAmountOut - Minimum expected output (optional)
   * @returns Transaction signature
   */
  static async solanaSwap(
    wallet: any,
    connection: Connection,
    amountIn: bigint,
    tokenInIsA: boolean,
    minimumAmountOut?: bigint
  ): Promise<string> {
    try {
      if (!wallet || !(wallet as any).publicKey) {
        throw new Error("Wallet not connected");
      }

      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      // Get addresses
      const poolAddress = await this.getPoolAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );

      const tokenIn = tokenInIsA ? tokenAMintPubkey : tokenBMintPubkey;
      const tokenOut = tokenInIsA ? tokenBMintPubkey : tokenAMintPubkey;

      const userTokenIn = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        tokenIn
      );
      const userTokenOut = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        tokenOut
      );

      const dexTokenIn = await this.getTokenAccount(
        connection,
        poolAddress,
        tokenIn
      );
      const dexTokenOut = await this.getTokenAccount(
        connection,
        poolAddress,
        tokenOut
      );

      if (!userTokenIn || !userTokenOut || !dexTokenIn || !dexTokenOut) {
        throw new Error(
          "Token accounts not found. Please create associated token accounts first."
        );
      }

      // Use minimumAmountOut or calculate default (1% slippage)
      const minOut =
        minimumAmountOut !== undefined
          ? minimumAmountOut
          : calculateMinimumOut(amountIn, 100); // Default 1%

      // Simulate transaction if enabled
      if (ENABLE_SIMULATION) {
        const simulated = await this.simulateSwap(
          connection,
          program,
          amountIn,
          minOut,
          poolAddress,
          userTokenIn,
          userTokenOut,
          dexTokenIn,
          dexTokenOut,
          (wallet as any).publicKey,
          tokenInIsA
        );

        logger.debug("Swap simulation", {
          estimatedOut: fmt(simulated.estimatedOut),
          priceImpact: `${simulated.priceImpact.toFixed(2)}%`,
          fee: fmt(simulated.fee),
        });
      }

      const tx = await program.methods
        .swap(amountIn, minOut)
        .accounts({
          pool: poolAddress,
          tokenAMint: tokenAMintPubkey,
          tokenBMint: tokenBMintPubkey,
          userTokenIn: userTokenIn,
          userTokenOut: userTokenOut,
          dexTokenIn: dexTokenIn,
          dexTokenOut: dexTokenOut,
          user: (wallet as any).publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: PublicKey.default,
        })
        .rpc();

      return tx;
    } catch (error) {
      logger.error("Swap transaction failed", error, "DEXService.solanaSwap");
      throw new Error(
        `Swap transaction failed: ${
          error instanceof Error ? error.message : String(error)
        }\n\nPlease ensure:\n` +
          `- Wallet is connected with sufficient balance\n` +
          `- Associated token accounts exist\n` +
          `- Slippage tolerance is sufficient\n` +
          `- Program is deployed correctly`
      );
    }
  }

  /**
   * Simulate a swap transaction (for UI preview)
   */
  static async simulateSwap(
    connection: Connection,
    program: Program,
    amountIn: bigint,
    minimumAmountOut: bigint,
    poolAddress: PublicKey,
    userTokenIn: PublicKey,
    userTokenOut: PublicKey,
    dexTokenIn: PublicKey,
    dexTokenOut: PublicKey,
    user: PublicKey,
    tokenInIsA: boolean
  ): Promise<{ estimatedOut: bigint; priceImpact: number; fee: bigint }> {
    const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
    const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

    // Get pool reserves
    const pool = await (program as any).account.pool.fetch(poolAddress);
    const reserveIn = tokenInIsA ? pool.tokenAReserve : pool.tokenBReserve;
    const reserveOut = tokenInIsA ? pool.tokenBReserve : pool.tokenAReserve;

    // Use unified fee calculation from constants (matches fees.rs)
    const feeBreakdown = calculateFeeBreakdown(amountIn);
    
    // Apply fee (same logic as backend)
    const amountInAfterFee = (amountIn * 997n) / 1000n;
    
    // Calculate output using constant product formula
    const estimatedOut = calculateSwapOutput(
      reserveIn,
      reserveOut,
      amountIn,
      30 // 0.3% in basis points
    );

    // Calculate price impact
    const priceImpact = calculatePriceImpact(
      amountIn,
      reserveIn,
      reserveOut,
      30 // 0.3% = 30 bps
    );

    return { estimatedOut, priceImpact, fee: feeBreakdown.total };
  }

  /**
   * Add liquidity to the pool
   * 
   * @param wallet - Solana wallet adapter
   * @param connection - Solana connection
   * @param amountA - Token A amount
   * @param amountB - Token B amount
   * @returns Transaction signature
   */
  static async solanaAddLiquidity(
    wallet: any,
    connection: Connection,
    amountA: bigint,
    amountB: bigint
  ): Promise<string> {
    try {
      if (!wallet || !(wallet as any).publicKey) {
        throw new Error("Wallet not connected");
      }

      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      const poolAddress = await this.getPoolAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );
      const lpMint = await this.getLpMintAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );

      const userTokenA = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        tokenAMintPubkey
      );
      const userTokenB = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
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
      const userLpToken = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        lpMint
      );

      if (
        !userTokenA ||
        !userTokenB ||
        !dexTokenA ||
        !dexTokenB ||
        !userLpToken
      ) {
        throw new Error(
          "Token accounts not found. Please ensure:\n" +
            `- Wallet is connected\n` +
            `- Associated token accounts exist for both tokens\n` +
            `- Program is deployed and pool is initialized`
        );
      }

      const tx = await program.methods
        .addLiquidity(amountA, amountB)
        .accounts({
          pool: poolAddress,
          tokenAMint: tokenAMintPubkey,
          tokenBMint: tokenBMintPubkey,
          userTokenA,
          userTokenB,
          dexTokenA,
          dexTokenB,
          lpMint,
          userLpToken,
          user: (wallet as any).publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: PublicKey.default,
        })
        .rpc();

      return tx;
    } catch (error) {
      logger.error("Add liquidity transaction failed", error, "DEXService.solanaAddLiquidity");
      throw new Error(
        `Add liquidity transaction failed: ${
          error instanceof Error ? error.message : String(error)
        }\n\nPlease ensure:\n` +
          `- Wallet is connected with sufficient balance\n` +
          `- Associated token accounts exist\n` +
          `- Pool is initialized\n` +
          `- Both token amounts are positive`
      );
    }
  }

  /**
   * Remove liquidity from the pool
   * 
   * @param wallet - Solana wallet adapter
   * @param connection - Solana connection
   * @param lpAmount - LP tokens to burn
   * @returns Transaction signature
   */
  static async solanaRemoveLiquidity(
    wallet: any,
    connection: Connection,
    lpAmount: bigint
  ): Promise<string> {
    try {
      if (!wallet || !(wallet as any).publicKey) {
        throw new Error("Wallet not connected");
      }

      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      const poolAddress = await this.getPoolAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );
      const lpMint = await this.getLpMintAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );

      const userTokenA = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        tokenAMintPubkey
      );
      const userTokenB = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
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
      const userLpToken = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        lpMint
      );

      if (
        !userTokenA ||
        !userTokenB ||
        !dexTokenA ||
        !dexTokenB ||
        !userLpToken
      ) {
        throw new Error(
          "Token accounts not found. Please ensure:\n" +
            `- Wallet is connected\n` +
            `- LP token account exists\n` +
            `- Associated token accounts exist for both tokens\n` +
            `- You have sufficient LP tokens to remove`
        );
      }

      const tx = await program.methods
        .removeLiquidity(lpAmount)
        .accounts({
          pool: poolAddress,
          tokenAMint: tokenAMintPubkey,
          tokenBMint: tokenBMintPubkey,
          userTokenA,
          userTokenB,
          dexTokenA,
          dexTokenB,
          lpMint,
          userLpToken,
          user: (wallet as any).publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: PublicKey.default,
        })
        .rpc();

      return tx;
    } catch (error) {
      logger.error("Remove liquidity transaction failed", error, "DEXService.solanaRemoveLiquidity");
      throw new Error(
        `Remove liquidity transaction failed: ${
          error instanceof Error ? error.message : String(error)
        }\n\nPlease ensure:\n` +
          `- Wallet is connected\n` +
          `- You have sufficient LP tokens\n` +
          `- Pool is healthy and has sufficient reserves`
      );
    }
  }

  /**
   * Withdraw protocol fees (owner only)
   * 
   * @param wallet - Solana wallet adapter
   * @param connection - Solana connection
   * @returns Transaction signature
   */
  static async withdrawProtocolFees(
    wallet: any,
    connection: Connection
  ): Promise<string> {
    try {
      if (!wallet || !(wallet as any).publicKey) {
        throw new Error("Wallet not connected");
      }

      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      const poolAddress = await this.getPoolAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );

      const ownerTokenA = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        tokenAMintPubkey
      );
      const ownerTokenB = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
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
        throw new Error(
          "Token accounts not found. Please ensure:\n" +
            `- Wallet is connected\n` +
            `- Owner token accounts exist for both tokens\n` +
            `- You are the pool authority (owner)`
        );
      }

      const tx = await program.methods
        .withdrawProtocolFees()
        .accounts({
          owner: (wallet as any).publicKey,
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
      logger.error("Withdraw protocol fees transaction failed", error, "DEXService.withdrawProtocolFees");
      throw new Error(
        `Withdraw protocol fees transaction failed: ${
          error instanceof Error ? error.message : String(error)
        }\n\nPlease ensure:\n` +
          `- Wallet is connected\n` +
          `- You are the pool authority (owner)\n` +
          `- There are accumulated fees to withdraw`
      );
    }
  }

  /**
   * Get pool data for dashboard (with user position)
   * 
   * @param wallet - Solana wallet adapter
   * @param connection - Solana connection
   * @returns Pool statistics and user position
   */
  static async getSolanaPoolData(
    wallet: any,
    connection: Connection
  ): Promise<{
    reservesA: bigint;
    reservesB: bigint;
    totalLpSupply: bigint;
    currentPrice: number;
    userLpBalance: bigint;
    userShare: number;
    userBalanceA: bigint;
    userBalanceB: bigint;
    protocolFeesA: bigint;
    protocolFeesB: bigint;
  }> {
    try {
      if (!wallet || !(wallet as any).publicKey || !connection) {
        throw new Error("Wallet or connection not ready");
      }

      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      const poolAddress = await this.getPoolAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );

      // Get pool data
      const pool = await (program as any).account.pool.fetch(poolAddress);
      const currentPrice =
        pool.tokenBReserve > 0n && pool.tokenAReserve > 0n
          ? Number(pool.tokenBReserve) / Number(pool.tokenAReserve)
          : 0;

      // Get LP mint
      const lpMint = await this.getLpMintAddress(
        programId,
        tokenAMintPubkey,
        tokenBMintPubkey
      );

      // Get user LP balance
      const userLpToken = await this.getTokenAccount(
        connection,
        (wallet as any).publicKey,
        lpMint
      );
      
      let userLpBalance = 0n;
      let userBalanceA = 0n;
      let userBalanceB = 0n;
      
      if (userLpToken) {
        const userLpAccount = await connection.getParsedAccountInfo(
          userLpToken
        ) as any;
        userLpBalance = BigInt(userLpAccount.value.data.parsed.info.tokenAmount.amount);
        
        // Calculate user's share
        const userShare =
          pool.totalLpSupply > 0n
            ? Number(userLpBalance) / Number(pool.totalLpSupply)
            : 0;
        
        // Calculate estimated balances
        userBalanceA = (pool.tokenAReserve * userLpBalance) / pool.totalLpSupply;
        userBalanceB = (pool.tokenBReserve * userLpBalance) / pool.totalLpSupply;
      }

      return {
        reservesA: pool.tokenAReserve,
        reservesB: pool.tokenBReserve,
        totalLpSupply: pool.totalLpSupply,
        currentPrice,
        userLpBalance,
        userShare: userShare || 0,
        userBalanceA,
        userBalanceB,
        protocolFeesA: pool.protocolFeeA,
        protocolFeesB: pool.protocolFeeB,
      };
    } catch (error) {
      logger.error("Error fetching pool data", error, "DEXService.getSolanaPoolData");
      throw error;
    }
  }
}
