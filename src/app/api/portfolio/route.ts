import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getQuote } from "@/lib/stocks";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;

  const [user, holdings] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { balance: true } }),
    db.portfolio.findMany({ where: { userId } }),
  ]);

  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const holdingsWithPrices = await Promise.all(
    holdings.map(async (h) => {
      const quote = await getQuote(h.ticker);
      return {
        ...h,
        currentPrice: quote.price,
        change: quote.change,
        changePct: quote.changePct,
        name: quote.name,
        totalValue: h.shares * quote.price,
        totalCost: h.shares * h.avgPrice,
        gainLoss: h.shares * (quote.price - h.avgPrice),
      };
    })
  );

  const totalStockValue = holdingsWithPrices.reduce((sum, h) => sum + h.totalValue, 0);

  return NextResponse.json({
    balance: user.balance,
    totalAssets: user.balance + totalStockValue,
    holdings: holdingsWithPrices,
  });
}
