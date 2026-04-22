import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/deposit/route";
import { NextRequest } from "next/server";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    user: { update: vi.fn() },
    transaction: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import { auth } from "@/auth";
import { db } from "@/lib/db";

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDb = db as any;
const TEST_USER_ID = "user-123";

function makeRequest(body: object) {
  return new NextRequest("http://localhost:3000/api/deposit", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.mockResolvedValue({ user: { id: TEST_USER_ID } });
  mockDb.$transaction.mockImplementation((ops: any[]) => Promise.all(ops));
});

describe("POST /api/deposit", () => {
  it("returns 401 when not authenticated", async () => {
    mockAuth.mockResolvedValue(null);
    const res = await POST(makeRequest({ amount: 500 }));
    expect(res.status).toBe(401);
  });

  it("deposits valid amount successfully", async () => {
    const res = await POST(makeRequest({ amount: 500 }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(mockDb.$transaction).toHaveBeenCalled();
  });

  it("returns 400 for zero amount", async () => {
    const res = await POST(makeRequest({ amount: 0 }));
    expect(res.status).toBe(400);
  });

  it("returns 400 for negative amount", async () => {
    const res = await POST(makeRequest({ amount: -100 }));
    expect(res.status).toBe(400);
  });

  it("returns 400 for amount exceeding $1,000,000", async () => {
    const res = await POST(makeRequest({ amount: 1_000_001 }));
    expect(res.status).toBe(400);
  });

  it("allows exactly $1,000,000", async () => {
    const res = await POST(makeRequest({ amount: 1_000_000 }));
    expect(res.status).toBe(200);
  });

  it("returns 400 for non-numeric amount", async () => {
    const res = await POST(makeRequest({ amount: "lots" }));
    expect(res.status).toBe(400);
  });

  it("returns 400 when amount is missing", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
  });

  it("records a DEPOSIT transaction", async () => {
    await POST(makeRequest({ amount: 250 }));

    const ops = mockDb.$transaction.mock.calls[0][0];
    // ops[1] is the transaction.create call
    expect(ops).toHaveLength(2);
  });
});
