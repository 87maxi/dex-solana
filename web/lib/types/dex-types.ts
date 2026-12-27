// =============================================================================
// DEX Solana - TypeScript Types
// =============================================================================
// Unified type definitions for the DEX program
// These should match the Anchor IDL generated from the program
// =============================================================================

import { PublicKey } from '@solana/web3.js';

// =============================================================================
// Pool Account Type
// =============================================================================

/**
 * Pool account structure
 * 
 * This represents the main state account for a liquidity pool.
 * The pool is a PDA derived from: [b"pool", token_a_mint, token_b_mint]
 */
export interface Pool {
  /** Token A mint address */
  tokenA: PublicKey;
  
  /** Token B mint address */
  tokenB: PublicKey;
  
  /** Reserve of Token A in the pool */
  tokenAReserve: bigint;
  
  /** Reserve of Token B in the pool */
  tokenBReserve: bigint;
  
  /** Authority/PDA that can manage pool operations */
  authority: PublicKey;
  
  /** Whether the pool has been initialized */
  isInitialized: boolean;
  
  /** Protocol fees accumulated in Token A */
  protocolFeeA: bigint;
  
  /** Protocol fees accumulated in Token B */
  protocolFeeB: bigint;
  
  /** Total LP tokens in circulation */
  totalLpSupply: bigint;
}

// =============================================================================
// Fee Configuration
// =============================================================================

/**
 * Fee breakdown structure
 * 
 * Represents the breakdown of fees from a swap transaction:
 * - Total fee: 0.3%
 * - Protocol fee: 0.1% (accumulated for admin withdrawal)
 * - Pool fee: 0.2% (stays in pool for LPs)
 */
export interface FeeBreakdown {
  /** Total fee amount (0.3%) */
  totalFee: bigint;
  
  /** Protocol fee amount (0.1%) */
  protocolFee: bigint;
  
  /** Pool/LP fee amount (0.2%) */
  poolFee: bigint;
}

/**
 * Fee constants for the DEX
 */
export const FEE_CONFIG = {
  DENOMINATOR: 10000n,
  TOTAL_FEE_RATE: 30n, // 0.3% = 30/10000
  PROTOCOL_FEE_RATE: 10n, // 0.1% = 10/10000
  LP_FEE_RATE: 20n, // 0.2% = 20/10000
} as const;

// =============================================================================
// Swap Instructions
// =============================================================================

/**
 * Parameters for a swap transaction
 */
export interface SwapParams {
  /** Input amount in smallest units */
  amountIn: bigint;
  
  /** Minimum expected output (slippage protection) */
  minimumAmountOut: bigint;
  
  /** Whether token A is the input (true) or output (false) */
  tokenInIsA: boolean;
}

/**
 * Result of a swap calculation
 */
export interface SwapResult {
  /** Amount out that will be received */
  amountOut: bigint;
  
  /** Fee breakdown for this swap */
  feeBreakdown: FeeBreakdown;
  
  /** Price impact in percentage */
  priceImpact: number;
}

// =============================================================================
// Liquidity Instructions
// =============================================================================

/**
 * Parameters for adding liquidity
 */
export interface AddLiquidityParams {
  /** Token A amount to provide */
  amountA: bigint;
  
  /** Token B amount to provide */
  amountB: bigint;
  
  /** Minimum LP tokens to receive (slippage protection) */
  minimumLpTokens?: bigint;
}

/**
 * Parameters for removing liquidity
 */
export interface RemoveLiquidityParams {
  /** LP tokens to burn */
  lpAmount: bigint;
}

/**
 * Result of adding liquidity
 */
export interface LiquidityResult {
  /** LP tokens minted to user */
  lpTokens: bigint;
  
  /** Token A provided */
  tokenAProvided: bigint;
  
  /** Token B provided */
  tokenBProvided: bigint;
  
  /** User's share of the pool after this addition */
  poolShare: number;
}

// =============================================================================
// Pool Statistics
// =============================================================================

/**
 * Pool statistics for dashboard display
 */
export interface PoolStats {
  /** Token A reserve */
  reservesA: bigint;
  
