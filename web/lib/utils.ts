// =============================================================================
// DEX Solana - Utility Functions
// =============================================================================
// Shared utility functions for the DEX application
// =============================================================================

import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { PublicKey } from "@solana/web3.js";

/**
 * Merge Tailwind classes with clsx for conditional styling
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format a bigint amount with decimals
 *
 * @param amount - Amount in smallest units (e.g., lamports, or token with 6 decimals)
 * @param decimals - Number of decimals (default: 6)
 * @returns Formatted string representation
 *
 * @example
 * fmt(1000000n) // "1.000000"
 * fmt(1234567n) // "1.234567"
 */
export function fmt(amount: bigint, decimals: number = 6): string {
  if (amount === 0n) {
    return '0.000000';
  }
  
  const amountStr = amount.toString().padStart(decimals + 1, '0');
  const integerPart = amountStr.slice(0, -decimals) || '0';
  const decimalPart = amountStr.slice(-decimals).replace(/0+$/, '');
  
  return decimalPart ? `${integerPart}.${decimalPart}` : integerPart;
}

/**
 * Calculate minimum output based on slippage tolerance
 * 
 * @param amount - Amount to calculate minimum output for
 * @param slippageBps - Slippage tolerance in basis points (100 = 1%)
 * @returns Minimum acceptable output amount
 * 
 * @example
 * calculateMinimumOut(1000000n, 50) // 995000 (0.5% slippage)
 */
export function calculateMinimumOut(amount: bigint, slippageBps: number): bigint {
  const slippageMultiplier = 10000n - BigInt(slippageBps);
  return (amount * slippageMultiplier) / 10000n;
}

/**
 * Calculate square root using Newton-Raphson method
 * 
 * @param value - Value to calculate square root of
 * @returns Integer square root
 * 
 * @example
 * integerSqrt(4) // 2
 * integerSqrt(9) // 3
 * integerSqrt(1000000) // 1000
 */
export function integerSqrt(value: bigint): bigint {
  if (value === 0n) {
    return 0n;
  }
  
  let x = value;
  let y = (x + 1n) / 2n;
  
  while (y < x) {
    x = y;
    y = (value / y + y) / 2n;
  }
  
  return x;
}

/**
 * Validate Solana address format
 * 
 * @param address - Address string to validate
 * @returns True if valid
 */
export function isValidAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Clamp value between min and max
 * 
 * @param value - Value to clamp
 * @param min - Minimum value
 * @param max - Maximum value
 * @returns Clamped value
 */
export function clamp<T extends number | bigint>(value: T, min: T, max: T): T {
  if (typeof value === 'bigint') {
    return (value < min ? min : value > max ? max : value) as T;
  }
  return (value < min ? min : value > max ? max : value) as T;
}

/**
 * Parse slippage tolerance from user input
 * 
 * @param input - User input string
 * @param defaultValue - Default value if parsing fails
 * @returns Validated slippage in basis points
 */
export function parseSlippageTolerance(input: string, defaultValue: number = 50): number {
  const value = parseFloat(input);
  if (isNaN(value) || value < 0 || value > 5000) {
    return defaultValue;
  }
  return Math.floor(value);
}

/**
 * Convert basis points to percentage
 * 
 * @param bps - Basis points (100 = 1%)
 * @returns Percentage value
 */
export function bpsToPercentage(bps: number): number {
  return bps / 100;
}

/**
 * Convert percentage to basis points
 * 
 * @param percentage - Percentage value
 * @returns Basis points (100 = 1%)
 */
export function percentageToBps(percentage: number): number {
  return Math.floor(percentage * 100);
}

/**
 * Calculate price impact for a swap
 * 
 * @param amountIn - Input amount
 * @param reserveIn - Pool reserve of input token
 * @param reserveOut - Pool reserve of output token
 * @param feeBps - Fee in basis points
 * @returns Price impact as percentage
 */
export function calculatePriceImpact(
  amountIn: bigint,
  reserveIn: bigint,
  reserveOut: bigint,
  feeBps: number = 30 // 0.3% = 30 bps
): number {
  if (reserveIn === 0n || reserveOut === 0n) {
    return 0;
  }
  
  // Calculate fee
  const amountWithFee = (amountIn * (10000n - BigInt(feeBps))) / 10000n;
  
  // Old price
  const oldPrice = Number(reserveOut) / Number(reserveIn);
  
  // New reserves after swap
  const newReserveIn = Number(reserveIn) + Number(amountWithFee);
  const newReserveOut = Number(reserveOut) - (Number(amountWithFee) * Number(reserveOut)) / newReserveIn;
  
  // New price
  const newPrice = newReserveOut / newReserveIn;
  
  // Price impact
  if (oldPrice === 0) {
    return 0;
  }
  
  return Math.abs((newPrice - oldPrice) / oldPrice) * 100;
}

/**
 * Format number with thousand separators
 * 
 * @param num - Number to format
 * @param decimals - Number of decimal places
 * @returns Formatted string
 */
export function formatNumber(num: number, decimals: number = 2): string {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
