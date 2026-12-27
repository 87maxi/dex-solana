"use client";

import Link from "next/link";
import { WalletConnectModal } from "@/components/shared/WalletConnectModal";

export function Navigation(): React.ReactNode {
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal to-teal-dark flex items-center justify-center">
              <svg
                className="w-5 h-5 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                />
              </svg>
            </div>
            <span className="text-xl font-bold text-slate-900">Solana DEX</span>
          </Link>

          {/* Navigation Links */}
          <div className="hidden md:flex items-center gap-4">
            <Link
              href="/"
              className="text-sm font-medium text-slate-600 hover:text-teal transition-colors"
            >
              Swap
            </Link>
            <Link
              href="/liquidity"
              className="text-sm font-medium text-slate-600 hover:text-teal transition-colors"
            >
              Liquidity
            </Link>
            <Link
              href="/analytics"
              className="text-sm font-medium text-slate-600 hover:text-teal transition-colors"
            >
              Analytics
            </Link>
          </div>

          {/* Wallet Connection */}
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-1 rounded-lg">
              Solana
            </span>
            <WalletConnectModal />
          </div>
        </div>
      </div>
    </nav>
  );
}
