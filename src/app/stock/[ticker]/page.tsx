"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Header } from "@/components/Header";
import { StockChart } from "@/components/StockChart";
import { TradeForm } from "@/components/TradeForm";

interface Quote {
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
}

interface PortfolioData {
  balance: number;
  holdings: { ticker: string; shares: number }[];
}

function fmt(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function StockPage() {
  const { ticker } = useParams<{ ticker: string }>();
  const { data: session } = useSession();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    const [quoteRes, portRes] = await Promise.all([
      fetch(`/api/stocks/quote?ticker=${ticker}`),
      fetch("/api/portfolio"),
    ]);
    if (quoteRes.ok) setQuote(await quoteRes.json());
    if (portRes.ok) setPortfolio(await portRes.json());
    setLoading(false);
  }, [ticker]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const holding = portfolio?.holdings.find((h) => h.ticker === ticker);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-gray-400">Loading…</div>;
  }

  return (
    <>
      <Header userName={session?.user?.name} userImage={session?.user?.image} />
      <main className="max-w-6xl mx-auto px-4 py-8 w-full">
        <Link href="/" className="text-sm text-gray-500 hover:text-gray-300 mb-6 inline-block">
          ← Back to portfolio
        </Link>

        {quote && (
          <div className="mb-6">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white">{ticker}</h1>
                <p className="text-gray-400 mt-1">{quote.name}</p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-white">{fmt(quote.price)}</p>
                <p className={`text-sm font-medium mt-1 ${quote.changePct >= 0 ? "text-green-400" : "text-red-400"}`}>
                  {quote.change >= 0 ? "+" : ""}{fmt(quote.change)} ({quote.changePct >= 0 ? "+" : ""}{quote.changePct.toFixed(2)}%)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 mt-4">
              {[
                { label: "Open", value: fmt(quote.open) },
                { label: "High", value: fmt(quote.high) },
                { label: "Low", value: fmt(quote.low) },
              ].map((stat) => (
                <div key={stat.label} className="bg-gray-900 rounded-lg p-3">
                  <p className="text-xs text-gray-500">{stat.label}</p>
                  <p className="text-sm font-medium text-white mt-0.5">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <StockChart ticker={ticker} />
          </div>
          <div>
            {quote && portfolio && (
              <TradeForm
                ticker={ticker}
                currentPrice={quote.price}
                maxShares={holding?.shares}
                balance={portfolio.balance}
                onSuccess={fetchData}
              />
            )}
          </div>
        </div>
      </main>
    </>
  );
}
