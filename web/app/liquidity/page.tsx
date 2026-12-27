"use client";

import { Header } from "@/components/layout/Header";
import { AddLiquidityCard } from "@/components/features/liquidity/AddLiquidityCard";
import { RemoveLiquidityCard } from "@/components/features/liquidity/RemoveLiquidityCard";

export default function LiquidityPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white bg-grid noise-overlay">
      <Header />
      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="text-center mb-12">
            <h1 className="text-3xl font-bold text-slate-900 mb-2">
              Liquidity Management
            </h1>
            <p className="text-slate-500">
              Add or remove liquidity to earn trading fees
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AddLiquidityCard />
            <RemoveLiquidityCard />
          </div>
        </div>
      </main>
    </div>
  );
}
