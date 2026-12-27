"use client";

import { useState } from "react";
import Image from "next/image";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckIcon, XIcon } from "lucide-react";

export function WalletConnectModal() {
  const [open, setOpen] = useState(false);

  // Solana
  const {
    wallets,
    connect,
    connected: solanaConnected,
    publicKey,
    select,
  } = useWallet();

  type WalletName = Parameters<typeof select>[0];

  const handleConnectWallet = async (walletName: WalletName) => {
    try {
      // Select the wallet first
      select(walletName);
      // Wait for wallet to be ready before connecting
      await new Promise((resolve) => setTimeout(resolve, 1000));
      // Connect using the selected wallet
      if (!solanaConnected) {
        await connect();
      }
      setOpen(false);
    } catch (error) {
      console.error("Solana connection error:", error);
    }
  };

  const shortenAddress = (address: string) => {
    if (!address) return "";
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-full bg-teal hover:bg-teal-dark text-white px-5 py-2 text-sm font-semibold shadow-lg shadow-teal/20 transition-all hover:scale-105 active:scale-95">
          {solanaConnected && publicKey ? (
            <span className="flex items-center gap-2">
              <span>{shortenAddress(publicKey.toString())}</span>
              <CheckIcon className="h-4 w-4" />
            </span>
          ) : (
            "Connect Wallet"
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md bg-white border-slate-200">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-900">
            {solanaConnected && publicKey ? "Connected" : "Connect Wallet"}
          </DialogTitle>
          <DialogDescription className="text-slate-500">
            {solanaConnected && publicKey
              ? `Connected to ${shortenAddress(publicKey.toString())}`
              : "Choose your wallet to continue"}
          </DialogDescription>
        </DialogHeader>

        {solanaConnected && publicKey ? (
          <div className="flex items-center gap-3 p-4 bg-teal-50 rounded-xl border border-teal-100 mb-4">
            <div className="h-10 w-10 rounded-full bg-teal flex items-center justify-center text-white font-bold text-sm">
              D
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-slate-900">
                {shortenAddress(publicKey.toString())}
              </p>
              <p className="text-xs text-teal font-medium">Wallet Connected</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:bg-teal-100 transition-colors"
            >
              <XIcon className="h-4 w-4 text-slate-500" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-sm text-slate-600 mb-2">
              Select your wallet:
            </div>
            <div className="grid grid-cols-1 gap-2 max-h-[300px] overflow-y-auto">
              {wallets.map((wallet) => (
                <button
                  key={wallet.adapter.name}
                  onClick={() => void handleConnectWallet(wallet.adapter.name)}
                  disabled={wallet.readyState !== "Installed"}
                  className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/30 transition-all group disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Image
                    src={wallet.adapter.icon}
                    alt={wallet.adapter.name}
                    width={32}
                    height={32}
                    className="w-8 h-8 rounded-lg"
                  />
                  <div className="flex-1 text-left">
                    <p className="font-semibold text-slate-700 text-sm">
                      {wallet.adapter.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {wallet.readyState === "Installed"
                        ? "Installed"
                        : "Install extension"}
                    </p>
                  </div>
                  {wallet.readyState === "Installed" ? (
                    <span className="text-[10px] bg-teal/10 text-teal px-2 py-0.5 rounded-full font-bold">
                      Ready
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      →
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
