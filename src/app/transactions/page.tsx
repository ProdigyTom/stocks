"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Header } from "@/components/Header";

interface Transaction {
  id: string;
  type: string;
  ticker: string | null;
  shares: number | null;
  price: number | null;
  amount: number;
  createdAt: string;
}

interface TransactionResponse {
  items: Transaction[];
  total: number;
  page: number;
  pages: number;
}

function fmt(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const typeStyles: Record<string, string> = {
  BUY: "bg-green-900 text-green-300",
  SELL: "bg-red-900 text-red-300",
  DEPOSIT: "bg-blue-900 text-blue-300",
};

export default function TransactionsPage() {
  const { data: session } = useSession();
  const [data, setData] = useState<TransactionResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/transactions?page=${page}`)
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false); });
  }, [page]);

  return (
    <>
      <Header userName={session?.user?.name} userImage={session?.user?.image} />
      <main className="max-w-4xl mx-auto px-4 py-8 w-full">
        <h1 className="text-2xl font-bold mb-6">Transaction History</h1>

        {loading ? (
          <p className="text-gray-400">Loading…</p>
        ) : data?.items.length === 0 ? (
          <div className="bg-gray-900 rounded-xl p-12 text-center">
            <p className="text-gray-400">No transactions yet.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {data?.items.map((tx) => (
                <div key={tx.id} className="bg-gray-900 rounded-xl p-4 flex items-center gap-4">
                  <span className={`text-xs font-semibold px-2 py-1 rounded ${typeStyles[tx.type] ?? "bg-gray-800 text-gray-300"}`}>
                    {tx.type}
                  </span>
                  <div className="flex-1">
                    {tx.ticker ? (
                      <Link href={`/stock/${tx.ticker}`} className="font-medium text-white hover:text-blue-400">
                        {tx.ticker}
                      </Link>
                    ) : (
                      <span className="font-medium text-white">Cash Deposit</span>
                    )}
                    {tx.shares && tx.price && (
                      <p className="text-xs text-gray-500 mt-0.5">
                        {tx.shares} share{tx.shares !== 1 ? "s" : ""} @ {fmt(tx.price)}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className={`font-semibold ${tx.type === "SELL" || tx.type === "DEPOSIT" ? "text-green-400" : "text-red-400"}`}>
                      {tx.type === "BUY" ? "-" : "+"}{fmt(tx.amount)}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {new Date(tx.createdAt).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {data && data.pages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-6">
                <button
                  onClick={() => setPage((p) => p - 1)}
                  disabled={page === 1}
                  className="px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-700 transition-colors"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-400">Page {data.page} of {data.pages}</span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page === data.pages}
                  className="px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-700 transition-colors"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
