import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "@/app/api/transactions/route";
import { NextRequest } from "next/server";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: { transaction: { findMany: vi.fn(), count: vi.fn() } },
}));

import { auth } from "@/auth";
import { db } from "@/lib/db";

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDb = db as any;
const TEST_USER_ID = "user-123";

function makeRequest(page?: number) {
  const url = page
    ? `http://localhost:3000/api/transactions?page=${page}`
    : "http://localhost:3000/api/transactions";
  return new NextRequest(url);
}

const MOCK_TRANSACTIONS = [
  { id: "t1", type: "BUY", ticker: "AAPL", shares: 2, price: 150, amount: 300, createdAt: new Date() },
  { id: "t2", type: "DEPOSIT", ticker: null, shares: null, price: null, amount: 1000, createdAt: new Date() },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
});

describe("GET /api/transactions", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
  });

  it("returns paginated transactions", async () => {
    mockDb.transaction.findMany.mockResolvedValue(MOCK_TRANSACTIONS);
    mockDb.transaction.count.mockResolvedValue(2);

    const res = await GET(makeRequest());
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.items).toHaveLength(2);
    expect(data.total).toBe(2);
    expect(data.page).toBe(1);
    expect(data.pages).toBe(1);
  });

  it("calculates correct page count", async () => {
    mockDb.transaction.findMany.mockResolvedValue(MOCK_TRANSACTIONS);
    mockDb.transaction.count.mockResolvedValue(45); // 45 / 20 = 3 pages

    const res = await GET(makeRequest());
    const data = await res.json();

    expect(data.pages).toBe(3);
  });

  it("passes correct skip offset for page 2", async () => {
    mockDb.transaction.findMany.mockResolvedValue([]);
    mockDb.transaction.count.mockResolvedValue(25);

    await GET(makeRequest(2));

    expect(mockDb.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 20, take: 20 })
    );
  });

  it("returns empty list when user has no transactions", async () => {
    mockDb.transaction.findMany.mockResolvedValue([]);
    mockDb.transaction.count.mockResolvedValue(0);

    const res = await GET(makeRequest());
    const data = await res.json();

    expect(data.items).toEqual([]);
    expect(data.total).toBe(0);
    expect(data.pages).toBe(0);
  });

  it("orders transactions by createdAt descending", async () => {
    mockDb.transaction.findMany.mockResolvedValue([]);
    mockDb.transaction.count.mockResolvedValue(0);

    await GET(makeRequest());

    expect(mockDb.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: "desc" } })
    );
  });

  it("filters transactions by userId", async () => {
    mockDb.transaction.findMany.mockResolvedValue([]);
    mockDb.transaction.count.mockResolvedValue(0);

    await GET(makeRequest());

    expect(mockDb.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: TEST_USER_ID } })
    );
  });
});
