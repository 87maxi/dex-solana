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
        console.error("Error fetching pool data:", err);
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

  if (isLoading) {
    return (
      <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
        <div className="flex items-center justify-between mb-6">
          <div className="h-6 w-32 bg-slate-200 rounded animate-pulse"></div>
          <div className="h-6 w-16 bg-slate-200 rounded animate-pulse"></div>
        </div>
        <div className="space-y-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 rounded animate-pulse"></div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Dashboard</h2>
          <div className="text-sm text-red-500 bg-red-50 px-3 py-1 rounded-full">{error}</div>
        </div>
      </div>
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

  return (
    <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Dashboard</h2>
        <div className="text-sm font-medium text-slate-500">
          Solana
        </div>
      </div>

      <div className="space-y-6">
        {/* Pool Reserves */}
        <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-100">
          <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">
            Pool Reserves
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Token A Reserve</div>
              <div className="font-mono text-lg font-bold text-slate-900">
                {fmt(reservesA)}
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Token B Reserve</div>
              <div className="font-mono text-lg font-bold text-slate-900">
                {fmt(reservesB)}
              </div>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Current Price</span>
              <span className="font-mono text-slate-700 font-medium">
                1 TA = {currentPrice > 0 ? currentPrice.toFixed(4) : "0.0000"} TB
              </span>
            </div>
            <div className="flex items-center justify-between text-xs mt-1">
              <span className="text-slate-500">Total LP Supply</span>
              <span className="font-mono text-slate-700 font-medium">
                {fmt(totalLpSupply)}
              </span>
            </div>
          </div>
        </div>

        {/* User Position */}
        <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-100">
          <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">
            Your Position
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Pool Share</div>
              <div className="font-mono text-lg font-bold text-teal-600">
                {userShare.toFixed(4)}%
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">LP Tokens</div>
              <div className="font-mono text-lg font-bold text-slate-900">
                {fmt(userLpBalance)}
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Token A Value</div>
              <div className="font-mono text-lg font-bold text-slate-900">
                {fmt(userBalanceA)}
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Token B Value</div>
              <div className="font-mono text-lg font-bold text-slate-900">
                {fmt(userBalanceB)}
              </div>
            </div>
          </div>
          {userShare > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200">
              <div className="w-full bg-slate-200 rounded-full h-2">
                <div
                  className="bg-teal h-2 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(userShare * 100, 100)}%` }}
                ></div>
              </div>
              <div className="text-xs text-slate-500 mt-1 text-center">
                {userShare.toFixed(2)}% of pool
              </div>
            </div>
          )}
        </div>

        {/* Accumulated Fees */}
        <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-100">
          <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-3">
            Protocol Fees
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Fees A (Accumulated)</div>
              <div className="font-mono text-lg font-bold text-orange-600">
                {fmt(protocolFeesA)}
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 mb-1">Fees B (Accumulated)</div>
              <div className="font-mono text-lg font-bold text-orange-600">
                {fmt(protocolFeesB)}
              </div>
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-500">
            Protocol fees are accumulated from swap fees and can be withdrawn by the pool authority.
          </div>
        </div>
      </div>
    </div>
  );
}
