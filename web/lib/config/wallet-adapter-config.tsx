'use client';

import { ConnectionProvider, WalletProvider as SolanaWalletProvider } from '@solana/wallet-adapter-react';
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from '@solana/wallet-adapter-wallets';
import { SOLANA_RPC_URL, WALLET_PRIORITY } from './contracts';
import { logger } from '@/lib/utils/logger';

export function SolanaWalletAdapterProvider({ children }: { children: React.ReactNode }) {
  const endpoint = SOLANA_RPC_URL;

  // Initialize wallet adapters directly using a factory function to avoid setState in useEffect
  const getWalletAdapters = (): (PhantomWalletAdapter | SolflareWalletAdapter)[] => {
    // Parse wallet priority configuration
    const priorityList = WALLET_PRIORITY.split(',').map((w) => w.trim().toLowerCase());

    // Create wallet adapters based on priority
    const adapters: (PhantomWalletAdapter | SolflareWalletAdapter)[] = [];

    // Phantom Wallet
    if (priorityList.includes('phantom')) {
      try {
        adapters.push(new PhantomWalletAdapter());
      } catch (err) {
        logger.warn('Phantom wallet not available', err, 'WalletAdapterProvider');
      }
    }

    // Solflare Wallet
    if (priorityList.includes('solflare')) {
      try {
        adapters.push(new SolflareWalletAdapter());
      } catch (err) {
        logger.warn('Solflare wallet not available', err, 'WalletAdapterProvider');
      }
    }

    return adapters;
  };

  const walletAdapters = getWalletAdapters();

  return (
    <ConnectionProvider endpoint={endpoint}>
      <SolanaWalletProvider
        wallets={walletAdapters}
        autoConnect={true}
        onError={(error) => {
          logger.error('Wallet error', error, 'SolanaWalletProvider');
          // Graceful error handling - show UI error instead of crashing
        }}
      >
        {children}
      </SolanaWalletProvider>
    </ConnectionProvider>
  );
}
