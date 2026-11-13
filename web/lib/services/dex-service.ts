import { PublicKey, Connection, Transaction, VersionedTransaction } from "@solana/web3.js";
import { WalletAdapter } from "@solana/wallet-adapter-base";
import { Program, AnchorProvider, Idl } from "@coral-xyz/anchor";
import {
  TOKEN_PROGRAM_ID,
  TokenAccount,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  getMint,
} from "@solana/spl-token";
import { IDL, PROGRAM_ID, SolanaDexIDL } from "@/lib/types/solana-dex";
import { SOLANA_DEX_PROGRAM_ID, SOLANA_TOKEN_A_MINT, SOLANA_TOKEN_B_MINT } from "@/lib/config/contracts";

export class DEXService {
  // Helper para obtener account info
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

  // Helper para obtener pool PDA
  static async getPoolAddress(
    programId: PublicKey,
    tokenAMint: PublicKey,
    tokenBMint: PublicKey
  ): Promise<PublicKey> {
    const [poolAddress] = await PublicKey.findProgramAddress(
      [
        Buffer.from("pool"),
        tokenAMint.toBuffer(),
        tokenBMint.toBuffer()
      ],
      programId
    );
    return poolAddress;
  }

  // Helper para obtener LP mint PDA
  static async getLpMintAddress(
    programId: PublicKey,
    tokenAMint: PublicKey,
    tokenBMint: PublicKey
  ): Promise<PublicKey> {
    const [lpMint] = await PublicKey.findProgramAddress(
      [
        Buffer.from("lp"),
        tokenAMint.toBuffer(),
        tokenBMint.toBuffer()
      ],
      programId
    );
    return lpMint;
  }

  /**
   * Swap tokens with proper method signature: swap(amountIn, minimumAmountOut)
   */
  static async solanaSwap(
    wallet: WalletAdapter,
    connection: Connection,
    amountIn: bigint,
    tokenInIsA: boolean,
    minimumAmountOut?: bigint  // Optional slippage protection
  ): Promise<string> {
    try {
      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL as SolanaDexIDL, programId, provider);

      // Fetch token mints
      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      // Get addresses
      const poolAddress = await this.getPoolAddress(programId, tokenAMintPubkey, tokenBMintPubkey);
      
      const userTokenIn = await this.getTokenAccount(connection, wallet.publicKey, 
        tokenInIsA ? tokenAMintPubkey : tokenBMintPubkey);
      const userTokenOut = await this.getTokenAccount(connection, wallet.publicKey,
        tokenInIsA ? tokenBMintPubkey : tokenAMintPubkey);
      
      const dexTokenIn = await this.getTokenAccount(connection, poolAddress,
        tokenInIsA ? tokenAMintPubkey : tokenBMintPubkey);
      const dexTokenOut = await this.getTokenAccount(connection, poolAddress,
        tokenInIsA ? tokenBMintPubkey : tokenAMintPubkey);

      if (!userTokenIn || !userTokenOut || !dexTokenIn || !dexTokenOut) {
        throw new Error("Token accounts not found. Please create associated token accounts first.");
      }

      // Use minimumAmountOut or calculate default (1% slippage)
      const minOut = minimumAmountOut !== undefined 
        ? minimumAmountOut 
        : amountIn / 100n; // Default 1% minimum if not specified

      const tx = await program.methods
        .swap(amountIn, minOut)  // ✅ CORRECT SIGNATURE: swap(amountIn, minimumAmountOut)
        .accounts({
          pool: poolAddress,
          tokenAMint: tokenAMintPubkey,
          tokenBMint: tokenBMintPubkey,
          userTokenIn: userTokenIn,
          userTokenOut: userTokenOut,
          dexTokenIn: dexTokenIn,
          dexTokenOut: dexTokenOut,
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: PublicKey.default,
        })
        .rpc();

      return tx;
    } catch (error) {
      console.error("Swap error:", error);
      throw error;
    }
  }

  /**
   * Add liquidity with sqrt() calculation for LP tokens
   */
  static async solanaAddLiquidity(
    wallet: WalletAdapter,
    connection: Connection,
    amountA: bigint,
    amountB: bigint
  ): Promise<string> {
    try {
      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL as SolanaDexIDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      const poolAddress = await this.getPoolAddress(programId, tokenAMintPubkey, tokenBMintPubkey);
      const lpMint = await this.getLpMintAddress(programId, tokenAMintPubkey, tokenBMintPubkey);
      
      const userTokenA = await this.getTokenAccount(connection, wallet.publicKey, tokenAMintPubkey);
      const userTokenB = await this.getTokenAccount(connection, wallet.publicKey, tokenBMintPubkey);
      const dexTokenA = await this.getTokenAccount(connection, poolAddress, tokenAMintPubkey);
      const dexTokenB = await this.getTokenAccount(connection, poolAddress, tokenBMintPubkey);
      const userLpToken = await this.getTokenAccount(connection, wallet.publicKey, lpMint);

      if (!userTokenA || !userTokenB || !dexTokenA || !dexTokenB || !userLpToken) {
        throw new Error("Token accounts not found.");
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
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: PublicKey.default,
        })
        .rpc();

      return tx;
    } catch (error) {
      console.error("Add liquidity error:", error);
      throw error;
    }
  }

  /**
   * Remove liquidity
   */
  static async solanaRemoveLiquidity(
    wallet: WalletAdapter,
    connection: Connection,
    lpAmount: bigint
  ): Promise<string> {
    try {
      const provider = new AnchorProvider(connection, wallet, {
        commitment: "processed",
      });

      const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
      const program = new Program(IDL as SolanaDexIDL, programId, provider);

      const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
      const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

      const poolAddress = await this.getPoolAddress(programId, tokenAMintPubkey, tokenBMintPubkey);
      const lpMint = await this.getLpMintAddress(programId, tokenAMintPubkey, tokenBMintPubkey);
      
      const userTokenA = await this.getTokenAccount(connection, wallet.publicKey, tokenAMintPubkey);
      const userTokenB = await this.getTokenAccount(connection, wallet.publicKey, tokenBMintPubkey);
      const dexTokenA = await this.getTokenAccount(connection, poolAddress, tokenAMintPubkey);
      const dexTokenB = await this.getTokenAccount(connection, poolAddress, tokenBMintPubkey);
      const userLpToken = await this.getTokenAccount(connection, wallet.publicKey, lpMint);

      if (!userTokenA || !userTokenB || !dexTokenA || !dexTokenB || !userLpToken) {
        throw new Error("Token accounts not found.");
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
          user: wallet.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: PublicKey.default,
        })
        .rpc();

      return tx;
    } catch (error) {
      console.error("Remove liquidity error:", error);
      throw error;
    }
  }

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

      const poolAddress = await this.getPoolAddress(programId, tokenAMintPubkey, tokenBMintPubkey);
      
      const ownerTokenA = await this.getTokenAccount(connection, wallet.publicKey, tokenAMintPubkey);
      const ownerTokenB = await this.getTokenAccount(connection, wallet.publicKey, tokenBMintPubkey);
      const dexTokenA = await this.getTokenAccount(connection, poolAddress, tokenAMintPubkey);
      const dexTokenB = await this.getTokenAccount(connection, poolAddress, tokenBMintPubkey);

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
}
```
<tool_call>
