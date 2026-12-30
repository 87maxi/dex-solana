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
  DEFAULT_SLIPPAGE_BPS,
  PRICE_IMPACT_WARNING_THRESHOLD,
  PRICE_IMPACT_DANGER_THRESHOLD,
} from "@/lib/config/contracts";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { IDL } from "@/lib/types/solana-dex";
import { Program, AnchorProvider, type Wallet as AnchorWallet } from "@coral-xyz/anchor";
import { motion, AnimatePresence } from "framer-motion";
import { logger } from "@/lib/utils/logger";
import { calculateFeeBreakdown, FEE_DENOMINATOR, TOTAL_FEE_RATE } from "@/lib/constants";

interface TokenBalance {
  tokenA: bigint;
  tokenB: bigint;
  lpTokens: bigint;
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
  const [slippageTolerance, setSlippageTolerance] = useState(
    String(DEFAULT_SLIPPAGE_BPS)
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  // Real balances from blockchain
  const [balances, setBalances] = useState<TokenBalance>({
    tokenA: 0n,
    tokenB: 0n,
    lpTokens: 0n,
  });

  // Pool data for swap calculation
  const [poolData, setPoolData] = useState({
    tokenAReserve: 0n,
    tokenBReserve: 0n,
    currentPrice: 0,
  });

  // Swap estimation
  const [swapEstimate, setSwapEstimate] = useState<{
    estimatedOut: bigint | undefined;
    priceImpact: number;
    fee: bigint;
  }>({ estimatedOut: undefined, priceImpact: 0, fee: 0n });

  // Token info derived from tokenIn state
  const currentTokenIn = useMemo(() => TOKEN_INFO[tokenIn === 0 ? "A" : "B"], [tokenIn]);
  const currentTokenOut = useMemo(() => TOKEN_INFO[tokenIn === 0 ? "B" : "A"], [tokenIn]);

  // Fetch token balances
  useEffect(() => {
    const fetchBalances = async () => {
      if (!isConnected || !wallet || !connection) {
        setBalances({ tokenA: 0n, tokenB: 0n, lpTokens: 0n });
        return;
      }

      try {
        const provider = new AnchorProvider(
          connection,
          wallet as unknown as AnchorWallet,
          { commitment: "processed" }
        );

        const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
        const program = new Program(IDL, programId, provider);

        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

        // Get user token balances
        const userTokenA = await DEXService.getTokenAccount(
          connection,
          (wallet as any).publicKey,
          tokenAMintPubkey
        );
        const userTokenB = await DEXService.getTokenAccount(
          connection,
          (wallet as any).publicKey,
          tokenBMintPubkey
        );

        // Get LP mint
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
        logger.warn("Error fetching balances", err, "SwapCard.fetchBalances");
      }
    };

    fetchBalances();
  }, [isConnected, wallet, connection]);

  // Fetch pool data
  useEffect(() => {
    const fetchPoolData = async () => {
      if (!connection) return;

      try {
        const provider = new AnchorProvider(
          connection,
          (wallet || {}) as unknown as AnchorWallet,
          { commitment: "processed" }
        );

        const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
        const program = new Program(IDL, programId, provider);

        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);
        const [poolAddress] = await PublicKey.findProgramAddress(
          [Buffer.from("pool"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          programId
        );

        const pool = await (program as any).account.pool.fetch(poolAddress);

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

  // Calculate swap estimate when amount changes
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

    // Use unified fee calculation from constants (matches fees.rs)
    const feeBreakdown = calculateFeeBreakdown(parsedAmount);
    
    // Calculate amount out from pool reserves
    const reserveIn = tokenIn === 0 ? poolData.tokenAReserve : poolData.tokenBReserve;
    const reserveOut = tokenIn === 0 ? poolData.tokenBReserve : poolData.tokenAReserve;

    // Apply fee (997/1000 = 0.3% fee)
    const amountInAfterFee = (parsedAmount * 997n) / 1000n;
    const estimatedOut = (amountInAfterFee * reserveOut) / (reserveIn + amountInAfterFee);

    // Calculate price impact
    const priceImpact = calculatePriceImpact(parsedAmount, reserveIn, reserveOut, Number(TOTAL_FEE_RATE) * 10);

    setSwapEstimate({ estimatedOut, priceImpact, fee: feeBreakdown.total });
  }, [amount, poolData, tokenIn]);

  // Check if price impact is dangerous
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

      const parsedAmount = amount
        ? BigInt(Math.round(parseFloat(amount) * 1e6))
        : 0n;

      if (parsedAmount === 0n) {
        throw new Error("Please enter a valid amount");
      }

      // Check sufficient balance
      const balance = tokenIn === 0 ? balances.tokenA : balances.tokenB;
      if (parsedAmount > balance) {
        throw new Error("Insufficient balance");
      }

      // Calculate minimum amount out based on slippage
      const minimumAmountOut =
        swapEstimate.estimatedOut && swapEstimate.estimatedOut > 0n
          ? calculateMinimumOut(swapEstimate.estimatedOut, parseInt(slippageTolerance))
          : parsedAmount / 100n; // Fallback: 1% of input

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

  // Animation variants
  const tokenButtonVariants = {
    active: {
      backgroundColor: "oklch(var(--background))",
      color: "oklch(var(--teal))",
      boxShadow: "0 0 0 1px oklch(var(--border-strong))",
    },
    inactive: {
      backgroundColor: "transparent",
      color: "oklch(var(--muted-foreground))",
      boxShadow: "none",
    },
  };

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
          <AnimatePresence mode="popLayout">
            <motion.button
              key="A"
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
                tokenIn === 0
                  ? "bg-white text-teal shadow-sm border border-slate-100"
                  : "text-slate-400 hover:text-slate-600"
              }`}
              onClick={() => {
                setTokenIn(0);
                setAmount("");
              }}
              variants={tokenButtonVariants}
              animate={tokenIn === 0 ? "active" : "inactive"}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              TA → TB
            </motion.button>
            <motion.button
              key="B"
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
                tokenIn === 1
                  ? "bg-white text-teal shadow-sm border border-slate-100"
                  : "text-slate-400 hover:text-slate-600"
              }`}
              onClick={() => {
                setTokenIn(1);
                setAmount("");
              }}
              variants={tokenButtonVariants}
              animate={tokenIn === 1 ? "active" : "inactive"}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              TB → TA
            </motion.button>
          </AnimatePresence>
        </motion.div>
      </div>

      <div className="space-y-4">
        {/* Pay Section */}
        <motion.div
          className="group"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.25 }}
        >
          <div className="flex items-center justify-between mb-2 px-1">
            <motion.span
              className="text-xs font-bold text-slate-400 uppercase tracking-widest"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
            >
              You pay
            </motion.span>
            <motion.span
              className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full"
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
            >
              Balance:{" "}
              <span className="font-mono text-slate-600">
                {tokenIn === 0 ? fmt(balances.tokenA) : fmt(balances.tokenB)}
              </span>
            </motion.span>
          </div>
          <motion.div
            className="relative group/input"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <Input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <motion.div
              className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm"
              key={`token-badge-${tokenIn}`}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <motion.div
                className={`w-2 h-2 rounded-full ${currentTokenIn.color}`}
                animate={{
                  scale: [1, 1.2, 1],
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <span className="text-sm font-bold text-slate-700">
                {currentTokenIn.symbol}
              </span>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Swap Button */}
        <motion.div
          className="flex justify-center -my-2 relative z-10"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
        >
          <motion.button
            className="flex h-10 w-10 items-center justify-center rounded-2xl border-4 border-white bg-teal text-white shadow-lg shadow-teal/20 hover:scale-110 transition-transform active:scale-95"
            onClick={() => setTokenIn(tokenIn === 0 ? 1 : 0)}
            whileHover={{ scale: 1.1, rotate: 180 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.3 }}
          >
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
                d="M19 14l-7 7m0 0l-7-7m7 7V3"
              />
            </svg>
          </motion.button>
        </motion.div>

        {/* Receive Section */}
        <motion.div
          className="group"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.5 }}
        >
          <div className="flex items-center justify-between mb-2 px-1">
            <motion.span
              className="text-xs font-bold text-slate-400 uppercase tracking-widest"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.55 }}
            >
              You receive
            </motion.span>
          </div>
          <motion.div
            className="relative"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
          >
            <div className="font-mono text-xl h-16 flex items-center px-4 bg-teal-50/40 border border-teal-100/50 rounded-2xl text-slate-700">
              <AnimatePresence mode="wait">
                <motion.span
                  key={`amount-${swapEstimate.estimatedOut}`}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.2 }}
                >
                  {swapEstimate.estimatedOut
                    ? fmt(swapEstimate.estimatedOut)
                    : "0.00"}
                </motion.span>
              </AnimatePresence>
            </div>
            <motion.div
              className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm text-teal"
              key={`token-badge-out-${tokenIn}`}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            >
              <motion.div
                className={`w-2 h-2 rounded-full ${currentTokenOut.color}`}
                animate={{
                  scale: [1, 1.2, 1],
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <span className="text-sm font-bold">
                {currentTokenOut.symbol}
              </span>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Swap Details */}
        <AnimatePresence>
          {swapEstimate.estimatedOut !== undefined && (
            <motion.div
              className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
            >
              {/* Network Fee */}
              <motion.div
                className="flex items-center justify-between"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 }}
              >
                <span className="text-slate-500 font-medium">Network Fee</span>
                <span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm">
                  ~0.001 SOL
                </span>
              </motion.div>

              {/* Exchange Rate */}
              <motion.div
                className="flex items-center justify-between"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 }}
              >
                <span className="text-slate-500 font-medium">Exchange Rate</span>
                <span className="font-mono text-slate-600">
                  1 {currentTokenIn.symbol} ={" "}
                  {poolData.currentPrice > 0
                    ? (1 / poolData.currentPrice).toFixed(4)
                    : "0.0000"}{" "}
                  {currentTokenOut.symbol}
                </span>
              </motion.div>

              {/* Slippage */}
              <motion.div
                className="flex items-center justify-between"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 }}
              >
                <span className="text-slate-500 font-medium">Slippage Tolerance</span>
                <div className="flex items-center gap-2">
                  <motion.select
                    value={slippageTolerance}
                    onChange={(e) => setSlippageTolerance(e.target.value)}
                    className="text-teal font-bold uppercase tracking-tight bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm text-xs"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <option value="10">0.1%</option>
                    <option value="50">0.5%</option>
                    <option value="100">1.0%</option>
                    <option value="200">2.0%</option>
                  </motion.select>
                </div>
              </motion.div>

              {/* Price Impact */}
              <motion.div
                className="flex items-center justify-between"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 }}
              >
                <span className="text-slate-500 font-medium">Price Impact</span>
                <motion.span
                  className={`font-mono ${
                    isPriceImpactDangerous
                      ? "text-red-600 font-bold"
                      : isPriceImpactWarning
                      ? "text-orange-600"
                      : "text-teal"
                  }`}
                  animate={
                    isPriceImpactDangerous
                      ? { boxShadow: ["0 0 0 0px rgba(220, 38, 38, 0.2)", "0 0 0 4px rgba(220, 38, 38, 0.1)"] }
                      : isPriceImpactWarning
                      ? { boxShadow: ["0 0 0 0px rgba(234, 179, 8, 0.2)", "0 0 0 4px rgba(234, 179, 8, 0.1)"] }
                      : {}
                  }
                  transition={{ duration: 0.5 }}
                >
                  {swapEstimate.priceImpact.toFixed(2)}%
                </motion.span>
              </motion.div>

              {/* Minimum Received */}
              <motion.div
                className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
              >
                <span className="text-slate-500 font-medium">Minimum Received</span>
                <motion.span
                  className="font-mono text-slate-600 text-teal"
                  key={`min-received-${swapEstimate.estimatedOut}`}
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                >
                  {swapEstimate.estimatedOut
                    ? fmt(calculateMinimumOut(swapEstimate.estimatedOut, parseInt(slippageTolerance)))
                    : "0.00"}
                </motion.span>
              </motion.div>

              {/* Warnings */}
              <AnimatePresence>
                {isPriceImpactWarning && (
                  <motion.div
                    className="pt-2 mt-2 border-t border-slate-100"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                  >
                    <span className="text-orange-600">
                      ⚠️ High price impact detected. Consider splitting the trade.
                    </span>
                  </motion.div>
                )}
                {isPriceImpactDangerous && (
                  <motion.div
                    className="pt-2 mt-2 border-t border-slate-100"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                  >
                    <span className="text-red-600 font-bold">
                      ⚠️ Very high price impact. Transaction may fail or be unfavorable.
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Status Message */}
        <AnimatePresence>
          {status && (
            <motion.div
              className="rounded-xl bg-red-50 border border-red-100 p-3"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <p className="text-xs text-red-600 font-medium">{status}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Button */}
        <AnimatePresence>
          {isConnected ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ delay: 0.35 }}
            >
              <Button
                className="w-full h-14 rounded-2xl text-base font-bold shadow-lg transition-all active:scale-[0.98] bg-gradient-to-r from-teal to-teal-dark shadow-teal/20"
                onClick={() => void handleSwap()}
                disabled={
                  busy ||
                  swapEstimate.estimatedOut === undefined ||
                  parsedAmount <= 0n ||
                  isPriceImpactDangerous
                }
                whileHover={!busy && !isPriceImpactDangerous ? { scale: 1.01 } : {}}
                whileTap={{ scale: 0.98 }}
              >
                {busy ? (
                  <motion.div
                    className="flex items-center gap-3"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                  >
                    <motion.span
                      className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full"
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    />
                    <motion.span animate={{ opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.5, repeat: Infinity }}>
                      {status}
                    </motion.span>
                  </motion.div>
                ) : (
                  "Swap"
                )}
              </Button>
            </motion.div>
          ) : (
            <motion.div
              className="rounded-2xl border-2 border-dashed border-slate-100 bg-slate-50/30 p-4 text-center"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
            >
              <p className="text-sm font-medium text-slate-400">
                Connect your wallet to start trading
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
