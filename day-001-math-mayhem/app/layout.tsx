import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Scanlines, Scenery } from "@/components/scenery";
import { SensoryUIProvider } from "@/components/ui/sensory-ui/config/provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/8bit/tooltip";
import { SOUND_CONFIG } from "@/lib/game-sounds";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MATH MAYHEM",
  description: "A fast, retro 8-bit math game built with 8bitcn",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>
          <Scenery />
          <SensoryUIProvider config={SOUND_CONFIG}>{children}</SensoryUIProvider>
          <Scanlines />
          <Toaster position="bottom-center" />
        </TooltipProvider>
      </body>
    </html>
  );
}
