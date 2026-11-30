import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

/**
 * Root metadata for the ShelfSense Neo-Tech frontend.
 * Static export (`output: "export"`) outputs HTML/CSS/JS to `web/out/`,
 * which `server/app.py` serves at `http://localhost:8080`.
 */
export const metadata: Metadata = {
  title: "ShelfSense — Intelligent Shopping Discovery",
  description: "Describe what you're looking for. ShelfSense understands your requirements as you speak.",
};

/**
 * Sets mobile viewport scaling and matches browser UI chrome to Cool Mist (#F1F5FA).
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F1F5FA",
};

/**
 * RootLayout wraps the application.
 * Uses local/installed font stacks configured in `globals.css` rather than
 * external font CDNs so the strict Content-Security-Policy in `server/app.py`
 * (`default-src 'self'`) is never violated.
 */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
