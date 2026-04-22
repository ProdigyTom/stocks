"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

interface HeaderProps {
  userName?: string | null;
  userImage?: string | null;
}

export function Header({ userName, userImage }: HeaderProps) {
  const pathname = usePathname();

  return (
    <header className="border-b border-gray-800 bg-gray-900">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-white font-bold text-lg">
            PaperTrade
          </Link>
          <nav className="flex items-center gap-1">
            <Link
              href="/"
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                pathname === "/" ? "bg-gray-700 text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              Portfolio
            </Link>
            <Link
              href="/search"
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                pathname === "/search" ? "bg-gray-700 text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              Search
            </Link>
            <Link
              href="/transactions"
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                pathname === "/transactions" ? "bg-gray-700 text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              History
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          {userImage && (
            <img src={userImage} alt={userName ?? ""} className="w-7 h-7 rounded-full" />
          )}
          <span className="text-sm text-gray-400">{userName}</span>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
