"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAgnosticWallet } from "@/providers/AgnosticWalletProvider";
import { fmt, integerSqrt, calculateMinimumOut } from "@/lib/utils";
import { DEXService } from "@/lib/services/dex-service";
import {
  SOLANA_TOKEN_A_MINT,
  SOLANA_TOKEN_B_MINT,
} from "@/lib/config/contracts";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { IDL } from "@/lib/types/solana-dex";
import { Program, AnchorProvider } from "@coral-xyz/anchor";

interface TokenBalance {
  tokenA: bigint;
  tokenB: bigint;
  lpTokens: bigint;
}

export function AddLiquidityCard(): React.ReactNode {
  const { isConnected } = useAgnosticWallet();
  const { wallet } = useWallet();
  const { connection } = useConnection();

  const [amountA, setAmountA] = useState("");
  const [amountB, setAmountB] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  // Real balances from blockchain
  const [balances, setBalances] = useState<TokenBalance>({
    tokenA: 0n,
    tokenB: 0n,
    lpTokens: 0n,
  });

  // Pool data for liquidity calculation
  const [poolData, setPoolData] = useState({
    tokenAReserve: 0n,
    tokenBReserve: 0n,
    totalLpSupply: 0n,
    isInitialized: false,
  });

  // Liquidity estimation
  const [liquidityEstimate, setLiquidityEstimate] = useState<{
    lpTokens: bigint | undefined;
    tokenAAmount: bigint | undefined;
    tokenBAmount: bigint | undefined;
    priceRatio: number;
  }>({ lpTokens: undefined, tokenAAmount: undefined, tokenBAmount: undefined, priceRatio: 0 });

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
          isInitialized: pool.isInitialized,
        });
      } catch (err) {
        console.error("Error fetching pool data:", err);
      }
    };

    fetchPoolData();
  }, [connection, wallet]);

  // Calculate liquidity estimation
  useEffect(() => {
    const parsedAmountA = amountA
      ? BigInt(Math.round(parseFloat(amountA) * 1e6))
      : 0n;

    const parsedAmountB = amountB
      ? BigInt(Math.round(parseFloat(amountB) * 1e6))
      : 0n;

    if (parsedAmountA === 0n && parsedAmountB === 0n) {
      setLiquidityEstimate({ lpTokens: undefined, tokenAAmount: undefined, tokenBAmount: undefined, priceRatio: 0 });
      return;
    }

    let lpTokens: bigint | undefined;
    let priceRatio: number = 0;

    if (poolData.tokenAReserve === 0n || poolData.tokenBReserve === 0n) {
      // First liquidity provision - use sqrt formula
      if (parsedAmountA > 0n && parsedAmountB > 0n) {
        lpTokens = integerSqrt(parsedAmountA * parsedAmountB);
      }
    } else {
      // Subsequent liquidity - proportional to reserves
      const fromA = (parsedAmountA * poolData.totalLpSupply) / poolData.tokenAReserve;
      const fromB = (parsedAmountB * poolData.totalLpSupply) / poolData.tokenBReserve;
      lpTokens = fromA < fromB ? fromA : fromB;

      if (poolData.tokenAReserve > 0n) {
        priceRatio = Number(poolData.tokenBReserve) / Number(poolData.tokenAReserve);
      }
    }

    setLiquidityEstimate({
      lpTokens,
      tokenAAmount: parsedAmountA > 0n ? parsedAmountA : undefined,
      tokenBAmount: parsedAmountB > 0n ? parsedAmountB : undefined,
      priceRatio,
    });
  }, [amountA, amountB, poolData]);

  async function handleAddLiquidity(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Adding liquidity...");

      if (!wallet || !connection) {
        throw new Error("Solana wallet or connection not ready");
      }

      const parsedAmountA = amountA
        ? BigInt(Math.round(parseFloat(amountA) * 1e6))
        : 0n;

      const parsedAmountB = amountB
        ? BigInt(Math.round(parseFloat(amountB) * 1e6))
        : 0n;

      if (parsedAmountA === 0n && parsedAmountB === 0n) {
        throw new Error("Please enter valid amounts for both tokens");
      }

      // Check sufficient balance
      if (parsedAmountA > 0n && parsedAmountA > balances.tokenA) {
        throw new Error("Insufficient Token A balance");
      }
      if (parsedAmountB > 0n && parsedAmountB > balances.tokenB) {
        throw new Error("Insufficient Token B balance");
      }

      const txHash = await DEXService.solanaAddLiquidity(
        wallet,
        connection,
        parsedAmountA,
        parsedAmountB
      );

      setAmountA("");
      setAmountB("");
      setStatus("");
      alert(`Liquidity added successfully! Transaction: ${txHash}`);
    } catch (err) {
      console.error("Add liquidity error:", err);
      setStatus((err instanceof Error ? err.message : String(err)).slice(0, 120));
    } finally {
      setBusy(false);
    }
  }

  const isPoolInitialized = poolData.isInitialized;
  const canAddLiquidity =
    isConnected &&
    ((poolData.isInitialized &&
      ((amountA && parseFloat(amountA) > 0) || (amountB && parseFloat(amountB) > 0))) ||
      (!poolData.isInitialized && parseFloat(amountA) > 0 && parseFloat(amountB) > 0));

  return (
    <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Add Liquidity
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Provide liquidity and earn fees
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
              Token A Amount
            </span>
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Balance: <span className="font-mono text-slate-600">{fmt(balances.tokenA)}</span>
            </span>
          </div>
          <div className="relative group/input">
            <Input
              type="number"
              placeholder="0.00"
              value={amountA}
              onChange={(e) => setAmountA(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-teal" />
              <span className="text-sm font-bold text-slate-700">TA</span>
            </div>
          </div>
        </div>

        <div className="flex justify-center -my-2 relative z-10">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-4 border-white bg-teal text-white shadow-lg shadow-teal/20">
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6v6m0 0v6m0-6h6m-6 0H6"
              />
            </svg>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              Token B Amount
            </span>
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Balance: <span className="font-mono text-slate-600">{fmt(balances.tokenB)}</span>
            </span>
          </div>
          <div className="relative group/input">
            <Input
              type="number"
              placeholder="0.00"
              value={amountB}
              onChange={(e) => setAmountB(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-indigo-400" />
              <span className="text-sm font-bold text-slate-700">TB</span>
            </div>
          </div>
        </div>

        {liquidityEstimate.lpTokens !== undefined && (
          <div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">
                LP Tokens Expected
              </span>
              <span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm">
                {fmt(liquidityEstimate.lpTokens)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">
                Price Ratio
              </span>
              <span className="font-mono text-slate-600">
                {liquidityEstimate.priceRatio > 0
                  ? `1 TA = ${liquidityEstimate.priceRatio.toFixed(4)} TB`
                  : "First liquidity - sqrt formula"}
              </span>
            </div>
            {poolData.isInitialized && (
              <div className="pt-2 mt-2 border-t border-slate-100">
                <span className="text-slate-500">
                  Pool TVL: {fmt(poolData.tokenAReserve)} TA + {fmt(poolData.tokenBReserve)} TB
                </span>
              </div>
            )}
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
            onClick={() => void handleAddLiquidity()}
            disabled={
              busy ||
              !canAddLiquidity
            }
          >
            {busy ? (
              <div className="flex items-center gap-3">
                <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{status}</span>
              </div>
            ) : (
              poolData.isInitialized
                ? "Add Liquidity"
                : "Initialize Pool"
            )}
          </Button>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-slate-100 bg-slate-50/30 p-4 text-center">
            <p className="text-sm font-medium text-slate-400">
              Connect your wallet to provide liquidity
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
