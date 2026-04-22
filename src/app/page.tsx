"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Header } from "@/components/Header";
import { DepositModal } from "@/components/DepositModal";

interface Holding {
  id: string;
  ticker: string;
  name: string;
  shares: number;
  avgPrice: number;
  currentPrice: number;
  change: number;
  changePct: number;
  totalValue: number;
  gainLoss: number;
}

interface PortfolioData {
  balance: number;
  totalAssets: number;
  holdings: Holding[];
}

function fmt(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function Dashboard() {
  const { data: session } = useSession();
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDeposit, setShowDeposit] = useState(false);

  const fetchPortfolio = useCallback(async () => {
    const res = await fetch("/api/portfolio");
    if (res.ok) setPortfolio(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchPortfolio();
    const interval = setInterval(fetchPortfolio, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchPortfolio]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400">Loading…</div>
    );
  }

  return (
    <>
      <Header userName={session?.user?.name} userImage={session?.user?.image} />
      <main className="max-w-6xl mx-auto px-4 py-8 w-full">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-gray-900 rounded-xl p-4">
            <p className="text-xs text-gray-500 mb-1">Cash Balance</p>
            <p className="text-2xl font-semibold text-white">{fmt(portfolio?.balance ?? 0)}</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-4">
            <p className="text-xs text-gray-500 mb-1">Total Assets</p>
            <p className="text-2xl font-semibold text-white">{fmt(portfolio?.totalAssets ?? 0)}</p>
          </div>
          <div className="bg-gray-900 rounded-xl p-4 col-span-2 sm:col-span-1 flex items-center">
            <button
              onClick={() => setShowDeposit(true)}
              className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
            >
              + Deposit Funds
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Your Holdings</h2>
          <Link href="/search" className="text-sm text-blue-400 hover:text-blue-300">
            + Find stocks
          </Link>
        </div>

        {portfolio?.holdings.length === 0 ? (
          <div className="bg-gray-900 rounded-xl p-12 text-center">
            <p className="text-gray-400 mb-4">You don&apos;t own any stocks yet.</p>
            <Link href="/search" className="text-blue-400 hover:text-blue-300 text-sm">
              Search for stocks to buy →
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {portfolio?.holdings.map((h) => (
              <Link key={h.ticker} href={`/stock/${h.ticker}`}>
                <div className="bg-gray-900 hover:bg-gray-800 rounded-xl p-4 flex items-center gap-4 transition-colors cursor-pointer">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{h.ticker}</span>
                      <span className="text-xs text-gray-500 truncate">{h.name}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{h.shares} shares · avg {fmt(h.avgPrice)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-white">{fmt(h.currentPrice)}</p>
                    <p className={`text-xs font-medium ${h.changePct >= 0 ? "text-green-400" : "text-red-400"}`}>
                      {h.changePct >= 0 ? "+" : ""}{h.changePct.toFixed(2)}%
                    </p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold text-white">{fmt(h.totalValue)}</p>
                    <p className={`text-xs font-medium ${h.gainLoss >= 0 ? "text-green-400" : "text-red-400"}`}>
                      {h.gainLoss >= 0 ? "+" : ""}{fmt(h.gainLoss)}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      {showDeposit && (
        <DepositModal onClose={() => setShowDeposit(false)} onSuccess={fetchPortfolio} />
      )}
    </>
  );
}
