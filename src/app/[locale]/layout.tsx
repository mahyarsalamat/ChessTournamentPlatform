import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Navigation } from "@/components/navigation";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { Footer, Header } from "@/components/shell";
import { ToastProvider } from "@/components/toast";
import { SessionProvider } from "@/lib/auth/client";
import { getCurrentUser } from "@/lib/auth/session";
import { getCalendar } from "@/lib/calendar";
import { SITE_NAME } from "@/lib/site";
import { ThemeScript } from "@/components/theme-toggle";
import { palette } from "@/lib/theme";
import "../globals.css";
import "../chessground/chessground.base.css";
import "../chessground/chessground.cburnett.css";
import "../chessground/chessground.theme.css";

const vazirmatn = localFont({
  src: [
    { path: "../fonts/Vazirmatn-Regular.woff2", weight: "400" },
    { path: "../fonts/Vazirmatn-Bold.woff2", weight: "700" },
  ],
  variable: "--font-vazirmatn",
  display: "swap",
});

export const viewport: Viewport = { viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
    applicationName: SITE_NAME,
    icons: { apple: "/icons/apple-touch-icon.png" },
    openGraph: { siteName: SITE_NAME },
  };
}

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();
  const calendar = await getCalendar(locale);
  const t = await getTranslations("common");
  const user = await getCurrentUser();
  const sessionUser = user ? { id: user.id, username: user.username, role: user.role } : null;
  return (
    <html
      lang={locale}
      dir={locale === "fa" ? "rtl" : "ltr"}
      data-theme="light"
      data-palette={palette}
      className={vazirmatn.variable}
      suppressHydrationWarning
    >
      <head><ThemeScript /></head>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <SessionProvider user={sessionUser}>
            <ToastProvider>
              <a href="#main" className="sr-only focus:fixed focus:start-4 focus:top-4 focus:z-20 focus:not-sr-only focus:rounded-md focus:bg-card focus:p-3">
                {t("skip")}
              </a>
              <Header calendar={calendar} />
              <main id="main" tabIndex={-1} className="shell grid flex-1 place-items-center py-10">
                {children}
              </main>
              <Footer />
              <InstallPrompt />
              <ServiceWorkerRegister />
              <Navigation mobile />
            </ToastProvider>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
