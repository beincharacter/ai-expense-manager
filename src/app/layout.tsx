import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import { TopNav } from "@/components/shared/top-nav";
import { AppDataProvider } from "@/components/shared/app-data-context";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SpendSense — AI Expense Intelligence",
  description: "Understand where your money goes from your Google Pay statements.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-neutral-900">
        <AppDataProvider>
          <TopNav />
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6">{children}</main>
        </AppDataProvider>
        <Toaster position="bottom-right" toastOptions={{ style: { fontSize: 13 } }} />
      </body>
    </html>
  );
}
