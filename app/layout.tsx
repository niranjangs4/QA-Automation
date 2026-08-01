import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono, Libre_Baskerville } from "next/font/google";
import "./globals.css";
import { ToastProvider } from '@/components/ui/ToastProvider'
import { OrganizationProvider } from '@/components/organization/OrganizationProvider'
import AppActivityChrome from '@/components/app/AppActivityChrome'
import AuthGate from '@/components/auth/AuthGate'

const displayFont = Libre_Baskerville({
  variable: "--font-libre-baskerville",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const bodyFont = DM_Sans({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "QA-360 — AI-Powered QA Automation Platform",
  description: "Connect your Jira instance and let AI handle the complete QA lifecycle: test case generation, automation scripts, execution, self-healing, and reporting.",
  icons: {
    icon: "/favicon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${bodyFont.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="h-full overflow-hidden"
        suppressHydrationWarning
      >
        <ToastProvider>
          <OrganizationProvider>
            <AuthGate>
              {children}
              <AppActivityChrome />
            </AuthGate>
          </OrganizationProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
