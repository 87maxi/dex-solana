"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAgnosticWallet } from "@/providers/AgnosticWalletProvider";
import { fmt, integerSqrt } from "@/lib/utils";
import { DEXService, WalletAdapter } from "@/lib/services/dex-service";
import { SOLANA_DEX_PROGRAM_ID, SOLANA_TOKEN_A_MINT, SOLANA_TOKEN_B_MINT } from "@/lib/config/contracts";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { PlusCircleIcon, TrendingUpIcon } from "lucide-react";
import { logger } from "@/lib/utils/logger";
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

  const [balances, setBalances] = useState<TokenBalance>({
    tokenA: 0n,
    tokenB: 0n,
    lpTokens: 0n,
  });

  const [poolData, setPoolData] = useState({
    tokenAReserve: 0n,
    tokenBReserve: 0n,
    totalLpSupply: 0n,
    isInitialized: false,
  });

  const [liquidityEstimate, setLiquidityEstimate] = useState<{
    lpTokens: bigint | undefined;
    tokenAAmount: bigint | undefined;
    tokenBAmount: bigint | undefined;
    priceRatio: number;
  }>({ lpTokens: undefined, tokenAAmount: undefined, tokenBAmount: undefined, priceRatio: 0 });

  useEffect(() => {
    const fetchBalances = async () => {
      // SSR-safe check - wallet.publicKey may be undefined
      if (typeof window === 'undefined') return;
      
      if (!isConnected || !wallet?.publicKey || !connection) {
        setBalances({ tokenA: 0n, tokenB: 0n, lpTokens: 0n });
        return;
      }
      try {
        const provider = new AnchorProvider(connection, wallet as unknown as WalletAdapter, {
          commitment: "processed",
        });
        const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
        // Variable used for type inference, not directly accessed
        const _program: Program<IDL> = new Program(IDL, programId, provider);

        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);

        const userTokenA = await DEXService.getTokenAccount(connection, wallet.publicKey, tokenAMintPubkey);
        const userTokenB = await DEXService.getTokenAccount(connection, wallet.publicKey, tokenBMintPubkey);
        const [lpMint] = await PublicKey.findProgramAddress(
          [Buffer.from("lp"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          programId
        );
        const userLpToken = await DEXService.getTokenAccount(connection, wallet.publicKey, lpMint);

        let tokenABalance = 0n, tokenBBalance = 0n, lpBalance = 0n;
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
        logger.warn("Error fetching balances", err, "AddLiquidityCard.fetchBalances");
      }
    };
    fetchBalances();
  }, [isConnected, wallet, connection]);

  useEffect(() => {
    // SSR-safe check
    if (typeof window === 'undefined') return;

    const fetchPoolData = async () => {
      if (!connection) return;
      try {
        const programId = new PublicKey(SOLANA_DEX_PROGRAM_ID);
        const provider = wallet?.publicKey
          ? new AnchorProvider(connection, wallet as unknown as WalletAdapter, {
              commitment: "processed",
            })
          : null;
        const program = provider ? new Program(IDL, programId, provider) : null;

        const tokenAMintPubkey = new PublicKey(SOLANA_TOKEN_A_MINT);
        const tokenBMintPubkey = new PublicKey(SOLANA_TOKEN_B_MINT);
        const [poolAddress] = await PublicKey.findProgramAddress(
          [Buffer.from("pool"), tokenAMintPubkey.toBuffer(), tokenBMintPubkey.toBuffer()],
          programId
        );

        let isInitialized = false;
        if (program) {
          const pool = await program.account.pool.fetch(poolAddress);
          isInitialized = pool.isInitialized;
        }

        setPoolData({
          tokenAReserve: 0n,
          tokenBReserve: 0n,
          totalLpSupply: 0n,
          isInitialized,
        });
      } catch (err) {
        logger.warn("Error fetching pool data", err, "AddLiquidityCard.fetchPoolData");
      }
    };
    fetchPoolData();
  }, [connection, wallet]);

  useEffect(() => {
    const parsedAmountA = amountA ? BigInt(Math.round(parseFloat(amountA) * 1e6)) : 0n;
    const parsedAmountB = amountB ? BigInt(Math.round(parseFloat(amountB) * 1e6)) : 0n;

    if (parsedAmountA === 0n && parsedAmountB === 0n) {
      setLiquidityEstimate({ lpTokens: undefined, tokenAAmount: undefined, tokenBAmount: undefined, priceRatio: 0 });
      return;
    }

    let lpTokens: bigint | undefined;
    let priceRatio: number = 0;

    if (poolData.tokenAReserve === 0n || poolData.tokenBReserve === 0n) {
      if (parsedAmountA > 0n && parsedAmountB > 0n) {
        lpTokens = integerSqrt(parsedAmountA * parsedAmountB);
      }
    } else {
      const fromA = (parsedAmountA * poolData.totalLpSupply) / poolData.tokenAReserve;
      const fromB = (parsedAmountB * poolData.totalLpSupply) / poolData.tokenBReserve;
      lpTokens = fromA < fromB ? fromA : fromB;
      if (poolData.tokenAReserve > 0n) {
        priceRatio = Number(poolData.tokenBReserve) / Number(poolData.tokenAReserve);
      }
    }

    setLiquidityEstimate({ lpTokens, tokenAAmount: parsedAmountA > 0n ? parsedAmountA : undefined, tokenBAmount: parsedAmountB > 0n ? parsedAmountB : undefined, priceRatio });
  }, [amountA, amountB, poolData]);

  async function handleAddLiquidity(): Promise<void> {
    try {
      setBusy(true);
      setStatus("Adding liquidity...");
      if (!wallet || !connection) throw new Error("Solana wallet or connection not ready");

      const parsedAmountA = amountA ? BigInt(Math.round(parseFloat(amountA) * 1e6)) : 0n;
      const parsedAmountB = amountB ? BigInt(Math.round(parseFloat(amountB) * 1e6)) : 0n;

      if (parsedAmountA === 0n && parsedAmountB === 0n) {
        throw new Error("Please enter valid amounts for both tokens");
      }
      if (parsedAmountA > 0n && parsedAmountA > balances.tokenA) throw new Error("Insufficient Token A balance");
      if (parsedAmountB > 0n && parsedAmountB > balances.tokenB) throw new Error("Insufficient Token B balance");

      const txHash = await DEXService.solanaAddLiquidity(wallet, connection, parsedAmountA, parsedAmountB);
      setAmountA("");
      setAmountB("");
      setStatus("");
      alert(`Liquidity added successfully! Transaction: ${txHash}`);
    } catch (err) {
      logger.error("Add liquidity error", err, "AddLiquidityCard.handleAddLiquidity");
      setStatus((err instanceof Error ? err.message : String(err)).slice(0, 120));
    } finally {
      setBusy(false);
    }
  }

  const canAddLiquidity = isConnected && ((poolData.isInitialized && ((amountA && parseFloat(amountA) > 0) || (amountB && parseFloat(amountB) > 0))) || (!poolData.isInitialized && parseFloat(amountA) > 0 && parseFloat(amountB) > 0));

  return (
    <motion.div
      className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="flex items-center justify-between mb-6">
        <motion.div
          className="flex flex-col"
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 }}
        >
          <motion.h2 className="text-xl font-bold text-slate-900 tracking-tight font-heading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            Add Liquidity
          </motion.h2>
          <motion.p className="text-sm text-slate-500 mt-0.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
            Provide liquidity and earn fees
          </motion.p>
        </motion.div>
        <motion.div
          className="flex items-center gap-2 text-sm font-medium text-teal"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
        >
          <TrendingUpIcon className="h-4 w-4" />
          <span>Automated</span>
        </motion.div>
      </div>

      <div className="space-y-4">
        {/* Token A Input */}
        <motion.div className="group" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 }}>
          <div className="flex items-center justify-between mb-2 px-1">
            <motion.span className="text-xs font-bold text-slate-400 uppercase tracking-widest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
              Token A Amount
            </motion.span>
            <motion.span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full" initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              Balance: <span className="font-mono text-slate-600">{fmt(balances.tokenA)}</span>
            </motion.span>
          </div>
          <motion.div className="relative group/input" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
            <Input
              type="number"
              placeholder="0.00"
              value={amountA}
              onChange={(e) => setAmountA(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <motion.div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.45 }}>
              <div className="w-2 h-2 rounded-full bg-teal animate-pulse" />
              <span className="text-sm font-bold text-slate-700">TA</span>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Plus Icon */}
        <motion.div className="flex justify-center -my-2 relative z-10" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
          <motion.div
            className="flex h-10 w-10 items-center justify-center rounded-2xl border-4 border-white bg-teal text-white shadow-lg shadow-teal/20"
            whileHover={{ scale: 1.1, rotate: 90 }}
            whileTap={{ scale: 0.9 }}
            transition={{ duration: 0.3 }}
          >
            <PlusCircleIcon className="h-5 w-5" />
          </motion.div>
        </motion.div>

        {/* Token B Input */}
        <motion.div className="group" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.55 }}>
          <div className="flex items-center justify-between mb-2 px-1">
            <motion.span className="text-xs font-bold text-slate-400 uppercase tracking-widest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
              Token B Amount
            </motion.span>
            <motion.span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full" initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }}>
              Balance: <span className="font-mono text-slate-600">{fmt(balances.tokenB)}</span>
            </motion.span>
          </div>
          <motion.div className="relative group/input" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
            <Input
              type="number"
              placeholder="0.00"
              value={amountB}
              onChange={(e) => setAmountB(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <motion.div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.75 }}>
              <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
              <span className="text-sm font-bold text-slate-700">TB</span>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Liquidity Estimate */}
        <AnimatePresence>
          {liquidityEstimate.lpTokens !== undefined && (
            <motion.div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              <motion.div className="flex items-center justify-between" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
                <span className="text-slate-500 font-medium">LP Tokens Expected</span>
                <motion.span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm" key={liquidityEstimate.lpTokens?.toString()} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 25 }}>
                  {fmt(liquidityEstimate.lpTokens)}
                </motion.span>
              </motion.div>
              <motion.div className="flex items-center justify-between" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }}>
                <span className="text-slate-500 font-medium">Price Ratio</span>
                <span className="font-mono text-slate-600">
                  {liquidityEstimate.priceRatio > 0 ? `1 TA = ${liquidityEstimate.priceRatio.toFixed(4)} TB` : "First liquidity - sqrt formula"}
                </span>
              </motion.div>
              {poolData.isInitialized && (
                <motion.div className="pt-2 mt-2 border-t border-slate-100" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
                  <span className="text-slate-500">Pool TVL: {fmt(poolData.tokenAReserve)} TA + {fmt(poolData.tokenBReserve)} TB</span>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Status */}
        <AnimatePresence>
          {status && (
            <motion.div className="rounded-xl bg-red-50 border border-red-100 p-3" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }}>
              <p className="text-xs text-red-600 font-medium">{status}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Button */}
        <AnimatePresence>
          {isConnected ? (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ delay: 0.35 }}>
              <Button
                className="w-full h-14 rounded-2xl text-base font-bold shadow-lg transition-all active:scale-[0.98] bg-gradient-to-r from-teal to-teal-dark shadow-teal/20"
                onClick={() => void handleAddLiquidity()}
                disabled={busy || !canAddLiquidity}
                whileHover={!busy ? { scale: 1.01 } : {}}
                whileTap={{ scale: 0.98 }}
              >
                {busy ? (
                  <motion.div className="flex items-center gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <motion.span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full" animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
                    <motion.span animate={{ opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.5, repeat: Infinity }}>{status}</motion.span>
                  </motion.div>
                ) : (
                  <div className="flex items-center gap-2">
                    <PlusCircleIcon className="h-5 w-5" />
                    {poolData.isInitialized ? "Add Liquidity" : "Initialize Pool"}
                  </div>
                )}
              </Button>
            </motion.div>
          ) : (
            <motion.div className="rounded-2xl border-2 border-dashed border-slate-100 bg-slate-50/30 p-4 text-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              <p className="text-sm font-medium text-slate-400">Connect your wallet to provide liquidity</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
