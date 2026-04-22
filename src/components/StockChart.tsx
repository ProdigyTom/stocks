"use client";

import { useState, useEffect } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type Range = "1d" | "5d" | "1mo" | "3mo" | "1y";

interface HistoricalPoint {
  date: string;
  close: number;
}

interface StockChartProps {
  ticker: string;
}

const RANGES: Range[] = ["1d", "5d", "1mo", "3mo", "1y"];

function formatDate(dateStr: string, range: Range) {
  const d = new Date(dateStr);
  if (range === "1d") return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (range === "5d") return d.toLocaleDateString([], { weekday: "short", hour: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function StockChart({ ticker }: StockChartProps) {
  const [range, setRange] = useState<Range>("1mo");
  const [data, setData] = useState<HistoricalPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/stocks/history?ticker=${ticker}&range=${range}`)
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false); });
  }, [ticker, range]);

  const first = data[0]?.close ?? 0;
  const last = data[data.length - 1]?.close ?? 0;
  const isUp = last >= first;
  const color = isUp ? "#22c55e" : "#ef4444";

  const chartData = data.map((d) => ({
    date: formatDate(d.date, range),
    price: d.close,
  }));

  return (
    <div className="bg-gray-900 rounded-xl p-4">
      <div className="flex gap-1 mb-4">
        {RANGES.map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              range === r ? "bg-gray-700 text-white" : "text-gray-500 hover:text-gray-300"
            }`}
          >
            {r.toUpperCase()}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="h-48 flex items-center justify-center text-gray-500 text-sm">Loading…</div>
      ) : data.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-gray-500 text-sm">No data</div>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`gradient-${ticker}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.2} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#6b7280" }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fontSize: 11, fill: "#6b7280" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `$${v.toFixed(0)}`}
              width={55}
            />
            <Tooltip
              contentStyle={{ backgroundColor: "#111827", border: "1px solid #374151", borderRadius: 8, fontSize: 12 }}
              formatter={(value) => [`$${Number(value).toFixed(2)}`, "Price"]}
              labelStyle={{ color: "#9ca3af" }}
            />
            <Area type="monotone" dataKey="price" stroke={color} strokeWidth={2} fill={`url(#gradient-${ticker})`} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
