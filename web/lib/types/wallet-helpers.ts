// =============================================================================
// DEX Solana - Wallet Type Helpers
// =============================================================================
// Helper types para compatibilidad entre @solana/wallet-adapter-react y @coral-xyz/anchor
// =============================================================================

import type { Wallet } from "@solana/wallet-adapter-base";
import type { WalletAdapter } from "@solana/wallet-adapter-base";

/**
// =============================================================================
// DEX Solana - Wallet Type Helpers
// =============================================================================
// Helper types para compatibilidad entre @solana/wallet-adapter-react y @coral-xyz/anchor
// =============================================================================

import type { Wallet } from "@solana/wallet-adapter-base";
import type { WalletAdapter } from "@solana/wallet-adapter-base";

/**
 * Type guard para verificar si un wallet tiene publicKey
 */
export function hasPublicKey(wallet: any): wallet is Wallet & { publicKey: any } {
  return wallet && typeof wallet === "object" && "publicKey" in wallet;
}

/**
 * Type assertion segura para wallet adapter
 * Convierte el wallet de wallet-adapter al tipo esperado por Anchor
 */
export function assertWalletAdapter(wallet: any): WalletAdapter {
  return wallet as unknown as WalletAdapter;
}

/**
 * Helper para obtener publicKey de manera segura
 */
export function getWalletPublicKey(wallet: any): any {
  if (hasPublicKey(wallet)) {
    return wallet.publicKey;
  }
  return null;
}
