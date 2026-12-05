import type { Metadata } from "next";
import { WorkspaceProvider } from "@/lib/workspace-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "InBFF | AI Creative Studio",
  description: "Generate, test, and scale ad creative with AI",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <WorkspaceProvider>
          {children}
        </WorkspaceProvider>
      </body>
    </html>
  );
}
