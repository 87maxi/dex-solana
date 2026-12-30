// =============================================================================
// DEX Solana - Constants
// =============================================================================
// Shared constants for fee calculations and program interactions
// These should match the backend (fees.rs) constants
// =============================================================================

/**
 * Fee denominator used in fee calculations
 * Matches fees.rs: FEE_DENOMINATOR = 10000
 */
export const FEE_DENOMINATOR = 10000;

/**
 * Total fee rate (0.3%)
 * Matches fees.rs: TOTAL_FEE_RATE = 30
 * 30 / 10000 = 0.003 = 0.3%
 */
export const TOTAL_FEE_RATE = 30;

/**
 * Protocol fee rate (0.1%)
 * Matches fees.rs: PROTOCOL_FEE_RATE = 10
 * 10 / 10000 = 0.001 = 0.1%
 */
export const PROTOCOL_FEE_RATE = 10;

/**
 * LP fee rate (0.2%)
 * Matches fees.rs: LP_FEE_RATE = 20
 * 20 / 10000 = 0.002 = 0.2%
 */
export const LP_FEE_RATE = 20;

/**
 * Calculate total fee from input amount
 * @param amount - Input amount in smallest units
 * @returns Total fee amount
 * @example
 * calculateTotalFee(1_000_000n) // 3_000n (0.3%)
 */
export function calculateTotalFee(amount: bigint): bigint {
  return (amount * BigInt(TOTAL_FEE_RATE)) / BigInt(FEE_DENOMINATOR);
}

/**
 * Calculate protocol fee from total fee
 * @param totalFee - Total fee amount
 * @returns Protocol fee amount
 * @example
 * calculateProtocolFee(3_000n) // 1_000n (0.1%)
 */
export function calculateProtocolFee(totalFee: bigint): bigint {
  return (totalFee * BigInt(PROTOCOL_FEE_RATE)) / BigInt(TOTAL_FEE_RATE);
}

/**
 * Calculate LP fee from total fee
 * @param totalFee - Total fee amount
 * @returns LP fee amount
 * @example
 * calculateLPFee(3_000n) // 2_000n (0.2%)
 */
export function calculateLPFee(totalFee: bigint): bigint {
  const protocolFee = calculateProtocolFee(totalFee);
  return totalFee - protocolFee;
}

/**
 * Full fee breakdown
 * @param amount - Input amount in smallest units
 * @returns Object with total, protocol, and lp fees
 * @example
 * calculateFeeBreakdown(1_000_000n)
 * // { total: 3000n, protocol: 1000n, lp: 2000n }
 */
export function calculateFeeBreakdown(amount: bigint): {
  total: bigint;
  protocol: bigint;
  lp: bigint;
} {
  const totalFee = calculateTotalFee(amount);
  const protocolFee = calculateProtocolFee(totalFee);
  const lpFee = totalFee - protocolFee;
  return { total: totalFee, protocol: protocolFee, lp: lpFee };
}

/**
 * Calculate minimum output based on slippage tolerance
 * @param amount - Output amount to protect
 * @param slippageBps - Slippage tolerance in basis points (100 = 1%)
 * @returns Minimum acceptable output amount
 * @example
 * calculateMinimumOut(1000000n, 50) // 995000n (0.5% slippage)
 */
export function calculateMinimumOut(amount: bigint, slippageBps: number): bigint {
  const slippageMultiplier = 10000n - BigInt(slippageBps);
  return (amount * slippageMultiplier) / 10000n;
}

/**
 * Calculate swap output using constant product formula with fees
 * @param reserveIn - Pool reserve of input token
 * @param reserveOut - Pool reserve of output token
 * @param amountIn - Input amount in smallest units
 * @param feeBps - Fee in basis points (default: 30 = 0.3%)
 * @returns Amount out after fees
 * @example
 * calculateSwapOutput(1000000000n, 2000000000n, 100000000n)
 * // Returns output with 0.3% fee applied
 */
export function calculateSwapOutput(
  reserveIn: bigint,
  reserveOut: bigint,
  amountIn: bigint,
  feeBps: number = TOTAL_FEE_RATE * 10 // Convert to same precision
): bigint {
  // Calculate fee in basis points (0.3% = 30 bps)
  const feeNumerator = 10000n - BigInt(feeBps);
  
  // Apply fee
  const amountInAfterFee = (amountIn * feeNumerator) / 10000n;
  
  // Constant product formula: amountOut = (amountIn * reserveOut) / (reserveIn + amountIn)
  const numerator = amountInAfterFee * reserveOut;
  const denominator = reserveIn + amountInAfterFee;
  
  return numerator / denominator;
}

/**
 * Calculate price impact
 * @param amountIn - Input amount
 * @param reserveIn - Pool reserve of input token
 * @param reserveOut - Pool reserve of output token
 * @param feeBps - Fee in basis points
 * @returns Price impact percentage
 */
export function calculatePriceImpact(
  amountIn: bigint,
  reserveIn: bigint,
  reserveOut: bigint,
  feeBps: number = TOTAL_FEE_RATE * 10
): number {
  if (reserveIn === 0n || reserveOut === 0n) {
    return 0;
  }

  // Calculate amount after fee
  const amountWithFee = (amountIn * (10000n - BigInt(feeBps))) / 10000n;

  // Old price (before swap)
  const oldPrice = Number(reserveOut) / Number(reserveIn);

  // New reserves after swap
  const newReserveIn = Number(reserveIn) + Number(amountWithFee);
  const amountOut = (amountWithFee * Number(reserveOut)) / newReserveIn;
  const newReserveOut = Number(reserveOut) - amountOut;

  // New price (after swap)
  const newPrice = newReserveOut / newReserveIn;

  // Price impact percentage
  if (oldPrice === 0) {
    return 0;
  }

  return Math.abs((newPrice - oldPrice) / oldPrice) * 100;
}
