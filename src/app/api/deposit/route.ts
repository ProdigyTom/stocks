import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;
  const body = await req.json();
  const amount = Number(body.amount);

  if (!amount || amount <= 0 || amount > 1_000_000) {
    return NextResponse.json({ error: "Invalid amount (max $1,000,000)" }, { status: 400 });
  }

  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { balance: { increment: amount } } }),
    db.transaction.create({ data: { userId, type: "DEPOSIT", amount } }),
  ]);

  return NextResponse.json({ success: true });
}
