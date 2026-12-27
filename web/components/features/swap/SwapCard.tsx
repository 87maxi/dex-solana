"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAgnosticWallet } from "@/providers/AgnosticWalletProvider";
import { fmt, calculateMinimumOut, calculatePriceImpact } from "@/lib/utils";
import { DEXService } from "@/lib/services/dex-service";
import {
  SOLANA_TOKEN_A_MINT,
  SOLANA_TOKEN_B_MINT,
  DEFAULT_SLIPPAGE_BPS,
  PRICE_IMPACT_WARNING_THRESHOLD,
  PRICE_IMPACT_DANGER_THRESHOLD,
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

        // Get user token balances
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
        console.error("Error fetching pool data:", err);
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

    // Calculate amount out from pool reserves
    const reserveIn = tokenIn === 0 ? poolData.tokenAReserve : poolData.tokenBReserve;
    const reserveOut = tokenIn === 0 ? poolData.tokenBReserve : poolData.tokenAReserve;

    // Apply 0.3% fee (997/1000)
    const amountInAfterFee = (parsedAmount * 997n) / 1000n;
    const estimatedOut = (amountInAfterFee * reserveOut) / (reserveIn + amountInAfterFee);

    // Calculate price impact
    const priceImpact = calculatePriceImpact(parsedAmount, reserveIn, reserveOut, 30);

    // Calculate fee
    const fee = (parsedAmount * 3n) / 1000n;

    setSwapEstimate({ estimatedOut, priceImpact, fee });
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
      console.error("Swap error:", err);
      setStatus((err instanceof Error ? err.message : String(err)).slice(0, 120));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-glow rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Swap</h2>
          <p className="text-sm text-slate-500 mt-0.5">Trade tokens on Solana</p>
        </div>
        <div className="flex rounded-xl border border-slate-200 p-1 bg-slate-50/50">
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
        </div>
      </div>

      <div className="space-y-4">
        <div className="group">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              You pay
            </span>
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Balance:{" "}
              <span className="font-mono text-slate-600">
                {tokenIn === 0 ? fmt(balances.tokenA) : fmt(balances.tokenB)}
              </span>
            </span>
          </div>
          <div className="relative group/input">
            <Input
              type="number"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-mono text-xl h-16 pr-20 bg-slate-50 border-slate-100 rounded-2xl focus:bg-white focus:ring-4 focus:ring-teal/5 focus:border-teal/30 transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm">
              <div className={`w-2 h-2 rounded-full ${tokenIn === 0 ? "bg-teal" : "bg-indigo-400"}`} />
              <span className="text-sm font-bold text-slate-700">
                {tokenIn === 0 ? "TA" : "TB"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-center -my-2 relative z-10">
          <button
            className="flex h-10 w-10 items-center justify-center rounded-2xl border-4 border-white bg-teal text-white shadow-lg shadow-teal/20 hover:scale-110 transition-transform active:scale-95"
            onClick={() => setTokenIn(tokenIn === 0 ? 1 : 0)}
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
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              You receive
            </span>
          </div>
          <div className="relative">
            <div className="font-mono text-xl h-16 flex items-center px-4 bg-teal-50/40 border border-teal-100/50 rounded-2xl text-slate-700">
              {swapEstimate.estimatedOut
                ? fmt(swapEstimate.estimatedOut)
                : "0.00"}
            </div>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-sm text-teal">
              <div className={`w-2 h-2 rounded-full ${tokenIn === 1 ? "bg-teal" : "bg-indigo-400"}`} />
              <span className="text-sm font-bold">
                {tokenIn === 0 ? "TB" : "TA"}
              </span>
            </div>
          </div>
        </div>

        {swapEstimate.estimatedOut !== undefined && (
          <div className="rounded-2xl bg-slate-50/80 p-4 space-y-2 text-xs border border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Network Fee</span>
              <span className="font-mono text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm">
                ~0.001 SOL
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Exchange Rate</span>
              <span className="font-mono text-slate-600">
                1 {tokenIn === 0 ? "TA" : "TB"} ={" "}
                {poolData.currentPrice > 0
                  ? (1 / poolData.currentPrice).toFixed(4)
                  : "0.0000"}{" "}
                {tokenIn === 0 ? "TB" : "TA"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Slippage Tolerance</span>
              <div className="flex items-center gap-2">
                <select
                  value={slippageTolerance}
                  onChange={(e) => setSlippageTolerance(e.target.value)}
                  className="text-teal font-bold uppercase tracking-tight bg-white px-2 py-0.5 rounded-md border border-slate-100 shadow-sm text-xs"
                >
                  <option value="10">0.1%</option>
                  <option value="50">0.5%</option>
                  <option value="100">1.0%</option>
                  <option value="200">2.0%</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Price Impact</span>
              <span
                className={`font-mono ${
                  isPriceImpactDangerous
                    ? "text-red-600 font-bold"
                    : isPriceImpactWarning
                    ? "text-orange-600"
                    : "text-teal"
                }`}
              >
                {swapEstimate.priceImpact.toFixed(2)}%
              </span>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-slate-500 font-medium">Minimum Received</span>
              <span className="font-mono text-slate-600 text-teal">
                {swapEstimate.estimatedOut
                  ? fmt(calculateMinimumOut(swapEstimate.estimatedOut, parseInt(slippageTolerance)))
                  : "0.00"}
              </span>
            </div>
            {isPriceImpactWarning && (
              <div className="pt-2 mt-2 border-t border-slate-100">
                <span className="text-orange-600">
                  ⚠️ High price impact detected. Consider splitting the trade.
                </span>
              </div>
            )}
            {isPriceImpactDangerous && (
              <div className="pt-2 mt-2 border-t border-slate-100">
                <span className="text-red-600 font-bold">
                  ⚠️ Very high price impact. Transaction may fail or be unfavorable.
                </span>
              </div>
            )}
          </div>
        )}

        {status && (
          <div className="rounded-xl bg-red-50 border border-red-100 p-3">
            <p className="text-xs text-red-600 font-medium">{status}</p>
          </div>
        )}

        {isConnected ? (
          <Button
            className="w-full h-14 rounded-2xl text-base font-bold shadow-lg transition-all active:scale-[0.98] bg-gradient-to-r from-teal to-teal-dark shadow-teal/20"
            onClick={() => void handleSwap()}
            disabled={
              busy ||
              swapEstimate.estimatedOut === undefined ||
              parsedAmount <= 0n ||
              isPriceImpactDangerous
            }
          >
            {busy ? (
              <div className="flex items-center gap-3">
                <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{status}</span>
              </div>
            ) : (
              "Swap"
            )}
          </Button>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-slate-100 bg-slate-50/30 p-4 text-center">
            <p className="text-sm font-medium text-slate-400">
              Connect your wallet to start trading
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
