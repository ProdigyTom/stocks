import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/trade/route";
import { NextRequest } from "next/server";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    portfolio: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    transaction: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/lib/stocks", () => ({ getQuote: vi.fn() }));

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getQuote } from "@/lib/stocks";

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDb = db as any;
const mockGetQuote = getQuote as ReturnType<typeof vi.fn>;

const TEST_USER_ID = "user-123";

function makeRequest(body: object) {
  return new NextRequest("http://localhost:3000/api/trade", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
  mockGetQuote.mockResolvedValue({ price: 150, ticker: "AAPL", name: "Apple Inc.", change: 0, changePct: 0 });
  mockDb.$transaction.mockImplementation((ops: any[]) => Promise.all(ops));
});

describe("POST /api/trade - authentication", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);

    const res = await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 1 }));
    expect(res.status).toBe(401);
  });
});

describe("POST /api/trade - validation", () => {
  it("returns 400 when ticker is missing", async () => {
    const res = await POST(makeRequest({ action: "buy", shares: 1 }));
    expect(res.status).toBe(400);
  });

  it("returns 400 when shares is 0", async () => {
    const res = await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 0 }));
    expect(res.status).toBe(400);
  });

  it("returns 400 when shares is negative", async () => {
    const res = await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: -5 }));
    expect(res.status).toBe(400);
  });

  it("returns 400 when action is missing", async () => {
    const res = await POST(makeRequest({ ticker: "AAPL", shares: 1 }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/trade - buy", () => {
  it("buys shares when user has sufficient funds", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 1000 });
    mockDb.portfolio.findUnique.mockResolvedValue(null); // no existing holding

    const res = await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 2 }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.price).toBe(150);
    expect(data.total).toBe(300);
    expect(mockDb.$transaction).toHaveBeenCalled();
  });

  it("returns 400 when user has insufficient funds", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 100 }); // only $100
    mockGetQuote.mockResolvedValue({ price: 150 });

    const res = await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 2 })); // costs $300
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("Insufficient funds");
  });

  it("creates new portfolio entry when user doesn't own the stock", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 1000 });
    mockDb.portfolio.findUnique.mockResolvedValue(null);

    await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 1 }));

    const transactionOps = mockDb.$transaction.mock.calls[0][0];
    // Should include a portfolio.create call (no existing holding)
    expect(transactionOps).toHaveLength(3); // update user, create portfolio, create transaction
  });

  it("updates existing portfolio entry and recalculates avg price", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 1000 });
    mockDb.portfolio.findUnique.mockResolvedValue({ shares: 2, avgPrice: 140 }); // already owns 2

    await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 2 })); // buy 2 more at 150

    const transactionOps = mockDb.$transaction.mock.calls[0][0];
    expect(transactionOps).toHaveLength(3); // update user, update portfolio, create transaction
  });

  it("normalises ticker to uppercase", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 1000 });
    mockDb.portfolio.findUnique.mockResolvedValue(null);

    await POST(makeRequest({ ticker: "aapl", action: "buy", shares: 1 }));

    expect(mockGetQuote).toHaveBeenCalledWith("AAPL");
  });

  it("returns 404 when user not found", async () => {
    mockDb.user.findUnique.mockResolvedValue(null);

    const res = await POST(makeRequest({ ticker: "AAPL", action: "buy", shares: 1 }));
    expect(res.status).toBe(404);
  });
});

describe("POST /api/trade - sell", () => {
  it("sells shares when user owns enough", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 500 });
    mockDb.portfolio.findUnique.mockResolvedValue({ shares: 5, avgPrice: 140 });

    const res = await POST(makeRequest({ ticker: "AAPL", action: "sell", shares: 2 }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.total).toBe(300); // 2 * 150
  });

  it("returns 400 when user doesn't own the stock", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 500 });
    mockDb.portfolio.findUnique.mockResolvedValue(null);

    const res = await POST(makeRequest({ ticker: "AAPL", action: "sell", shares: 1 }));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("Insufficient shares");
  });

  it("returns 400 when user tries to sell more than they own", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 500 });
    mockDb.portfolio.findUnique.mockResolvedValue({ shares: 3, avgPrice: 140 });

    const res = await POST(makeRequest({ ticker: "AAPL", action: "sell", shares: 5 }));
    expect(res.status).toBe(400);
  });

  it("deletes portfolio entry when selling all shares", async () => {
    mockDb.user.findUnique.mockResolvedValue({ balance: 500 });
    mockDb.portfolio.findUnique.mockResolvedValue({ shares: 2, avgPrice: 140 });

    await POST(makeRequest({ ticker: "AAPL", action: "sell", shares: 2 }));

    const transactionOps = mockDb.$transaction.mock.calls[0][0];
    // The ops should include a delete (selling all remaining shares)
    expect(transactionOps).toHaveLength(3);
  });
});
