import { GoogleGenerativeAI, SchemaType, type Tool, type FunctionCall } from "@google/generative-ai";
import YahooFinance from "yahoo-finance2";
import { getQuote, getHistory } from "@/lib/stocks";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const yf = new YahooFinance();

// ─── News sources ─────────────────────────────────────────────────────────────
// Add new sources here — each just needs to implement the same interface.

export interface NewsArticle {
  title: string;
  publisher: string;
  url: string;
  publishedAt: string;
}

type NewsSource = (query: string) => Promise<NewsArticle[]>;

const yahooFinanceNews: NewsSource = async (query) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await yf.search(query, { newsCount: 8 }) as any;
  return (result.news ?? []).map((n: any) => ({
    title: n.title ?? "",
    publisher: n.publisher ?? "",
    url: n.link ?? "",
    publishedAt: n.providerPublishTime
      ? new Date(n.providerPublishTime * 1000).toISOString()
      : "",
  }));
};

// Future sources (e.g. Brave Search, NewsAPI) can be appended here
const newsSources: NewsSource[] = [yahooFinanceNews];

async function fetchNews(query: string): Promise<NewsArticle[]> {
  const results = await Promise.allSettled(newsSources.map((src) => src(query)));
  return results
    .filter((r): r is PromiseFulfilledResult<NewsArticle[]> => r.status === "fulfilled")
    .flatMap((r) => r.value)
    .slice(0, 15);
}

// ─── Tool definitions ─────────────────────────────────────────────────────────

export const tools: Tool[] = [
  {
    functionDeclarations: [
      {
        name: "get_stock_quote",
        description: "Get the current price, daily change, and key stats for a stock ticker.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            ticker: { type: SchemaType.STRING, description: "Stock ticker symbol, e.g. AAPL" },
          },
          required: ["ticker"],
        },
      },
      {
        name: "get_stock_history",
        description: "Get historical price data for a stock. Use this to analyse trends.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            ticker: { type: SchemaType.STRING, description: "Stock ticker symbol" },
            range: {
              type: SchemaType.STRING,
              description: "Time range: 1d, 5d, 1mo, 3mo, or 1y",
              format: "enum",
              enum: ["1d", "5d", "1mo", "3mo", "1y"],
            },
          },
          required: ["ticker"],
        },
      },
      {
        name: "get_stock_news",
        description: "Search for recent news articles about a company or market topic.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            query: { type: SchemaType.STRING, description: "Company name, ticker, or topic to search for" },
          },
          required: ["query"],
        },
      },
    ],
  },
];

// ─── Tool executor ────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function executeTool(call: FunctionCall): Promise<any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const args = call.args as any;

  switch (call.name) {
    case "get_stock_quote": {
      const quote = await getQuote(args.ticker.toUpperCase());
      return quote;
    }
    case "get_stock_history": {
      const history = await getHistory(args.ticker.toUpperCase(), args.range ?? "1mo");
      // Summarise instead of returning all data points to save tokens
      const prices = history.map((p) => p.close);
      if (prices.length === 0) return { error: "No data available" };
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const first = prices[0];
      const last = prices[prices.length - 1];
      const changePct = ((last - first) / first) * 100;
      return {
        ticker: args.ticker.toUpperCase(),
        range: args.range ?? "1mo",
        dataPoints: prices.length,
        startPrice: first,
        endPrice: last,
        changePct: changePct.toFixed(2),
        minPrice: min,
        maxPrice: max,
        recentPrices: prices.slice(-5),
      };
    }
    case "get_stock_news": {
      return await fetchNews(args.query);
    }
    default:
      return { error: `Unknown tool: ${call.name}` };
  }
}

// ─── System prompt ────────────────────────────────────────────────────────────

export function buildSystemPrompt(portfolio: {
  balance: number;
  holdings: { ticker: string; shares: number; avgPrice: number; currentPrice: number }[];
}): string {
  const holdingsSummary =
    portfolio.holdings.length === 0
      ? "No stocks currently owned."
      : portfolio.holdings
          .map(
            (h) =>
              `${h.ticker}: ${h.shares} shares @ avg $${h.avgPrice.toFixed(2)}, current $${h.currentPrice.toFixed(2)}`
          )
          .join("\n");

  return `You are an AI stock advisor for PaperTrade, a paper trading app where users invest fake money in real stocks to practice and learn.

Current portfolio context:
- Cash balance: $${portfolio.balance.toFixed(2)}
- Holdings:
${holdingsSummary}

Guidelines:
- Always use your tools to fetch current data before making recommendations — never guess prices or news.
- You may suggest any stock regardless of the user's current balance. They can deposit more funds or sell existing positions.
- Be concise and actionable. Lead with the key insight, then support it with data.
- Remind users this is paper trading practice, not real financial advice.
- When discussing price history, highlight trends, support/resistance levels, and momentum.
- Format numbers clearly (e.g. $142.50, +3.2%).`;
}

// ─── Chat function ────────────────────────────────────────────────────────────

export interface ChatMessage {
  role: "user" | "model";
  content: string;
}

export async function* runChat(
  messages: ChatMessage[],
  portfolio: Parameters<typeof buildSystemPrompt>[0]
): AsyncGenerator<string> {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    tools,
    systemInstruction: buildSystemPrompt(portfolio),
  });

  // Convert to Gemini history format (all but last message)
  const history = messages.slice(0, -1).map((m) => ({
    role: m.role,
    parts: [{ text: m.content }],
  }));

  const chat = model.startChat({ history });
  const lastMessage = messages[messages.length - 1].content;

  // Agentic tool-use loop — keep calling until no more function calls
  let result = await chat.sendMessage(lastMessage);

  while (true) {
    const calls = result.response.functionCalls();
    if (!calls || calls.length === 0) break;

    // Signal to client that we're fetching data
    yield `__tool__:${calls.map((c) => c.name).join(",")}`;

    const toolResults = await Promise.all(calls.map(executeTool));
    const functionResponseParts = calls.map((call, i) => {
      const raw = toolResults[i];
      const response = Array.isArray(raw) ? { results: raw } : raw;
      return { functionResponse: { name: call.name, response } };
    });

    result = await chat.sendMessage(functionResponseParts);
  }

  // Stream the final text response
  const finalText = result.response.text();

  // Simulate streaming by yielding the text (Gemini non-stream already resolved above)
  // Use streaming for the final answer when no tools were called
  yield finalText;
}
