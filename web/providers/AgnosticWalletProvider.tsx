'use client';

import { createContext, useContext, useMemo, ReactNode } from 'react';
import { SolanaWalletAdapterProvider } from '@/lib/config/wallet-adapter-config';
import { useWallet } from '@solana/wallet-adapter-react';

interface AgnosticWalletContextType {
  address: string | null;
  isConnected: boolean;
  isConnecting: boolean;
}

const AgnosticWalletContext = createContext<AgnosticWalletContextType | undefined>(undefined);

export function AgnosticWalletProvider({ children }: { children: ReactNode }) {
  return (
    <SolanaWalletAdapterProvider>
      <AgnosticWalletInner>{children}</AgnosticWalletInner>
    </SolanaWalletAdapterProvider>
  );
}

function AgnosticWalletInner({ children }: { children: ReactNode }) {
  // Solana Hooks
  const walletState = useWallet();
  const { publicKey, connected: isSolanaConnected, connecting: isSolanaConnecting, wallet: solanaWallet } = walletState;

  const agnosticValue = useMemo(() => {
    let address = null;

    if (isSolanaConnected && publicKey) {
      address = publicKey.toString();
    }

    return {
      address,
      isConnected: isSolanaConnected,
      isConnecting: !!(solanaWallet && !isSolanaConnected) || isSolanaConnecting,
    };
  }, [publicKey, isSolanaConnected, isSolanaConnecting, solanaWallet]);

  return (
    <AgnosticWalletContext.Provider value={agnosticValue}>
      {children}
    </AgnosticWalletContext.Provider>
  );
}

export function useAgnosticWallet() {
  const context = useContext(AgnosticWalletContext);
  if (!context) {
    throw new Error('useAgnosticWallet must be used within AgnosticWalletProvider');
  }
  return context;
}
