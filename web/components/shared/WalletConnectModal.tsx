"use client";

import { useState } from "react";
import Image from "next/image";
import { useWallet } from "@solana/wallet-adapter-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle2Icon, XIcon, Loader2Icon } from "lucide-react";
import { cn } from "@/lib/utils";

export function WalletConnectModal() {
  const [open, setOpen] = useState(false);
  const [connectingWallet, setConnectingWallet] = useState<string | null>(null);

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
      setConnectingWallet(walletName);
      select(walletName);
      await new Promise((resolve) => setTimeout(resolve, 800));
      if (!solanaConnected) {
        await connect();
      }
      setOpen(false);
    } catch (error) {
      console.error("Solana connection error:", error);
    } finally {
      setConnectingWallet(null);
    }
  };

  const shortenAddress = (address: string) => {
    if (!address) return "";
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  //variants for wallet list items
  const walletItemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.2,
        ease: [0.4, 0, 0.2, 1],
      },
    },
    exit: {
      opacity: 0,
      x: 20,
      transition: { duration: 0.15 },
    },
    hover: {
      scale: 1.02,
      transition: { duration: 0.2 },
    },
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
          <Button
            className={cn(
              "rounded-full px-5 py-2.5 text-sm font-semibold shadow-lg transition-all",
              solanaConnected && publicKey
                ? "bg-gradient-to-r from-teal to-teal-dark text-white hover:from-teal-light hover:to-teal shadow-teal/20"
                : "bg-primary text-primary-foreground hover:bg-primary-hover"
            )}
          >
            {solanaConnected && publicKey ? (
              <motion.div
                className="flex items-center gap-2"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3 }}
              >
                <span>{shortenAddress(publicKey.toString())}</span>
                <motion.div
                  animate={{ rotate: [0, 10, -10, 0] }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    repeatType: "reverse",
                  }}
                >
                  <CheckCircle2Icon className="h-4 w-4" />
                </motion.div>
              </motion.div>
            ) : (
              <motion.span
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                Connect Wallet
              </motion.span>
            )}
          </Button>
        </motion.div>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md bg-white border-slate-200">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2 }}
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-heading font-bold text-slate-900">
              {solanaConnected && publicKey ? "Connected" : "Connect Wallet"}
            </DialogTitle>
            <DialogDescription className="text-slate-500 mt-1">
              {solanaConnected && publicKey
                ? `Connected to ${shortenAddress(publicKey.toString())}`
                : "Choose your wallet to continue"}
            </DialogDescription>
          </DialogHeader>

          {solanaConnected && publicKey ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-teal-50 to-teal-10/50 rounded-xl border border-teal-100 mb-4">
                <motion.div
                  className="h-10 w-10 rounded-full bg-gradient-to-br from-teal to-teal-dark flex items-center justify-center text-white font-bold text-sm shadow-lg"
                  whileHover={{ scale: 1.05 }}
                >
                  D
                </motion.div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {shortenAddress(publicKey.toString())}
                  </p>
                  <p className="text-xs font-medium text-teal">Wallet Connected</p>
                </div>
                <motion.button
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-teal-100 transition-colors"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <XIcon className="h-4 w-4 text-slate-500" />
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.1 }}
            >
              <div className="text-sm font-medium text-slate-600 mb-3">
                Select your wallet:
              </div>
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                <AnimatePresence mode="popLayout">
                  {wallets.map((wallet, index) => (
                    <motion.div
                      key={wallet.adapter.name}
                      variants={walletItemVariants}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      hover="hover"
                      custom={index}
                      transition={{ delay: index * 0.05 }}
                      className="relative"
                    >
                      <motion.button
                        onClick={() => void handleConnectWallet(wallet.adapter.name)}
                        disabled={wallet.readyState !== "Installed" || connectingWallet !== null}
                        className={cn(
                          "flex w-full items-center gap-3 p-3 rounded-xl border transition-all",
                          wallet.readyState === "Installed"
                            ? "border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/30"
                            : "border-slate-100 bg-slate-50/30 cursor-not-allowed opacity-60"
                        )}
                      >
                        <motion.div
                          whileHover={!connectingWallet && wallet.readyState === "Installed" ? { scale: 1.05 } : {}}
                        >
                          <Image
                            src={wallet.adapter.icon}
                            alt={wallet.adapter.name}
                            width={32}
                            height={32}
                            className="w-8 h-8 rounded-lg"
                          />
                        </motion.div>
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
                        <div className="flex items-center gap-2">
                          {connectingWallet === wallet.adapter.name ? (
                            <motion.div
                              animate={{ rotate: 360 }}
                              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                            >
                              <Loader2Icon className="h-4 w-4 text-teal animate-spin" />
                            </motion.div>
                          ) : wallet.readyState === "Installed" ? (
                            <motion.span
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              className="text-[10px] bg-teal/10 text-teal px-2 py-0.5 rounded-full font-bold"
                            >
                              Ready
                            </motion.span>
                          ) : (
                            <span className="text-xs text-slate-400">→</span>
                          )}
                        </div>
                      </motion.button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
