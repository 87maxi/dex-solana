"use client";

import { Navigation } from "@/components/layout/Navigation";
import { WalletConnectModal } from "@/components/shared/WalletConnectModal";

export function Header(): React.ReactNode {
  return (
    <>
      <Navigation />
      <WalletConnectModal />
      <div className="h-16" />
    </>
  );
}
