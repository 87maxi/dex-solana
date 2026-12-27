// =============================================================================
// DEX Solana - Configuration
// =============================================================================
// All configuration is loaded from environment variables
// See .env.example for available variables
// =============================================================================

import { PublicKey } from '@solana/web3.js';

// -----------------------------------------------------------------------------
// Network Configuration
// -----------------------------------------------------------------------------

/**
 * RPC URL for Solana cluster connection
 * 
 * Options:
 * - http://localhost:8899 (localnet)
 * - https://api.devnet.solana.com (devnet)
 * - https://api.mainnet-beta.solana.com (mainnet)
 * - Custom RPC provider URL
 * 
 * @throws Error if NEXT_PUBLIC_RPC_URL is not set
 */
export const SOLANA_RPC_URL: string = (() => {
  const value = process.env.NEXT_PUBLIC_RPC_URL;
  if (!value || value.trim() === '') {
    console.error('NEXT_PUBLIC_RPC_URL is not set');
    // Default to localnet for development, but warn user
    console.warn('Using default RPC URL: http://localhost:8899');
    console.warn('Set NEXT_PUBLIC_RPC_URL in your .env.local file');
    return 'http://localhost:8899';
  }
  return value;
})();

/**
 * Network name for UI display
 */
export const NETWORK_NAME: string = (() => {
  const value = process.env.NEXT_PUBLIC_NETWORK_NAME?.trim();
  if (!value) {
    return 'Localnet';
  }
  return value;
})();

// -----------------------------------------------------------------------------
// Program Configuration
// -----------------------------------------------------------------------------

/**
 * DEX Program ID
 * 
 * IMPORTANT: This must be updated after each deployment!
 * 
 * Localnet default: 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf
 * Devnet/Mainnet: Will be different after deployment
 */
export const SOLANA_DEX_PROGRAM_ID: string = (() => {
  const value = process.env.NEXT_PUBLIC_DEX_PROGRAM_ID?.trim();
  if (!value) {
    console.error('NEXT_PUBLIC_DEX_PROGRAM_ID is not set');
    console.error('Please update your .env.local file');
    console.error('Localnet default: 6cgLhxNjQ1AqpVwwKm9vecXtn5TGKDJ4mPdjzDZtbfKf');
    throw new Error('NEXT_PUBLIC_DEX_PROGRAM_ID is required');
  }
  
  // Validate address format
  try {
    new PublicKey(value);
  } catch {
    throw new Error(`NEXT_PUBLIC_DEX_PROGRAM_ID has invalid format: ${value}`);
  }
  
  return value;
})();

// -----------------------------------------------------------------------------
// Token Configuration
// -----------------------------------------------------------------------------

/**
 * Token A Mint Address
 * 
 * Common token mints:
 * - SOL: So11111111111111111111111111111111111111112
 * - USDC: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
 * - USDT: Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB
 */
export const SOLANA_TOKEN_A_MINT: string = (() => {
  const value = process.env.NEXT_PUBLIC_TOKEN_A_MINT?.trim();
  if (!value) {
    console.error('NEXT_PUBLIC_TOKEN_A_MINT is not set');
    console.error('Please update your .env.local file');
    throw new Error('NEXT_PUBLIC_TOKEN_A_MINT is required');
  }
  
  try {
    new PublicKey(value);
  } catch {
    throw new Error(`NEXT_PUBLIC_TOKEN_A_MINT has invalid format: ${value}`);
  }
  
  return value;
})();

/**
 * Token B Mint Address
 * 
 * Common token mints:
 * - SOL: So11111111111111111111111111111111111111112
 * - USDC: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
 * - USDT: Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB
 */
export const SOLANA_TOKEN_B_MINT: string = (() => {
  const value = process.env.NEXT_PUBLIC_TOKEN_B_MINT?.trim();
  if (!value) {
    console.error('NEXT_PUBLIC_TOKEN_B_MINT is not set');
    console.error('Please update your .env.local file');
    throw new Error('NEXT_PUBLIC_TOKEN_B_MINT is required');
  }
  
  try {
    new PublicKey(value);
  } catch {
    throw new Error(`NEXT_PUBLIC_TOKEN_B_MINT has invalid format: ${value}`);
  }
  
  return value;
})();

