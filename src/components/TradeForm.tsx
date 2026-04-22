"use client";

import { useState } from "react";

interface TradeFormProps {
  ticker: string;
  currentPrice: number;
  maxShares?: number;
  balance: number;
  onSuccess: () => void;
}

export function TradeForm({ ticker, currentPrice, maxShares, balance, onSuccess }: TradeFormProps) {
  const [action, setAction] = useState<"buy" | "sell">("buy");
  const [shares, setShares] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const numShares = parseInt(shares) || 0;
  const total = numShares * currentPrice;
  const canAfford = action === "buy" ? total <= balance : numShares <= (maxShares ?? 0);

  async function handleTrade(e: React.FormEvent) {
    e.preventDefault();
    if (numShares < 1) { setError("Enter at least 1 share"); return; }
    setLoading(true);
    setError("");
    setSuccess("");

    const res = await fetch("/api/trade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker, action, shares: numShares }),
    });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) { setError(data.error ?? "Trade failed"); return; }
    setSuccess(`${action === "buy" ? "Bought" : "Sold"} ${numShares} share${numShares !== 1 ? "s" : ""} at $${data.price.toFixed(2)}`);
    setShares("");
    onSuccess();
  }

  return (
    <div className="bg-gray-900 rounded-xl p-4">
      <div className="flex rounded-lg overflow-hidden mb-4 border border-gray-800">
        <button
          onClick={() => { setAction("buy"); setError(""); setSuccess(""); }}
          className={`flex-1 py-2 text-sm font-medium transition-colors ${action === "buy" ? "bg-green-600 text-white" : "text-gray-500 hover:text-gray-300"}`}
        >
          Buy
        </button>
        <button
          onClick={() => { setAction("sell"); setError(""); setSuccess(""); }}
          className={`flex-1 py-2 text-sm font-medium transition-colors ${action === "sell" ? "bg-red-600 text-white" : "text-gray-500 hover:text-gray-300"}`}
          disabled={!maxShares}
        >
          Sell
        </button>
      </div>

      <form onSubmit={handleTrade} className="flex flex-col gap-3">
        <div>
          <label className="text-xs text-gray-400 mb-1 block">Shares</label>
          <input
            type="number"
            min="1"
            max={action === "sell" ? maxShares : undefined}
            step="1"
            value={shares}
            onChange={(e) => setShares(e.target.value)}
            placeholder="0"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg py-2 px-3 text-white focus:outline-none focus:border-blue-500 text-sm"
          />
        </div>

        <div className="flex justify-between text-xs text-gray-400">
          <span>Price</span>
          <span>${currentPrice.toFixed(2)}</span>
        </div>
        {numShares > 0 && (
          <div className="flex justify-between text-sm font-medium">
            <span className="text-gray-400">Total</span>
            <span className={canAfford ? "text-white" : "text-red-400"}>${total.toFixed(2)}</span>
          </div>
        )}
        {action === "buy" && (
          <div className="text-xs text-gray-500">
            Available: ${balance.toFixed(2)}
          </div>
        )}
        {action === "sell" && maxShares !== undefined && (
          <div className="text-xs text-gray-500">
            You own: {maxShares} share{maxShares !== 1 ? "s" : ""}
          </div>
        )}

        {error && <p className="text-red-400 text-xs">{error}</p>}
        {success && <p className="text-green-400 text-xs">{success}</p>}

        <button
          type="submit"
          disabled={loading || !canAfford || numShares < 1}
          className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-40 ${
            action === "buy" ? "bg-green-600 hover:bg-green-500 text-white" : "bg-red-600 hover:bg-red-500 text-white"
          }`}
        >
          {loading ? "Processing…" : `${action === "buy" ? "Buy" : "Sell"} ${ticker}`}
        </button>
      </form>
    </div>
  );
}
