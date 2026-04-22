import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getQuote } from "@/lib/stocks";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;
  const body = await req.json();
  const { ticker, action, shares } = body as { ticker: string; action: "buy" | "sell"; shares: number };

  if (!ticker || !action || !shares || shares < 1) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const upperTicker = ticker.toUpperCase();
  const quote = await getQuote(upperTicker);
  const price = quote.price;
  const total = price * shares;

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (action === "buy") {
    if (user.balance < total) {
      return NextResponse.json({ error: "Insufficient funds" }, { status: 400 });
    }

    const existing = await db.portfolio.findUnique({ where: { userId_ticker: { userId, ticker: upperTicker } } });

    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { balance: { decrement: total } } }),
      existing
        ? db.portfolio.update({
            where: { userId_ticker: { userId, ticker: upperTicker } },
            data: {
              shares: { increment: shares },
              avgPrice: (existing.avgPrice * existing.shares + total) / (existing.shares + shares),
            },
          })
        : db.portfolio.create({
            data: { userId, ticker: upperTicker, shares, avgPrice: price },
          }),
      db.transaction.create({
        data: { userId, type: "BUY", ticker: upperTicker, shares, price, amount: total },
      }),
    ]);
  } else {
    const holding = await db.portfolio.findUnique({ where: { userId_ticker: { userId, ticker: upperTicker } } });
    if (!holding || holding.shares < shares) {
      return NextResponse.json({ error: "Insufficient shares" }, { status: 400 });
    }

    const ops = [
      db.user.update({ where: { id: userId }, data: { balance: { increment: total } } }),
      holding.shares === shares
        ? db.portfolio.delete({ where: { userId_ticker: { userId, ticker: upperTicker } } })
        : db.portfolio.update({
            where: { userId_ticker: { userId, ticker: upperTicker } },
            data: { shares: { decrement: shares } },
          }),
      db.transaction.create({
        data: { userId, type: "SELL", ticker: upperTicker, shares, price, amount: total },
      }),
    ];

    await db.$transaction(ops);
  }

  return NextResponse.json({ success: true, price, total });
}
