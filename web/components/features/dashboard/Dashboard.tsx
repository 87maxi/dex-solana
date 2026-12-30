"use client";

import { useState, useEffect } from "react";
import { useAgnosticWallet } from "@/providers/AgnosticWalletProvider";
import { DEXService } from "@/lib/services/dex-service";
import { fmt } from "@/lib/utils";
import { SOLANA_TOKEN_A_MINT, SOLANA_TOKEN_B_MINT } from "@/lib/config/contracts";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { IDL } from "@/lib/types/solana-dex";
import { Program, AnchorProvider } from "@coral-xyz/anchor";
import { motion, AnimatePresence } from "framer-motion";
import { ChartGráfico } from "@/components/ui/ChartGráfico";
import { Loader2Icon, TrendingUpIcon, UsersIcon, DollarSignIcon } from "lucide-react";
import { logger } from "@/lib/utils/logger";

interface TokenBalance {
  tokenA: bigint;
  tokenB: bigint;
  lpTokens: bigint;
}

export function Dashboard(): React.ReactNode {
  const { isConnected, address } = useAgnosticWallet();
  const { wallet } = useWallet();
  const { connection } = useConnection();

  const [poolData, setPoolData] = useState({
    reservesA: 0n,
    reservesB: 0n,
    totalLpSupply: 0n,
    currentPrice: 0,
    userLpBalance: 0n,
    userShare: 0,
    userBalanceA: 0n,
    userBalanceB: 0n,
    protocolFeesA: 0n,
    protocolFeesB: 0n,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);

  // Generate mock chart data
  useEffect(() => {
    if (!poolData.currentPrice) return;

    const now = Date.now();
    const dataPoints = 50;
    const points = [];

    for (let i = dataPoints; i >= 0; i--) {
      const time = new Date(now - i * 7200000); // 2 hours per point
      const volatility = 0.02;
      const change = (Math.random() - 0.5) * volatility * poolData.currentPrice;
      const close = Math.max(0.01, poolData.currentPrice + change);

      points.push({
        time: `${time.getFullYear()}-${String(time.getMonth() + 1).padStart(2, "0")}-${String(time.getDate()).padStart(2, "0")}`,
        open: close,
        high: close * (1 + Math.random() * 0.01),
        low: close * (1 - Math.random() * 0.01),
        close: close,
      });
    }

    setChartData(points);
  }, [poolData.currentPrice]);

  useEffect(() => {
    if (!isConnected || !address) {
      setIsLoading(false);
      return;
    }

    const fetchPoolData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        if (!wallet || !connection) {
          throw new Error("Solana wallet or connection not ready");
        }

        const data = await DEXService.getSolanaPoolData(wallet, connection);

        setPoolData({
          reservesA: data.reservesA,
          reservesB: data.reservesB,
          totalLpSupply: data.totalLpSupply,
          currentPrice: data.currentPrice,
          userLpBalance: data.userLpBalance,
          userShare: data.userShare,
          userBalanceA: data.userBalanceA,
          userBalanceB: data.userBalanceB,
          protocolFeesA: data.protocolFeesA,
          protocolFeesB: data.protocolFeesB,
        });
      } catch (err) {
        logger.warn("Error fetching pool data", err, "Dashboard.fetchPoolData");
        setError("Failed to fetch pool data. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchPoolData();

    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchPoolData, 30000);
    return () => clearInterval(interval);
  }, [isConnected, address, wallet, connection]);

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.4,
        ease: [0.4, 0, 0.2, 1],
      },
    },
  };

  if (isLoading) {
    return (
      <motion.div
        className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
      >
        <div className="flex items-center justify-between mb-6">
          <motion.div
            className="h-6 w-32 bg-slate-200 rounded animate-pulse"
            initial={{ width: 0 }}
            animate={{ width: "100%" }}
            transition={{ duration: 0.5 }}
          />
          <motion.div
            className="h-6 w-16 bg-slate-200 rounded animate-pulse"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.1 }}
          />
        </div>
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <motion.div
              key={i}
              className="h-20 bg-slate-100 rounded animate-pulse"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "100%" }}
              transition={{ delay: i * 0.1 }}
            />
          ))}
        </div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        className="card-glow rounded-2xl border border-red-200/80 bg-red-50/50 p-6 shadow-xl"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100">
            <span className="text-red-600 font-bold">!</span>
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-bold text-red-900">Error</h2>
            <p className="text-sm text-red-700">{error}</p>
          </div>
        </div>
      </motion.div>
    );
  }

  const {
    reservesA,
    reservesB,
    totalLpSupply,
    currentPrice,
    userLpBalance,
    userShare,
    userBalanceA,
    userBalanceB,
    protocolFeesA,
    protocolFeesB,
  } = poolData;

  const tvlA = fmt(reservesA);
  const tvlB = fmt(reservesB);

  return (
    <motion.div
      className="space-y-6"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Chart Section */}
      <motion.div variants={itemVariants}>
        <ChartGráfico data={chartData} isLoading={false} height={300} autoRefresh={true} refreshInterval={10000} />
      </motion.div>

      {/* Pool Stats */}
      <motion.div variants={itemVariants}>
        <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
          <motion.div
            className="flex items-center justify-between mb-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
          >
            <motion.h2
              className="text-xl font-bold text-slate-900 tracking-tight font-heading"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35 }}
            >
              Pool Statistics
            </motion.h2>
            <motion.div
              className="flex items-center gap-2 text-sm font-medium text-teal"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.4 }}
            >
              <TrendingUpIcon className="h-4 w-4" />
              <span>Live</span>
            </motion.div>
          </motion.div>

          <div className="grid grid-cols-2 gap-4">
            <motion.div
              className="bg-gradient-to-br from-teal-50 to-teal-10/50 rounded-xl p-4 border border-teal-100 hover:shadow-md transition-shadow"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-teal/10">
                  <UsersIcon className="h-4 w-4 text-teal" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Token A Reserve</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-slate-900"
                key={reservesA.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {tvlA}
              </motion.div>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-indigo-50 to-indigo-10/50 rounded-xl p-4 border border-indigo-100 hover:shadow-md transition-shadow"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-indigo-100">
                  <TrendingUpIcon className="h-4 w-4 text-indigo-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Token B Reserve</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-slate-900"
                key={reservesB.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {tvlB}
              </motion.div>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-slate-50 to-slate-100/50 rounded-xl p-4 border border-slate-200 hover:shadow-md transition-shadow"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-slate-100">
                  <DollarSignIcon className="h-4 w-4 text-slate-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Current Price</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-slate-900"
                key={currentPrice.toFixed(4)}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {currentPrice > 0 ? currentPrice.toFixed(4) : "0.0000"}
              </motion.div>
              <span className="text-xs text-slate-500">1 TA = {currentPrice > 0 ? currentPrice.toFixed(4) : "0.0000"} TB</span>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-amber-50 to-amber-10/50 rounded-xl p-4 border border-amber-100 hover:shadow-md transition-shadow"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-amber-100">
                  <UsersIcon className="h-4 w-4 text-amber-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Total LP Supply</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-slate-900"
                key={totalLpSupply.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {fmt(totalLpSupply)}
              </motion.div>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* User Position */}
      <motion.div variants={itemVariants}>
        <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
          <motion.h2
            className="text-xl font-bold text-slate-900 tracking-tight font-heading mb-6"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.65 }}
          >
            Your Position
          </motion.h2>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <motion.div
              className="bg-gradient-to-br from-green-50 to-green-10/50 rounded-xl p-4 border border-green-100"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-green-100">
                  <TrendingUpIcon className="h-4 w-4 text-green-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pool Share</span>
              </div>
              <motion.div
                className="text-2xl font-mono font-bold text-green-600"
                key={userShare.toFixed(4)}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {userShare.toFixed(4)}%
              </motion.div>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-purple-50 to-purple-10/50 rounded-xl p-4 border border-purple-100"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.75 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-purple-100">
                  <UsersIcon className="h-4 w-4 text-purple-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">LP Tokens</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-slate-900"
                key={userLpBalance.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {fmt(userLpBalance)}
              </motion.div>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-blue-50 to-blue-10/50 rounded-xl p-4 border border-blue-100"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-blue-100">
                  <DollarSignIcon className="h-4 w-4 text-blue-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Token A Value</span>
              </div>
              <motion.div
                className="text-lg font-mono font-bold text-slate-900"
                key={userBalanceA.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {fmt(userBalanceA)}
              </motion.div>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-pink-50 to-pink-10/50 rounded-xl p-4 border border-pink-100"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.85 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-pink-100">
                  <TrendingUpIcon className="h-4 w-4 text-pink-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Token B Value</span>
              </div>
              <motion.div
                className="text-lg font-mono font-bold text-slate-900"
                key={userBalanceB.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {fmt(userBalanceB)}
              </motion.div>
            </motion.div>
          </div>

          {userShare > 0 && (
            <motion.div
              className="bg-slate-50 rounded-xl p-4 border border-slate-200"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9 }}
            >
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-500 font-medium">Your share of the pool</span>
                <span className="font-mono text-teal font-bold">{userShare.toFixed(2)}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                <motion.div
                  className="bg-gradient-to-r from-teal to-teal-dark h-2.5 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(userShare * 100, 100)}%` }}
                  transition={{ duration: 1, delay: 0.95, ease: [0.4, 0, 0.2, 1] }}
                />
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>

      {/* Protocol Fees */}
      <motion.div variants={itemVariants}>
        <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
          <motion.h2
            className="text-xl font-bold text-slate-900 tracking-tight font-heading mb-6"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.95 }}
          >
            Protocol Fees
          </motion.h2>

          <div className="grid grid-cols-2 gap-4">
            <motion.div
              className="bg-gradient-to-br from-orange-50 to-orange-10/50 rounded-xl p-4 border border-orange-100"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-orange-100">
                  <DollarSignIcon className="h-4 w-4 text-orange-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Fees A (Accumulated)</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-orange-600"
                key={protocolFeesA.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {fmt(protocolFeesA)}
              </motion.div>
            </motion.div>

            <motion.div
              className="bg-gradient-to-br from-red-50 to-red-10/50 rounded-xl p-4 border border-red-100"
              whileHover={{ scale: 1.02 }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.05 }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="p-1.5 rounded-lg bg-red-100">
                  <DollarSignIcon className="h-4 w-4 text-red-600" />
                </div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Fees B (Accumulated)</span>
              </div>
              <motion.div
                className="text-xl font-mono font-bold text-red-600"
                key={protocolFeesB.toString()}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
              >
                {fmt(protocolFeesB)}
              </motion.div>
            </motion.div>
          </div>

          <motion.div
            className="mt-4 text-xs text-slate-500 bg-slate-50 rounded-lg p-3 border border-slate-200"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.1 }}
          >
            Protocol fees are accumulated from swap fees (0.3%) and can be withdrawn by the pool authority.
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}
