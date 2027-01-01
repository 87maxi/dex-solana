"use client";

import { useState, useEffect, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAgnosticWallet } from "@/providers/AgnosticWalletProvider";
import { fmt, calculateMinimumOut, calculatePriceImpact } from "@/lib/utils";
import { DEXService } from "@/lib/services/dex-service";
import {
  SOLANA_DEX_PROGRAM_ID,
  SOLANA_TOKEN_A_MINT,
  SOLANA_TOKEN_B_MINT,
  PRICE_IMPACT_WARNING_THRESHOLD,
  PRICE_IMPACT_DANGER_THRESHOLD,
} from "@/lib/config/contracts";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { IDL } from "@/lib/types/solana-dex";
import { Program } from "@coral-xyz/anchor";
import { motion, AnimatePresence } from "framer-motion";
import { logger } from "@/lib/utils/logger";
import { calculateFeeBreakdown } from "@/lib/constants";

interface TokenBalance {
  tokenA: bigint;
  tokenB: bigint;
  lpTokens: bigint;
}

interface PoolData {
  tokenAReserve: bigint;
  tokenBReserve: bigint;
  currentPrice: number;
}

interface SwapEstimate {
  estimatedOut: bigint | undefined;
  priceImpact: number;
  fee: bigint;
}

// Token info constants
const TOKEN_INFO = {
  A: {
    mint: SOLANA_TOKEN_A_MINT,
    symbol: "TA",
    color: "bg-teal",
    textColor: "text-teal",
    lightColor: "bg-teal-50",
  },
  B: {
    mint: SOLANA_TOKEN_B_MINT,
    symbol: "TB",
    color: "bg-indigo-500",
    textColor: "text-indigo-600",
    lightColor: "bg-indigo-50",
  },
};

