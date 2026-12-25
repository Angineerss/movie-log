import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Tabs } from "@/components/tabs";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "@fontsource-variable/noto-serif-kr";
import "./globals.css";

export const metadata: Metadata = { title: "Movie log", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#060607", colorScheme: "dark", viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Tabs />
      </body>
    </html>
  );
}
