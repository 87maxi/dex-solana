"use client";

import { Header } from "@/components/layout/Header";
import { Dashboard } from "@/components/features/dashboard/Dashboard";

export default function AnalyticsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white bg-grid noise-overlay">
      <Header />
      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="text-center mb-12">
            <h1 className="text-3xl font-bold text-slate-900 mb-2">
              DEX Analytics
            </h1>
            <p className="text-slate-500">
              View pool statistics, fees, and trading insights
            </p>
          </div>

          <Dashboard />
        </div>
      </main>
    </div>
  );
}
