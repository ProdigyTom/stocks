import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "@/app/api/portfolio/route";
import { NextRequest } from "next/server";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: { user: { findUnique: vi.fn() }, portfolio: { findMany: vi.fn() } },
}));
vi.mock("@/lib/stocks", () => ({ getQuote: vi.fn() }));

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getQuote } from "@/lib/stocks";

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDb = db as any;
const mockGetQuote = getQuote as ReturnType<typeof vi.fn>;

const TEST_USER_ID = "user-123";
const makeRequest = () => new NextRequest("http://localhost:3000/api/portfolio");

beforeEach(() => vi.clearAllMocks());

describe("GET /api/portfolio", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);

    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns 401 when session has no user id", async () => {
    mockAuth.mockResolvedValue({ user: {} });

    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns balance, totalAssets and empty holdings for new user", async () => {
    mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
    mockDb.user.findUnique.mockResolvedValue({ balance: 1000 });
    mockDb.portfolio.findMany.mockResolvedValue([]);

    const res = await GET();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.balance).toBe(1000);
    expect(data.totalAssets).toBe(1000);
    expect(data.holdings).toEqual([]);
  });

  it("calculates total assets including stock values", async () => {
    mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
    mockDb.user.findUnique.mockResolvedValue({ balance: 500 });
    mockDb.portfolio.findMany.mockResolvedValue([
      { ticker: "AAPL", shares: 2, avgPrice: 150 },
    ]);
    mockGetQuote.mockResolvedValue({
      price: 200,
      change: 10,
      changePct: 5.26,
      name: "Apple Inc.",
    });

    const res = await GET();
    const data = await res.json();

    expect(data.balance).toBe(500);
    expect(data.totalAssets).toBe(900); // 500 + 2*200
    expect(data.holdings[0].totalValue).toBe(400);
    expect(data.holdings[0].gainLoss).toBe(100); // 2 * (200 - 150)
  });

  it("returns 404 when user not found in db", async () => {
    mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.portfolio.findMany.mockResolvedValue([]);

    const res = await GET();
    expect(res.status).toBe(404);
  });

  it("enriches each holding with current price and name from getQuote", async () => {
    mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
    mockDb.user.findUnique.mockResolvedValue({ balance: 1000 });
    mockDb.portfolio.findMany.mockResolvedValue([
      { id: "h1", ticker: "AAPL", shares: 5, avgPrice: 170 },
      { id: "h2", ticker: "TSLA", shares: 3, avgPrice: 250 },
    ]);
    mockGetQuote
      .mockResolvedValueOnce({ price: 180, change: 5, changePct: 2.8, name: "Apple Inc." })
      .mockResolvedValueOnce({ price: 240, change: -10, changePct: -4, name: "Tesla Inc." });

    const res = await GET();
    const data = await res.json();

    expect(data.holdings).toHaveLength(2);
    expect(data.holdings[0].currentPrice).toBe(180);
    expect(data.holdings[0].name).toBe("Apple Inc.");
    expect(data.holdings[1].currentPrice).toBe(240);
  });
});
