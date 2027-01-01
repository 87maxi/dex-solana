// =============================================================================
// DEX Solana - Wallet Type Helpers
// =============================================================================
// Helper types para compatibilidad entre @solana/wallet-adapter-react y @coral-xyz/anchor
// =============================================================================

import type { Wallet } from "@solana/wallet-adapter-base";
import type { WalletAdapter } from "@solana/wallet-adapter-base";
import { PublicKey } from "@solana/web3.js";

/**
 * Wallet with public key support
 */
interface WalletWithPublicKey {
  publicKey: PublicKey | null | undefined;
}

/**
 * Type guard para verificar si un wallet tiene publicKey
 */
export function hasPublicKey(wallet: unknown): wallet is Wallet & WalletWithPublicKey {
  return (
    wallet !== null &&
    wallet !== undefined &&
    typeof wallet === "object" &&
    "publicKey" in wallet
  );
}

/**
 * Type assertion segura para wallet adapter
 * Convierte el wallet de wallet-adapter al tipo esperado por Anchor
 */
export function assertWalletAdapter(wallet: unknown): WalletAdapter {
  return wallet as WalletAdapter;
}

/**
 * Helper para obtener publicKey de manera segura
 */
export function getWalletPublicKey(wallet: unknown): PublicKey | null {
  if (hasPublicKey(wallet)) {
    return (wallet as Wallet & WalletWithPublicKey).publicKey ?? null;
  }
  return null;
}
