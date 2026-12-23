import type { Metadata, Viewport } from "next";
import { Onest, Red_Hat_Display, Red_Hat_Mono, Red_Hat_Text } from "next/font/google";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { SCENE_CSS } from "@/light/scene";
import { LanguageRuntime } from "./language";
import { metaOf, site } from "./meta";
import { Shell } from "./shell";
import "./globals.css";

const display = Red_Hat_Display({ subsets: ["latin"], display: "swap", variable: "--font-red-display" });
const text = Red_Hat_Text({ subsets: ["latin"], display: "swap", variable: "--font-red-text" });
// Only for code, so it does not hold up the page.
const mono = Red_Hat_Mono({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-red-mono" });
// Red Hat has no Cyrillic and no Vietnamese letters. Browsers fetch this one only for a page that needs it.
const onest = Onest({ subsets: ["cyrillic", "vietnamese"], display: "swap", preload: false, variable: "--font-onest" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  ...metaOf("/", "GradientLab — Free CSS gradient, shadow and glass generator"),
  keywords: [...site.keywords],
  applicationName: site.name,
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1430" },
  ],
};

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable} ${onest.variable}`} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <style dangerouslySetInnerHTML={{ __html: SCENE_CSS }} />
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
