"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useSearchParams, useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { Suspense } from "react";

interface SearchResult {
  ticker: string;
  name: string;
  exchange: string;
}

function SearchContent() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = searchParams.get("q");
    if (!q) return;
    setQuery(q);
    setLoading(true);
    fetch(`/api/stocks/search?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((data) => { setResults(data); setLoading(false); });
  }, [searchParams]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <>
      <Header userName={session?.user?.name} userImage={session?.user?.image} />
      <main className="max-w-6xl mx-auto px-4 py-8 w-full">
        <h1 className="text-2xl font-bold mb-6">Search Stocks</h1>
        <form onSubmit={handleSearch} className="flex gap-3 mb-8">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by company name or ticker…"
            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-blue-500"
            autoFocus
          />
          <button
            type="submit"
            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition-colors"
          >
            Search
          </button>
        </form>

        {loading && <p className="text-gray-400 text-sm">Searching…</p>}

        {!loading && results.length > 0 && (
          <div className="flex flex-col gap-2">
            {results.map((r) => (
              <Link key={r.ticker} href={`/stock/${r.ticker}`}>
                <div className="bg-gray-900 hover:bg-gray-800 rounded-xl p-4 flex items-center justify-between transition-colors cursor-pointer">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{r.ticker}</span>
                      <span className="text-xs bg-gray-700 text-gray-300 px-2 py-0.5 rounded">{r.exchange}</span>
                    </div>
                    <p className="text-sm text-gray-400 mt-0.5">{r.name}</p>
                  </div>
                  <span className="text-gray-500 text-sm">View →</span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {!loading && searchParams.get("q") && results.length === 0 && (
          <p className="text-gray-400">No results found for &quot;{searchParams.get("q")}&quot;</p>
        )}
      </main>
    </>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <SearchContent />
    </Suspense>
  );
}
