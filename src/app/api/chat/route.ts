import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getQuote } from "@/lib/stocks";
import { runChat, type ChatMessage } from "@/lib/gemini";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { messages } = (await req.json()) as { messages: ChatMessage[] };
  if (!messages?.length) {
    return NextResponse.json({ error: "messages required" }, { status: 400 });
  }

  // Fetch portfolio so the model always has current context
  const [user, holdings] = await Promise.all([
    db.user.findUnique({ where: { id: session.user.id }, select: { balance: true } }),
    db.portfolio.findMany({ where: { userId: session.user.id } }),
  ]);

  const holdingsWithPrices = await Promise.all(
    holdings.map(async (h) => {
      const quote = await getQuote(h.ticker);
      return { ticker: h.ticker, shares: h.shares, avgPrice: h.avgPrice, currentPrice: quote.price };
    })
  );

  const portfolio = { balance: user?.balance ?? 0, holdings: holdingsWithPrices };

  // Stream response via Server-Sent Events
  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (data: object) => controller.enqueue(enc.encode(`data: ${JSON.stringify(data)}\n\n`));

      try {
        for await (const chunk of runChat(messages, portfolio)) {
          if (chunk.startsWith("__tool__:")) {
            const toolNames = chunk.replace("__tool__:", "").split(",");
            send({ type: "tool", tools: toolNames });
          } else {
            send({ type: "text", text: chunk });
          }
        }
        send({ type: "done" });
      } catch (err) {
        console.error("Chat error:", err);
        send({ type: "error", message: err instanceof Error ? err.message : String(err) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
