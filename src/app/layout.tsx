import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/data/store";
import { Shell } from "@/components/shell/Shell";

export const metadata: Metadata = { title: "Trading Command Center", description: "Private day-trading journal, analytics and risk headquarters" };
export const viewport: Viewport = { themeColor: "#020405", width: "device-width", initialScale: 1 };

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StoreProvider><Shell>{children}</Shell></StoreProvider>
      </body>
    </html>
  );
}