export function SwapCard(): React.ReactNode {
  const { isConnected } = useAgnosticWallet();
  const { wallet } = useWallet();
  const { connection } = useConnection();

  const [tokenIn, setTokenIn] = useState(0); // 0 = Token A, 1 = Token B
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  const [balances, setBalances] = useState<TokenBalance>({
    tokenA: 0n,
    tokenB: 0n,
    lpTokens: 0n,
  });

  const [poolData, setPoolData] = useState<PoolData>({
    tokenAReserve: 0n,
    tokenBReserve: 0n,
    currentPrice: 0,
  });

  const [swapEstimate, setSwapEstimate] = useState<SwapEstimate>({
    estimatedOut: undefined,
    priceImpact: 0,
    fee: 0n,
  });

  const currentTokenIn = useMemo(() => TOKEN_INFO[tokenIn === 0 ? "A" : "B"], [tokenIn]);
  const currentTokenOut = useMemo(() => TOKEN_INFO[tokenIn === 0 ? "B" : "A"], [tokenIn]);

  useEffect(() => {
    const fetchBalances = async () => {
      // SSR guard
      if (typeof window === 'undefined') return;

      if (!isConnected || !wallet?.publicKey || !connection) {
        setBalances({ tokenA: 0n, tokenB: 0n, lpTokens: 0n });
        return;
      }

      try {
        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

        const userTokenA = await DEXService.getTokenAccount(
          connection,
          wallet?.publicKey,
          tokenAMintPubkey
        );
        const userTokenB = await DEXService.getTokenAccount(
          connection,
          wallet?.publicKey,
          tokenBMintPubkey
        );

        const [lpMint] = await PublicKey.findProgramAddress(
          [Buffer.from("lp"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          new PublicKey(SOLANA_DEX_PROGRAM_ID)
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
          const result = await connection.getParsedAccountInfo(userTokenA);
          if (result.value) {
            const parsedInfo = result.value.data as { parsed: { info: { tokenAmount: { amount: string } } } };
            tokenABalance = BigInt(parsedInfo.parsed.info.tokenAmount.amount);
          }
        }

        if (userTokenB) {
          const result = await connection.getParsedAccountInfo(userTokenB);
          if (result.value) {
            const parsedInfo = result.value.data as { parsed: { info: { tokenAmount: { amount: string } } } };
            tokenBBalance = BigInt(parsedInfo.parsed.info.tokenAmount.amount);
          }
        }

        if (userLpToken) {
          const result = await connection.getParsedAccountInfo(userLpToken);
          if (result.value) {
            const parsedInfo = result.value.data as { parsed: { info: { tokenAmount: { amount: string } } } };
            lpBalance = BigInt(parsedInfo.parsed.info.tokenAmount.amount);
          }
        }

        setBalances({ tokenA: tokenABalance, tokenB: tokenBBalance, lpTokens: lpBalance });
      } catch (err) {
        logger.warn("Error fetching balances", err, "SwapCard.fetchBalances");
      }
    };

    fetchBalances();
  }, [isConnected, wallet, connection]);

  useEffect(() => {
    // SSR-safe check
    if (typeof window === 'undefined') return;

    const fetchPoolData = async () => {
      if (!connection) return;

      // Ensure wallet.publicKey exists before using
      if (!wallet?.publicKey) return;

      try {
        const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);
        const [poolAddress] = await PublicKey.findProgramAddress(
          [Buffer.from("pool"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          programId
        );

        const program = new Program(IDL, programId);
        const pool = await program.account.pool.fetch(poolAddress);

        const currentPrice =
          pool.tokenBReserve > 0n && pool.tokenAReserve > 0n
            ? Number(pool.tokenBReserve) / Number(pool.tokenAReserve)
            : 0;

        setPoolData({
          tokenAReserve: pool.tokenAReserve,
          tokenBReserve: pool.tokenBReserve,
          currentPrice,
        });
      } catch (err) {
        logger.warn("Error fetching pool data", err, "SwapCard.fetchPoolData");
      }
    };

    fetchPoolData();
  }, [connection, wallet]);

  useEffect(() => {
    if (!amount || !poolData.tokenAReserve || !poolData.tokenBReserve) {
      setSwapEstimate({ estimatedOut: undefined, priceImpact: 0, fee: 0n });
      return;
    }

    const parsedAmount = BigInt(Math.round(parseFloat(amount) * 1e6));
    if (parsedAmount === 0n) {
      setSwapEstimate({ estimatedOut: undefined, priceImpact: 0, fee: 0n });
      return;
    }

    const feeBreakdown = calculateFeeBreakdown(parsedAmount);
    const reserveIn = tokenIn === 0 ? poolData.tokenAReserve : poolData.tokenBReserve;
    const reserveOut = tokenIn === 0 ? poolData.tokenBReserve : poolData.tokenAReserve;

    const amountInAfterFee = (parsedAmount * 997n) / 1000n;
    const estimatedOut = (amountInAfterFee * reserveOut) / (reserveIn + amountInAfterFee);
    const priceImpact = calculatePriceImpact(parsedAmount, reserveIn, reserveOut, Number(TOTAL_FEE_RATE) * 10);

    setSwapEstimate({ estimatedOut, priceImpact, fee: feeBreakdown.total });
  }, [amount, poolData, tokenIn]);

  const isPriceImpactDangerous = swapEstimate.priceImpact >= PRICE_IMPACT_DANGER_THRESHOLD;
  const isPriceImpactWarning =
    swapEstimate.priceImpact >= PRICE_IMPACT_WARNING_THRESHOLD &&
    swapEstimate.priceImpact < PRICE_IMPACT_DANGER_THRESHOLD;

  async function handleSwap(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Swapping...");

      if (!wallet || !connection) {
        throw new Error("Solana wallet or connection not ready");
      }

      const parsedAmount = amount ? BigInt(Math.round(parseFloat(amount) * 1e6)) : 0n;

      if (parsedAmount === 0n) {
        throw new Error("Please enter a valid amount");
      }

      const balance = tokenIn === 0 ? balances.tokenA : balances.tokenB;
      if (parsedAmount > balance) {
        throw new Error("Insufficient balance");
      }

      const minimumAmountOut =
        swapEstimate.estimatedOut && swapEstimate.estimatedOut > 0n
          ? calculateMinimumOut(swapEstimate.estimatedOut, parseInt(slippageTolerance))
          : parsedAmount / 100n;

      const txHash = await DEXService.solanaSwap(
        wallet,
        connection,
        parsedAmount,
        tokenIn === 0,
        minimumAmountOut
      );

      setAmount("");
      setStatus("");
      alert(`Swap successful! Transaction: ${txHash}`);
    } catch (err) {
      logger.error("Swap error", err, "SwapCard.handleSwap");
      setStatus((err instanceof Error ? err.message : String(err)).slice(0, 120));
    } finally {
      setBusy(false);
    }
  }

  const parsedAmount = amount ? BigInt(Math.round(parseFloat(amount) * 1e6)) : 0n;

  return (
    <motion.div
      className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="flex items-center justify-between mb-6">
        <div>
          <motion.h2
            className="text-xl font-bold text-slate-900 tracking-tight font-heading"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            Swap
          </motion.h2>
          <motion.p
            className="text-sm text-slate-500 mt-0.5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15 }}
          >
            Trade tokens on Solana
          </motion.p>
        </div>
        <motion.div
          className="flex rounded-xl border border-slate-200 p-1 bg-slate-50/50"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
        >
          <button
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
              tokenIn === 0
                ? "bg-white text-teal shadow-sm border border-slate-100"
                : "text-slate-400 hover:text-slate-600"
            }`}
            onClick={() => {
              setTokenIn(0);
              setAmount("");
            }}
          >
            TA → TB
          </button>
          <button
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
              tokenIn === 1
                ? "bg-white text-teal shadow-sm border border-slate-100"
                : "text-slate-400 hover:text-slate-600"
            }`}
            onClick={() => {
              setTokenIn(1);
              setAmount("");
            }}
          >
            TB → TA
          </button>
        </motion.div>
      </div>

      <div className="space-y-4">
        <motion.div className="group" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 }}>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">You pay</span>
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Balance: {fmt(tokenIn === 0 ? balances.tokenA : balances.tokenB)}
            </span>
          </div>
          <div className="relative">
            <Input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-teal animate-pulse" />
              <span className="text-sm font-bold text-slate-700">{currentTokenIn.symbol}</span>
            </div>
          </div>
        </motion.div>

        <div className="flex justify-center -my-2 relative z-10">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-4 border-white bg-teal text-white shadow-lg shadow-teal/20">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>
          </div>
        </div>

        <motion.div className="group" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.55 }}>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">You receive</span>
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Balance: {fmt(tokenIn === 0 ? balances.tokenB : balances.tokenA)}
            </span>
          </div>
          <div className="relative">
            <Input
              type="number"
              placeholder="0.00"
              value={swapEstimate.estimatedOut ? fmt(swapEstimate.estimatedOut) : ""}
              disabled
              className="font-mono text-xl h-16 pr-20 bg-slate-100 border-slate-200 rounded-2xl text-slate-500 cursor-not-allowed"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm">
              <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
              <span className="text-sm font-bold text-slate-700">{currentTokenOut.symbol}</span>
            </div>
          </div>
        </motion.div>

        {swapEstimate.estimatedOut !== undefined && (
          <div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Fee (0.3%)</span>
              <span className="font-mono text-slate-600">{fmt(swapEstimate.fee)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Price Impact</span>
              <span className={`font-mono ${swapEstimate.priceImpact > 5 ? "text-red-600" : swapEstimate.priceImpact > 1 ? "text-amber-600" : "text-slate-600"}`}>
                {swapEstimate.priceImpact.toFixed(2)}%
              </span>
            </div>
          </div>
        )}

        {isPriceImpactWarning && (
          <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
            <p className="text-xs text-amber-600 font-medium">
              Price impact warning: {swapEstimate.priceImpact.toFixed(2)}%
            </p>
          </div>
        )}

        {isPriceImpactDangerous && (
          <div className="rounded-xl bg-red-50 border border-red-100 p-3">
            <p className="text-xs text-red-600 font-medium">
              High price impact: {swapEstimate.priceImpact.toFixed(2)}% - Transaction may fail
            </p>
          </div>
        )}

        {status && (
          <div className="rounded-xl bg-red-50 border border-red-100 p-3">
            <p className="text-xs text-red-600 font-medium">{status}</p>
          </div>
        )}

        <AnimatePresence>
          {isConnected ? (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ delay: 0.35 }}>
              <Button
                className="w-full h-14 rounded-2xl text-base font-bold shadow-lg transition-all active:scale-[0.98] bg-gradient-to-r from-teal to-teal-dark shadow-teal/20"
                onClick={() => void handleSwap()}
                disabled={busy || parsedAmount === 0n || parsedAmount > (tokenIn === 0 ? balances.tokenA : balances.tokenB) || !isConnected}
                whileHover={!busy ? { scale: 1.01 } : {}}
                whileTap={{ scale: 0.98 }}
              >
                {busy ? (
                  <motion.div className="flex items-center gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <motion.span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
                    <motion.span animate={{ opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.5, repeat: Infinity }}>Swapping...</motion.span>
                  </motion.div>
                ) : (
                  "Swap Tokens"
                )}
              </Button>
            </motion.div>
          ) : (
            <motion.div className="rounded-2xl border-2 border-dashed border-slate-100 bg-slate-50/30 p-4 text-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              <p className="text-sm font-medium text-slate-400">Connect your wallet to swap tokens</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export default SwapCard;
