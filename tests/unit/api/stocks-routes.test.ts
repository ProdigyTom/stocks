import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/stocks", () => ({
  getQuote: vi.fn(),
  getHistory: vi.fn(),
  searchStocks: vi.fn(),
}));

import { auth } from "@/auth";
import { getQuote, getHistory, searchStocks } from "@/lib/stocks";
import { GET as quoteGET } from "@/app/api/stocks/quote/route";
import { GET as historyGET } from "@/app/api/stocks/history/route";
import { GET as searchGET } from "@/app/api/stocks/search/route";

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockGetQuote = getQuote as ReturnType<typeof vi.fn>;
const mockGetHistory = getHistory as ReturnType<typeof vi.fn>;
const mockSearchStocks = searchStocks as ReturnType<typeof vi.fn>;

const MOCK_QUOTE = { ticker: "AAPL", name: "Apple Inc.", price: 175, change: 1, changePct: 0.57, open: 174, high: 176, low: 173 };
const MOCK_HISTORY = [{ date: "2024-01-01T00:00:00.000Z", close: 175, open: 174, high: 176, low: 173 }];
const MOCK_SEARCH = [{ ticker: "AAPL", name: "Apple Inc.", exchange: "NMS" }];

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.mockResolvedValue({ user: { id: "user-123" } });
});

// ─── Quote endpoint ───────────────────────────────────────────────────────────

describe("GET /api/stocks/quote", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);
    const res = await quoteGET(new NextRequest("http://localhost:3000/api/stocks/quote?ticker=AAPL"));
    expect(res.status).toBe(401);
  });

  it("returns 400 when ticker is missing", async () => {
    const res = await quoteGET(new NextRequest("http://localhost:3000/api/stocks/quote"));
    expect(res.status).toBe(400);
  });

  it("returns quote data for valid ticker", async () => {
    mockGetQuote.mockResolvedValue(MOCK_QUOTE);
    const res = await quoteGET(new NextRequest("http://localhost:3000/api/stocks/quote?ticker=AAPL"));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toMatchObject(MOCK_QUOTE);
    expect(mockGetQuote).toHaveBeenCalledWith("AAPL");
  });

  it("uppercases the ticker before calling getQuote", async () => {
    mockGetQuote.mockResolvedValue(MOCK_QUOTE);
    await quoteGET(new NextRequest("http://localhost:3000/api/stocks/quote?ticker=aapl"));
    expect(mockGetQuote).toHaveBeenCalledWith("AAPL");
  });

  it("returns 500 when getQuote throws", async () => {
    mockGetQuote.mockRejectedValue(new Error("API error"));
    const res = await quoteGET(new NextRequest("http://localhost:3000/api/stocks/quote?ticker=AAPL"));
    expect(res.status).toBe(500);
  });
});

// ─── History endpoint ─────────────────────────────────────────────────────────

describe("GET /api/stocks/history", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);
    const res = await historyGET(new NextRequest("http://localhost:3000/api/stocks/history?ticker=AAPL"));
    expect(res.status).toBe(401);
  });

  it("returns 400 when ticker is missing", async () => {
    const res = await historyGET(new NextRequest("http://localhost:3000/api/stocks/history"));
    expect(res.status).toBe(400);
  });

  it("returns history data with default range", async () => {
    mockGetHistory.mockResolvedValue(MOCK_HISTORY);
    const res = await historyGET(new NextRequest("http://localhost:3000/api/stocks/history?ticker=AAPL"));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toEqual(MOCK_HISTORY);
    expect(mockGetHistory).toHaveBeenCalledWith("AAPL", "1mo");
  });

  it("passes custom range to getHistory", async () => {
    mockGetHistory.mockResolvedValue(MOCK_HISTORY);
    await historyGET(new NextRequest("http://localhost:3000/api/stocks/history?ticker=AAPL&range=1y"));
    expect(mockGetHistory).toHaveBeenCalledWith("AAPL", "1y");
  });

  it("returns 500 when getHistory throws", async () => {
    mockGetHistory.mockRejectedValue(new Error("API error"));
    const res = await historyGET(new NextRequest("http://localhost:3000/api/stocks/history?ticker=AAPL"));
    expect(res.status).toBe(500);
  });
});

// ─── Search endpoint ──────────────────────────────────────────────────────────

describe("GET /api/stocks/search", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);
    const res = await searchGET(new NextRequest("http://localhost:3000/api/stocks/search?q=apple"));
    expect(res.status).toBe(401);
  });

  it("returns empty array when q is missing", async () => {
    const res = await searchGET(new NextRequest("http://localhost:3000/api/stocks/search"));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toEqual([]);
  });

  it("returns search results", async () => {
    mockSearchStocks.mockResolvedValue(MOCK_SEARCH);
    const res = await searchGET(new NextRequest("http://localhost:3000/api/stocks/search?q=apple"));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toEqual(MOCK_SEARCH);
    expect(mockSearchStocks).toHaveBeenCalledWith("apple");
  });

  it("returns 500 when searchStocks throws", async () => {
    mockSearchStocks.mockRejectedValue(new Error("Network error"));
    const res = await searchGET(new NextRequest("http://localhost:3000/api/stocks/search?q=apple"));
    expect(res.status).toBe(500);
  });
});
