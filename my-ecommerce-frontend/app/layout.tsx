import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { SITE_URL } from "@/src/lib/site";
import { ThemeProvider } from "@/components/ThemeProvider";
import SmoothScroll from "@/components/SmoothScroll";
import SlideOutCart from "@/components/SlideOutCart";
import SlideOutNav from "@/components/SlideOutNav";
import BottomNav from "@/components/BottomNav";
import { NotificationProvider } from "@/src/context/NotificationContext";
import { AuthProvider } from "@/src/context/AuthContext";
import { PasswordChangeGuard } from "@/components/PasswordChangeGuard";
import { ErrorReporter } from "@/components/ErrorReporter";
import { LanguageProvider } from "@/src/context/LanguageContext";
import Toaster from "@/components/Toaster";
import CartFlyAnimation from "@/components/CartFlyAnimation";
import PWARegistration from "@/components/PWARegistration";
import InstallBanner from "@/components/InstallBanner";
import InstallModal from "@/components/InstallModal";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const viewport: Viewport = {
  themeColor: "#0f0f11",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  // Lets pages use relative URLs in link previews and canonical links
  metadataBase: new URL(SITE_URL),
  title: "Slay by Humu - Luxury Storefront",
  description: "Curated excellence crafted for those who demand the finest.",
  // The link preview for pages that don't set their own
  openGraph: {
    type: "website",
    siteName: "Slay by Humu",
    locale: "en_GH",
    title: "Slay by Humu - Luxury Storefront",
    description: "Luxury raw and virgin hair, wigs and bundles, delivered across Ghana.",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Slay by Humu",
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${playfair.variable} font-sans min-h-full flex flex-col bg-brand-bg text-brand-text transition-colors duration-500`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <NotificationProvider>
            <PWARegistration />
            <ErrorReporter />
            <AuthProvider>
              <LanguageProvider>
                <SmoothScroll>
                  <PasswordChangeGuard>{children}</PasswordChangeGuard>
                  <SlideOutCart />
                  <SlideOutNav />
                  <BottomNav />
                  <CartFlyAnimation />
                </SmoothScroll>
              </LanguageProvider>
            </AuthProvider>
            <Toaster />
            <InstallBanner />
            <InstallModal />
          </NotificationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
