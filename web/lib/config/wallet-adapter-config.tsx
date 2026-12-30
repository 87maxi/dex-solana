'use client';

import { ConnectionProvider, WalletProvider as SolanaWalletProvider } from '@solana/wallet-adapter-react';
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from '@solana/wallet-adapter-wallets';
import { SOLANA_RPC_URL, WALLET_PRIORITY } from './contracts';
import { useEffect, useState } from 'react';
import { logger } from '@/lib/utils/logger';

// Supported wallet types
type SupportedWallet = 'phantom' | 'solflare' | 'glow' | 'sollet';

export function SolanaWalletAdapterProvider({ children }: { children: React.ReactNode }) {
  const endpoint = SOLANA_RPC_URL;
  const [walletAdapters, setWalletAdapters] = useState<any[]>([]);

  useEffect(() => {
    // Parse wallet priority configuration
    const priorityList = WALLET_PRIORITY.split(',').map((w) => w.trim().toLowerCase());

    // Create wallet adapters based on priority
    const adapters: any[] = [];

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

    // Glow Wallet (optional)
    if (priorityList.includes('glow')) {
      try {
        // @ts-ignore - Glow wallet may not be installed
        const { GlowWalletAdapter } = require('@solana/wallet-adapter-wallets');
        adapters.push(new GlowWalletAdapter());
      } catch {
        logger.warn('Glow wallet not available', undefined, 'WalletAdapterProvider');
      }
    }

    setWalletAdapters(adapters);
  }, []);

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
