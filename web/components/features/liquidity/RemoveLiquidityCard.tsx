"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAgnosticWallet } from "@/providers/AgnosticWalletProvider";
import { fmt } from "@/lib/utils";
import { DEXService } from "@/lib/services/dex-service";
import { SOLANA_TOKEN_A_MINT, SOLANA_TOKEN_B_MINT } from "@/lib/config/contracts";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { IDL } from "@/lib/types/solana-dex";
import { Program, AnchorProvider } from "@coral-xyz/anchor";

interface TokenBalance {
  tokenA: bigint;
  tokenB: bigint;
  lpTokens: bigint;
}

export function RemoveLiquidityCard(): React.ReactNode {
  const { isConnected } = useAgnosticWallet();
  const { wallet } = useWallet();
  const { connection } = useConnection();

  const [lpAmount, setLpAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  // Real balances from blockchain
  const [balances, setBalances] = useState<TokenBalance>({
    tokenA: 0n,
    tokenB: 0n,
    lpTokens: 0n,
  });

  // Pool data
  const [poolData, setPoolData] = useState({
    tokenAReserve: 0n,
    tokenBReserve: 0n,
    totalLpSupply: 0n,
  });

  // Liquidity removal estimation
  const [removalEstimate, setRemovalEstimate] = useState<{
    tokenA: bigint | undefined;
    tokenB: bigint | undefined;
  }>({ tokenA: undefined, tokenB: undefined });

  // Fetch token balances
  useEffect(() => {
    const fetchBalances = async () => {
      if (!isConnected || !wallet || !connection) {
        setBalances({ tokenA: 0n, tokenB: 0n, lpTokens: 0n });
        return;
      }

      try {
        const provider = new AnchorProvider(connection, wallet, {
          commitment: "processed",
        });

        const programId = new PublicKey("6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf");
        const program = new Program(IDL, programId, provider);

        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

        const userTokenA = await DEXService.getTokenAccount(
          connection,
          wallet.publicKey,
          tokenAMintPubkey
        );
        const userTokenB = await DEXService.getTokenAccount(
          connection,
          wallet.publicKey,
          tokenBMintPubkey
        );

        const [lpMint] = await PublicKey.findProgramAddress(
          [Buffer.from("lp"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          programId
        );

        const userLpToken = await DEXService.getTokenAccount(
          connection,
          wallet.publicKey,
          lpMint
        );

        let tokenABalance = 0n;
        let tokenBBalance = 0n;
        let lpBalance = 0n;

        if (userTokenA) {
          const tokenAAccount = await connection.getParsedAccountInfo(userTokenA) as any;
          tokenABalance = BigInt(tokenAAccount.value.data.parsed.info.tokenAmount.amount);
        }

        if (userTokenB) {
          const tokenBAccount = await connection.getParsedAccountInfo(userTokenB) as any;
          tokenBBalance = BigInt(tokenBAccount.value.data.parsed.info.tokenAmount.amount);
        }

        if (userLpToken) {
          const lpAccount = await connection.getParsedAccountInfo(userLpToken) as any;
          lpBalance = BigInt(lpAccount.value.data.parsed.info.tokenAmount.amount);
        }

        setBalances({ tokenA: tokenABalance, tokenB: tokenBBalance, lpTokens: lpBalance });
      } catch (err) {
        console.error("Error fetching balances:", err);
      }
    };

    fetchBalances();
  }, [isConnected, wallet, connection]);

  // Fetch pool data
  useEffect(() => {
    const fetchPoolData = async () => {
      if (!connection) return;

      try {
        const provider = new AnchorProvider(connection, wallet || {} as any, {
          commitment: "processed",
        });

        const programId = new PublicKey("6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf");
        const program = new Program(IDL, programId, provider);

        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

        const [poolAddress] = await PublicKey.findProgramAddress(
          [Buffer.from("pool"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          programId
        );

        const pool = await program.account.pool.fetch(poolAddress);

        setPoolData({
          tokenAReserve: pool.tokenAReserve,
          tokenBReserve: pool.tokenBReserve,
          totalLpSupply: pool.totalLpSupply,
        });
      } catch (err) {
        console.error("Error fetching pool data:", err);
      }
    };

    fetchPoolData();
  }, [connection, wallet]);

  // Calculate removal estimation
  useEffect(() => {
    const parsedLpAmount = lpAmount
      ? BigInt(Math.round(parseFloat(lpAmount) * 1e6))
      : 0n;

    if (parsedLpAmount === 0n || poolData.totalLpSupply === 0n) {
      setRemovalEstimate({ tokenA: undefined, tokenB: undefined });
      return;
    }

    const tokenA = (poolData.tokenAReserve * parsedLpAmount) / poolData.totalLpSupply;
    const tokenB = (poolData.tokenBReserve * parsedLpAmount) / poolData.totalLpSupply;

    setRemovalEstimate({ tokenA, tokenB });
  }, [lpAmount, poolData]);

  async function handleRemoveLiquidity(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Removing liquidity...");

      if (!wallet || !connection) {
        throw new Error("Solana wallet or connection not ready");
      }

      const parsedLpAmount = lpAmount
        ? BigInt(Math.round(parseFloat(lpAmount) * 1e6))
        : 0n;

      if (parsedLpAmount === 0n) {
        throw new Error("Please enter a valid LP token amount");
      }

      // Check sufficient LP balance
      if (parsedLpAmount > balances.lpTokens) {
        throw new Error("Insufficient LP token balance");
      }

      const txHash = await DEXService.solanaRemoveLiquidity(
        wallet,
        connection,
        parsedLpAmount
      );

      setLpAmount("");
      setStatus("");
      alert(`Liquidity removed successfully! Transaction: ${txHash}`);
    } catch (err) {
      console.error("Remove liquidity error:", err);
      setStatus((err instanceof Error ? err.message : String(err)).slice(0, 120));
    } finally {
      setBusy(false);
    }
  }

  const canRemoveLiquidity =
    isConnected &&
    parseFloat(lpAmount) > 0 &&
    balances.lpTokens > 0n &&
    BigInt(Math.round(parseFloat(lpAmount) * 1e6)) <= balances.lpTokens;

  return (
    <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Remove Liquidity
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Withdraw your liquidity and collect fees
          </p>
        </div>
        <div className="text-sm font-medium text-slate-500">
          Solana
        </div>
      </div>

      <div className="space-y-4">
        <div className="group">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              LP Token Amount
            </span>
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Balance: <span className="font-mono text-slate-600">{fmt(balances.lpTokens)}</span>
            </span>
          </div>
          <div className="relative group/input">
            <Input
              type="number"
              placeholder="0.00"
              value={lpAmount}
              onChange={(e) => setLpAmount(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-purple-400" />
              <span className="text-sm font-bold text-slate-700">LP</span>
            </div>
          </div>
        </div>

        {removalEstimate.tokenA !== undefined && removalEstimate.tokenB !== undefined && (
          <div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">
                Token A Expected
              </span>
              <span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm">
                {fmt(removalEstimate.tokenA)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">
                Token B Expected
              </span>
              <span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm">
                {fmt(removalEstimate.tokenB)}
              </span>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100">
              <span className="text-slate-500">
                Your Position: {fmt(balances.lpTokens)} LP Tokens (
                {poolData.totalLpSupply > 0n
                  ? `${((Number(balances.lpTokens) / Number(poolData.totalLpSupply)) * 100).toFixed(2)}%`
                  : "0%"} share)
              </span>
            </div>
          </div>
        )}

        {status && (
          <div className="rounded-xl bg-red-50 border border-red-100 p-3">
            <p className="text-xs text-red-600 font-medium">
              {status}
            </p>
          </div>
        )}

        {isConnected ? (
          <Button
            className="w-full h-14 rounded-2xl text-base font-bold shadow-lg transition-all active:scale-[0.98] bg-gradient-to-r from-teal to-teal-dark shadow-teal/20"
            onClick={() => void handleRemoveLiquidity()}
            disabled={
              busy ||
              !canRemoveLiquidity
            }
          >
            {busy ? (
              <div className="flex items-center gap-3">
                <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{status}</span>
              </div>
            ) : (
              "Remove Liquidity"
            )}
          </Button>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-slate-100 bg-slate-50/30 p-4 text-center">
            <p className="text-sm font-medium text-slate-400">
              Connect your wallet to remove liquidity
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