  /** Token B reserve */
  reservesB: bigint;
  
  /** Total LP tokens in circulation */
  totalLpSupply: bigint;
  
  /** Current price (Token B per Token A) */
  currentPrice: number;
  
  /** 24h volume (placeholder for future implementation) */
  volume24h: bigint;
  
  /** TVL in Token A (placeholder) */
  tvlA: bigint;
  
  /** TVL in Token B (placeholder) */
  tvlB: bigint;
}

/**
 * User's position in the pool
 */
export interface UserPosition {
  /** LP token balance */
  lpBalance: bigint;
  
  /** User's share of the pool */
  poolShare: number;
  
  /** Estimated Token A value */
  estimatedBalanceA: bigint;
  
  /** Estimated Token B value */
  estimatedBalanceB: bigint;
  
  /** Accumulated protocol fees */
  accumulatedProtocolFeesA: bigint;
  accumulatedProtocolFeesB: bigint;
}

// =============================================================================
// Account Types (from SPL Token)
// =============================================================================

/**
 * SPL Token account information
 */
export interface TokenAccount {
  /** Owner of the token account */
  owner: PublicKey;
  
  /** Mint of the token */
  mint: PublicKey;
  
  /** Token amount (in smallest units) */
  amount: bigint;
  
  /** Decimals of the token */
  decimals: number;
  
  /** Whether the account is delegated */
  isDelegated: boolean;
  
  /** State of the account (filled, initialized, ... ) */
  state: 'filled' | 'initialized' | 'frozen';
}

/**
 * SPL Token mint information
 */
export interface TokenMint {
  /** Mint authority (null if no mint authority) */
  mintAuthority: PublicKey | null;
  
  /** Supply of tokens */
  supply: bigint;
  
  /** Decimals of the token */
  decimals: number;
  
  /** Whether this mint is initialized */
  isInitialized: boolean;
  
  /** Freeze authority (null if no freeze authority) */
  freezeAuthority: PublicKey | null;
}

// =============================================================================
// Error Types
// =============================================================================

/**
 * Error codes from the DEX program
 */
export enum ErrorCode {
  /** Slippage exceeded minimum */
  SlippageExceeded = 6000,
  
  /** Invalid pool configuration */
  InvalidPool = 6001,
  
  /** Pool already initialized */
  PoolAlreadyInitialized = 6002,
  
  /** Arithmetic overflow */
  ArithmeticOverflow = 6003,
  
  /** No fees to withdraw */
  NoFeesToWithdraw = 6004,
  
  /** Unauthorized operation */
  Unauthorized = 6005,
}

/**
 * Custom error for DEX operations
 */
export class DEXError extends Error {
  code?: ErrorCode;
  
  constructor(message: string, code?: ErrorCode) {
    super(message);
    this.name = 'DEXError';
    this.code = code;
  }
}

// =============================================================================
// IDL Types (for Anchor integration)
// =============================================================================

/**
 * IDL (Interface Description Language) structure
 * 
 * This is used by Anchor to generate TypeScript bindings
 */
export interface IDL {
  version: string;
  name: string;
  instructions: Instruction[];
  accounts?: AccountDefinition[];
  errors?: ErrorCodeDefinition[];
  metadata?: IDLMetadata;
}

/**
 * Instruction definition
 */
export interface Instruction {
  name: string;
  accounts: AccountReference[];
  args: ArgDefinition[];
}

/**
 * Account reference in an instruction
 */
export interface AccountReference {
  name: string;
  isMut: boolean;
  isSigner: boolean;
}

/**
 * Argument definition
 */
export interface ArgDefinition {
  name: string;
  type: string;
}

/**
 * Account type definition
 */
export interface AccountDefinition {
  name: string;
  type: {
    kind: string;
    fields: FieldDefinition[];
  };
}

/**
 * Field in an account type
 */
export interface FieldDefinition {
  name: string;
  type: string;
}

/**
 * Error code definition
 */
export interface ErrorCodeDefinition {
  code: number;
  name: string;
  msg: string;
}

/**
 * IDL metadata
 */
export interface IDLMetadata {
  address: string;
}
