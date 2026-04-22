import { describe, it, expect, vi, beforeEach } from "vitest";
import { getQuote, getHistory, searchStocks } from "@/lib/stocks";

// vi.hoisted ensures these are created before any module is imported/mocked
const yf = vi.hoisted(() => ({
  quote: vi.fn(),
  chart: vi.fn(),
  search: vi.fn(),
}));

vi.mock("yahoo-finance2", () => {
  function MockYahooFinance() { return yf; }
  return { default: MockYahooFinance };
});

vi.mock("@/lib/db", () => ({
  db: {
    priceCache: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
  },
}));

import { db } from "@/lib/db";

const mockDb = db as unknown as {
  priceCache: {
    findUnique: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
  };
};

const FRESH_QUOTE = {
  ticker: "AAPL",
  name: "Apple Inc.",
  price: 175.42,
  change: -1.23,
  changePct: -0.7,
  open: 176.5,
  high: 177.2,
  low: 174.8,
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── getQuote ─────────────────────────────────────────────────────────────────

describe("getQuote", () => {
  it("returns cached data when cache is fresh", async () => {
    mockDb.priceCache.findUnique.mockResolvedValue({
      ticker: "AAPL",
      name: "Apple Inc.",
      price: 175.42,
      change: -1.23,
      changePct: -0.7,
      open: 176.5,
      high: 177.2,
      low: 174.8,
      updatedAt: new Date(), // fresh
    });

    const result = await getQuote("AAPL");

    expect(result).toMatchObject(FRESH_QUOTE);
    expect(yf.quote).not.toHaveBeenCalled();
  });

  it("fetches from yahoo and updates cache when stale", async () => {
    const staleDate = new Date(Date.now() - 10 * 60 * 1000); // 10 min ago
    mockDb.priceCache.findUnique.mockResolvedValue({
      ...FRESH_QUOTE,
      updatedAt: staleDate,
    });
    mockDb.priceCache.upsert.mockResolvedValue(undefined);
    yf.quote.mockResolvedValue({
      shortName: "Apple Inc.",
      regularMarketPrice: 175.42,
      regularMarketChange: -1.23,
      regularMarketChangePercent: -0.7,
      regularMarketOpen: 176.5,
      regularMarketDayHigh: 177.2,
      regularMarketDayLow: 174.8,
    });

    const result = await getQuote("AAPL");

    expect(yf.quote).toHaveBeenCalledWith("AAPL");
    expect(mockDb.priceCache.upsert).toHaveBeenCalled();
    expect(result.price).toBe(175.42);
  });

  it("fetches from yahoo when no cache exists", async () => {
    mockDb.priceCache.findUnique.mockResolvedValue(null);
    mockDb.priceCache.upsert.mockResolvedValue(undefined);
    yf.quote.mockResolvedValue({
      shortName: "Apple Inc.",
      regularMarketPrice: 175.42,
      regularMarketChange: -1.23,
      regularMarketChangePercent: -0.7,
      regularMarketOpen: 176.5,
      regularMarketDayHigh: 177.2,
      regularMarketDayLow: 174.8,
    });

    const result = await getQuote("AAPL");

    expect(yf.quote).toHaveBeenCalledWith("AAPL");
    expect(result.ticker).toBe("AAPL");
    expect(result.name).toBe("Apple Inc.");
  });

  it("falls back to ticker as name when shortName and longName are missing", async () => {
    mockDb.priceCache.findUnique.mockResolvedValue(null);
    mockDb.priceCache.upsert.mockResolvedValue(undefined);
    yf.quote.mockResolvedValue({ regularMarketPrice: 100 });

    const result = await getQuote("XYZ");

    expect(result.name).toBe("XYZ");
  });

  it("defaults numeric fields to 0 when yahoo returns undefined", async () => {
    mockDb.priceCache.findUnique.mockResolvedValue(null);
    mockDb.priceCache.upsert.mockResolvedValue(undefined);
    yf.quote.mockResolvedValue({});

    const result = await getQuote("XYZ");

    expect(result.price).toBe(0);
    expect(result.change).toBe(0);
    expect(result.changePct).toBe(0);
  });

  it("throws when yahoo-finance2 throws", async () => {
    mockDb.priceCache.findUnique.mockResolvedValue(null);
    yf.quote.mockRejectedValue(new Error("Network error"));

    await expect(getQuote("AAPL")).rejects.toThrow("Network error");
  });
});

// ─── getHistory ───────────────────────────────────────────────────────────────

describe("getHistory", () => {
  const mockChartResult = {
    quotes: [
      { date: new Date("2024-01-01"), open: 180, high: 185, low: 178, close: 182 },
      { date: new Date("2024-01-02"), open: 182, high: 186, low: 180, close: 184 },
      { date: new Date("2024-01-03"), open: 184, high: 188, low: 182, close: null }, // null close filtered out
    ],
  };

  it("returns formatted historical points for 1mo range", async () => {
    yf.chart.mockResolvedValue(mockChartResult);

    const result = await getHistory("AAPL", "1mo");

    expect(result).toHaveLength(2); // null close filtered out
    expect(result[0]).toMatchObject({ close: 182, open: 180, high: 185, low: 178 });
    expect(typeof result[0].date).toBe("string");
  });

  it("uses correct interval for each range", async () => {
    yf.chart.mockResolvedValue({ quotes: [] });

    await getHistory("AAPL", "1d");
    expect(yf.chart).toHaveBeenCalledWith("AAPL", expect.objectContaining({ interval: "5m" }));

    await getHistory("AAPL", "5d");
    expect(yf.chart).toHaveBeenCalledWith("AAPL", expect.objectContaining({ interval: "1h" }));

    await getHistory("AAPL", "1y");
    expect(yf.chart).toHaveBeenCalledWith("AAPL", expect.objectContaining({ interval: "1wk" }));
  });

  it("returns empty array when no quotes returned", async () => {
    yf.chart.mockResolvedValue({ quotes: [] });

    const result = await getHistory("AAPL", "1mo");

    expect(result).toEqual([]);
  });

  it("defaults to 1mo range when no range specified", async () => {
    yf.chart.mockResolvedValue({ quotes: [] });

    await getHistory("AAPL");

    expect(yf.chart).toHaveBeenCalledWith("AAPL", expect.objectContaining({ interval: "1d" }));
  });

  it("filters out data points with null close", async () => {
    yf.chart.mockResolvedValue({
      quotes: [
        { date: new Date(), open: 100, high: 110, low: 90, close: null },
        { date: new Date(), open: 105, high: 115, low: 95, close: 108 },
      ],
    });

    const result = await getHistory("AAPL", "1mo");

    expect(result).toHaveLength(1);
    expect(result[0].close).toBe(108);
  });
});

// ─── searchStocks ─────────────────────────────────────────────────────────────

describe("searchStocks", () => {
  it("returns formatted equity results", async () => {
    yf.search.mockResolvedValue({
      quotes: [
        { symbol: "AAPL", shortname: "Apple Inc.", exchange: "NMS", quoteType: "EQUITY" },
        { symbol: "GOOGL", longname: "Alphabet Inc.", exchange: "NMS", quoteType: "EQUITY" },
        { symbol: "BTC-USD", shortname: "Bitcoin", exchange: "CCC", quoteType: "CRYPTOCURRENCY" },
      ],
    });

    const results = await searchStocks("apple");

    expect(results).toHaveLength(2); // crypto filtered out
    expect(results[0]).toEqual({ ticker: "AAPL", name: "Apple Inc.", exchange: "NMS" });
    expect(results[1]).toEqual({ ticker: "GOOGL", name: "Alphabet Inc.", exchange: "NMS" });
  });

  it("prefers shortname over longname", async () => {
    yf.search.mockResolvedValue({
      quotes: [{ symbol: "AAPL", shortname: "Apple", longname: "Apple Incorporated", exchange: "NMS", quoteType: "EQUITY" }],
    });

    const results = await searchStocks("apple");

    expect(results[0].name).toBe("Apple");
  });

  it("falls back to symbol when no name available", async () => {
    yf.search.mockResolvedValue({
      quotes: [{ symbol: "AAPL", exchange: "NMS", quoteType: "EQUITY" }],
    });

    const results = await searchStocks("apple");

    expect(results[0].name).toBe("AAPL");
  });

  it("caps results at 20", async () => {
    const manyQuotes = Array.from({ length: 30 }, (_, i) => ({
      symbol: `TICK${i}`,
      shortname: `Company ${i}`,
      exchange: "NMS",
      quoteType: "EQUITY",
    }));
    yf.search.mockResolvedValue({ quotes: manyQuotes });

    const results = await searchStocks("company");

    expect(results).toHaveLength(20);
  });

  it("returns empty array when no quotes in response", async () => {
    yf.search.mockResolvedValue({ quotes: [] });

    const results = await searchStocks("nothing");

    expect(results).toEqual([]);
  });

  it("filters out results without a symbol", async () => {
    yf.search.mockResolvedValue({
      quotes: [
        { symbol: null, shortname: "No Symbol", exchange: "NMS", quoteType: "EQUITY" },
        { symbol: "AAPL", shortname: "Apple", exchange: "NMS", quoteType: "EQUITY" },
      ],
    });

    const results = await searchStocks("apple");

    expect(results).toHaveLength(1);
    expect(results[0].ticker).toBe("AAPL");
  });
});
