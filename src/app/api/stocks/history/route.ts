import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getHistory } from "@/lib/stocks";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ticker = req.nextUrl.searchParams.get("ticker");
  const range = req.nextUrl.searchParams.get("range") ?? "1mo";

  if (!ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  try {
    const history = await getHistory(ticker.toUpperCase(), range as "1d" | "5d" | "1mo" | "3mo" | "1y");
    return NextResponse.json(history);
  } catch {
    return NextResponse.json({ error: "Failed to fetch history" }, { status: 500 });
  }
}