// -----------------------------------------------------------------------------
// User Configuration
// -----------------------------------------------------------------------------

/**
 * Default slippage tolerance in basis points (100 = 1%)
 * Recommended: 50 (0.5%) for normal markets
 */
export const DEFAULT_SLIPPAGE_BPS: number = (() => {
  const value = process.env.NEXT_PUBLIC_DEFAULT_SLIPPAGE_BPS;
  if (!value) return 50; // Default 0.5%
  
  const parsed = parseInt(value, 10);
  if (isNaN(parsed) || parsed < 0 || parsed > 5000) {
    console.warn(`Invalid slippage value: ${value}, using default 50`);
    return 50;
  }
  return parsed;
})();

/**
 * Minimum slippage tolerance in basis points
 */
export const MIN_SLIPPAGE_BPS: number = (() => {
  const value = process.env.NEXT_PUBLIC_MIN_SLIPPAGE_BPS;
  if (!value) return 10; // Default 0.1%
  
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? 10 : Math.max(0, Math.min(parsed, 5000));
})();

/**
 * Maximum slippage tolerance in basis points
 */
export const MAX_SLIPPAGE_BPS: number = (() => {
  const value = process.env.NEXT_PUBLIC_MAX_SLIPPAGE_BPS;
  if (!value) return 500; // Default 5%
  
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? 500 : Math.max(0, Math.min(parsed, 5000));
})();

// -----------------------------------------------------------------------------
// Feature Configuration
// -----------------------------------------------------------------------------

/**
 * Enable price impact warnings
 */
export const SHOW_PRICE_IMPACT: boolean = (() => {
  const value = process.env.NEXT_PUBLIC_SHOW_PRICE_IMPACT;
  return value !== 'false' && value !== '0';
})();

/**
 * Price impact warning threshold in percentage
 */
export const PRICE_IMPACT_WARNING_THRESHOLD: number = (() => {
  const value = process.env.NEXT_PUBLIC_PRICE_IMPACT_WARNING_THRESHOLD;
  if (!value) return 1.0; // Default 1%
  
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 1.0 : Math.max(0, Math.min(parsed, 100));
})();

/**
 * Price impact danger threshold in percentage (transaction blocked)
 */
export const PRICE_IMPACT_DANGER_THRESHOLD: number = (() => {
  const value = process.env.NEXT_PUBLIC_PRICE_IMPACT_DANGER_THRESHOLD;
  if (!value) return 5.0; // Default 5%
  
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 5.0 : Math.max(0, Math.min(parsed, 100));
})();

/**
 * Enable transaction simulation before signing
 */
export const ENABLE_SIMULATION: boolean = (() => {
  const value = process.env.NEXT_PUBLIC_ENABLE_SIMULATION;
  return value !== 'false' && value !== '0';
})();

/**
 * Maximum transaction fee in SOL
 */
export const MAX_FEE_SOL: number = (() => {
  const value = process.env.NEXT_PUBLIC_MAX_FEE_SOL;
  if (!value) return 0.01; // Default 0.01 SOL
  
  const parsed = parseFloat(value);
  return isNaN(parsed) ? 0.01 : Math.max(0, Math.min(parsed, 1));
})();

/**
 * RPC timeout in milliseconds
 */
export const RPC_TIMEOUT_MS: number = (() => {
  const value = process.env.NEXT_PUBLIC_RPC_TIMEOUT_MS;
  if (!value) return 30000; // Default 30 seconds
  
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? 30000 : Math.max(1000, Math.min(parsed, 120000));
})();

/**
 * Pool refresh interval in milliseconds
 */
export const REFRESH_INTERVAL_MS: number = (() => {
  const value = process.env.NEXT_PUBLIC_REFRESH_INTERVAL_MS;
  if (!value) return 30000; // Default 30 seconds

  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? 30000 : Math.max(5000, Math.min(parsed, 60000));
})();

/**
 * Wallet adapter priority list (comma-separated)
 * Supported: phantom, solflare, backpack, glow, sollet
 */
export const WALLET_PRIORITY: string = (() => {
  const value = process.env.NEXT_PUBLIC_WALLET_PRIORITY;
  if (!value) return 'phantom,solflare,backpack'; // Default priority
  return value;
})();

// Exported imports
import { PublicKey } from '@solana/web3.js';
