/* eslint-disable @typescript-eslint/no-explicit-any */
import YahooFinance from "yahoo-finance2";
const yahooFinance = new YahooFinance();
import { db } from "@/lib/db";

const CACHE_TTL_MS = 5 * 60 * 1000;

export interface StockQuote {
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
}

export interface HistoricalPoint {
  date: string;
  close: number;
  open: number;
  high: number;
  low: number;
}

export interface SearchResult {
  ticker: string;
  name: string;
  exchange: string;
}

export async function getQuote(ticker: string): Promise<StockQuote> {
  const cached = await db.priceCache.findUnique({ where: { ticker } });
  if (cached && Date.now() - cached.updatedAt.getTime() < CACHE_TTL_MS) {
    return {
      ticker: cached.ticker,
      name: cached.name ?? ticker,
      price: cached.price,
      change: cached.change,
      changePct: cached.changePct,
      open: cached.open ?? 0,
      high: cached.high ?? 0,
      low: cached.low ?? 0,
    };
  }

  const data = await yahooFinance.quote(ticker) as any;
  const quote: StockQuote = {
    ticker,
    name: data.shortName ?? data.longName ?? ticker,
    price: data.regularMarketPrice ?? 0,
    change: data.regularMarketChange ?? 0,
    changePct: data.regularMarketChangePercent ?? 0,
    open: data.regularMarketOpen ?? 0,
    high: data.regularMarketDayHigh ?? 0,
    low: data.regularMarketDayLow ?? 0,
  };

  await db.priceCache.upsert({
    where: { ticker },
    update: { price: quote.price, change: quote.change, changePct: quote.changePct, open: quote.open, high: quote.high, low: quote.low, name: quote.name },
    create: { ticker, price: quote.price, change: quote.change, changePct: quote.changePct, open: quote.open, high: quote.high, low: quote.low, name: quote.name },
  });

  return quote;
}

type HistoryRange = "1d" | "5d" | "1mo" | "3mo" | "1y";

export async function getHistory(ticker: string, range: HistoryRange = "1mo"): Promise<HistoricalPoint[]> {
  const intervalMap: Record<HistoryRange, string> = {
    "1d": "5m",
    "5d": "1h",
    "1mo": "1d",
    "3mo": "1d",
    "1y": "1wk",
  };
  const periodDays: Record<HistoryRange, number> = { "1d": 1, "5d": 5, "1mo": 30, "3mo": 90, "1y": 365 };

  const end = new Date();
  const start = new Date(end.getTime() - periodDays[range] * 24 * 60 * 60 * 1000);

  const result = await yahooFinance.chart(ticker, { period1: start, period2: end, interval: intervalMap[range] as any }) as any;
  const quotes: any[] = result.quotes ?? [];

  return quotes
    .filter((q: any) => q.close !== null)
    .map((q: any) => ({
      date: new Date(q.date).toISOString(),
      close: q.close ?? 0,
      open: q.open ?? 0,
      high: q.high ?? 0,
      low: q.low ?? 0,
    }));
}

export async function searchStocks(query: string): Promise<SearchResult[]> {
  const result = await yahooFinance.search(query) as any;
  const quotes: any[] = result.quotes ?? [];

  return quotes
    .filter((q: any) => q.quoteType === "EQUITY" && q.symbol)
    .slice(0, 20)
    .map((q: any) => ({
      ticker: q.symbol ?? "",
      name: q.shortname ?? q.longname ?? q.symbol ?? "",
      exchange: q.exchange ?? "",
    }));
}
