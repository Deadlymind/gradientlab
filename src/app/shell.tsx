"use client";

import { Menu, Monitor, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import { type ReactNode, useEffect, useRef } from "react";
import { DesignSwitch } from "@/design/DesignSwitch";
import { t } from "@/i18n";
import { Kit, LoadoutButton } from "@/kit";
import { useAlive } from "@/ui/use-alive";
import { LanguageMenu } from "./language";
import { site } from "./meta";

const pages = [
  { href: "/lab/", title: "The lab" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

function PageLinks() {
  const here = usePathname().replace(/\/?$/, "/");
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} aria-current={here === href ? "page" : undefined}>
      {title}
    </Link>
  ));
}

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const alive = useAlive();
  return (
    <>
      <button type="button" className="icon-button" aria-label="Change theme" title="Change theme" popoverTarget="theme-menu">
        <Sun size={20} aria-hidden="true" className="only-light" />
        <Moon size={20} aria-hidden="true" className="only-dark" />
      </button>
      <div id="theme-menu" popover="auto" className="menu theme-menu" role="group" aria-label="Change theme">
        {THEMES.map(({ value, label, Icon }) => (
          <button key={value} type="button" aria-pressed={alive && theme === value} popoverTarget="theme-menu" popoverTargetAction="hide" onClick={() => setTheme(value)}>
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The pages on a small screen. */
function PageMenu() {
  const menu = useRef<HTMLElement>(null);
  const here = usePathname();
  useEffect(() => {
    if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
  }, [here]);
  return (
    <>
      <button type="button" className="icon-button page-menu-button" aria-label="Menu" popoverTarget="page-menu">
        <Menu size={22} aria-hidden="true" />
      </button>
      <nav ref={menu} id="page-menu" popover="auto" className="menu page-menu" aria-label={t("Menu")} onClick={() => menu.current?.hidePopover()}>
        <PageLinks />
        <DesignSwitch here="new" row />
      </nav>
    </>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#content" className="skip">
        Skip to the content
      </a>
      <header className="top">
        <div className="top-tab top-start">
          <Link href="/" className="brand" translate="no">
            {/* eslint-disable-next-line @next/next/no-img-element -- a drawing of 1 KB */}
            <img src="/kit/icons/gradientlab.svg" alt="" width={32} height={32} />
            {site.name}
          </Link>
          <nav className="top-pages" aria-label="Main">
            <PageLinks />
          </nav>
        </div>
        <div className="top-tab top-end">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <ThemeMenu />
          <PageMenu />
          <LoadoutButton />
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer className="bottom">
        <p className="bottom-promise">Your designs stay on your device.</p>
        <nav aria-label="Footer">
          <Link href="/lab/">Open the lab</Link>
          <Link href="/faq/">FAQ</Link>
          <Link href="/privacy/">Privacy</Link>
          <a href={site.source} target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
          <a href="https://deadlymind.com/loadout" translate="no">
            Loadout
          </a>
        </nav>
      </footer>
      <Kit app="gradientlab" pages={[{ href: "/", title: "Home" }, ...pages]} />
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <Frame>{children}</Frame>
    </ThemeProvider>
  );
}
