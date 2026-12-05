"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { clearAllData } from "@/lib/storage/db";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/transactions", label: "Transactions" },
  { href: "/categories", label: "Categories" },
  { href: "/insights", label: "AI Insights" },
];

function confirmDeleteLocalData() {
  toast("Delete all local data?", {
    description: "This removes every imported statement and transaction from this browser. It cannot be undone.",
    duration: 8000,
    action: {
      label: "Delete",
      onClick: async () => {
        await clearAllData();
        toast.success("Local data deleted");
      },
    },
    cancel: { label: "Cancel", onClick: () => {} },
  });
}

export function TopNav() {
  const pathname = usePathname();

  return (
    <header className="border-b border-neutral-200 bg-white/80 backdrop-blur sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-8">
        <Link href="/" className="font-semibold text-[15px] tracking-tight text-neutral-900">
          SpendSense
        </Link>
        <nav className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "press-feedback px-3 py-1.5 rounded-md text-sm font-medium transition-colors duration-150",
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <button
          onClick={confirmDeleteLocalData}
          className="press-feedback ml-auto text-xs text-neutral-400 hover:text-red-500 transition-colors duration-150"
        >
          Delete local data
        </button>
      </div>
    </header>
  );
}
