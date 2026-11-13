import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format bigint numbers for display (converts from 1e6 units to decimal string)
 */
export function fmt(amount: bigint): string {
  if (!amount) return "0.00";
  return (Number(amount) / 1000000).toFixed(2);
}

/**
 * Format bigint numbers with decimals (for Solana tokens)
 */
export function fmtWithDecimals(amount: bigint, decimals: number = 6): string {
  if (!amount) return "0.00";
  const divisor = 10 ** decimals;
  return (Number(amount) / divisor).toFixed(2);
}

/**
 * Format protocol fees for display
 */
export function fmtFee(amount: bigint): string {
  if (!amount) return "0.00";
  // Fees are in the same unit as tokens (6 decimals)
  return fmt(amount);
}

/**
 * Calculate sqrt for LP token calculation
 */
export function integerSqrt(x: bigint): bigint {
  if (x === 0n) return 0n;
  let x0 = x;
  let x1 = (x + 1n) / 2n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x / x1 + x1) / 2n;
  }
  return x0;
}

/**
 * Calculate minimum output based on slippage tolerance
 */
export function calculateMinimumOut(amountOut: bigint, slippagePercent: string): bigint {
  const slippage = BigInt(slippagePercent);
  return (amountOut * (100n - slippage)) / 100n;
}

/**
 * Format percentage for display
 */
export function fmtPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}
