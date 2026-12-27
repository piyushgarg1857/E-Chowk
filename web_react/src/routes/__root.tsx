import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Network } from "@capacitor/network";

import { DemoProvider } from "@/lib/e-chowk/store";
import { Toaster } from "@/components/ui/sonner";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "E-Chowk | ई-चौक" },
      { name: "description", content: "Voice-first work and workers marketplace for India." },
      { name: "author", content: "E-Chowk" },
      { name: "theme-color", content: "#0f172a" },
      { property: "og:title", content: "E-Chowk | ई-चौक" },
      {
        property: "og:description",
        content: "Voice-first work and workers marketplace for India.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
      { rel: "manifest", href: "/manifest.json" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const updateBrowser = () => setOffline(!navigator.onLine);
    window.addEventListener("online", updateBrowser);
    window.addEventListener("offline", updateBrowser);
    updateBrowser();

    if (!Capacitor.isNativePlatform()) {
      return () => {
        window.removeEventListener("online", updateBrowser);
        window.removeEventListener("offline", updateBrowser);
      };
    }

    void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: "#f8fafc" }).catch(() => {});
    void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});

    void Network.getStatus()
      .then((s) => setOffline(!s.connected))
      .catch(() => {});
    const netListener = Network.addListener("networkStatusChange", (s) => {
      setOffline(!s.connected);
    });

    const backListener = CapApp.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack && window.location.pathname !== "/") {
        window.history.back();
      } else {
        void CapApp.exitApp();
      }
    });

    return () => {
      window.removeEventListener("online", updateBrowser);
      window.removeEventListener("offline", updateBrowser);
      void netListener.then((handle) => handle.remove());
      void backListener.then((handle) => handle.remove());
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <DemoProvider>
        {offline && (
          <div
            role="status"
            className="fixed bottom-0 inset-x-0 z-50 bg-destructive text-destructive-foreground text-xs font-medium py-2 px-4 text-center shadow-lg"
          >
            इंटरनेट कनेक्शन नहीं है · You are offline. Reconnecting…
          </div>
        )}
        <Outlet />
        <Toaster richColors position="top-right" />
      </DemoProvider>
    </QueryClientProvider>
  );
}