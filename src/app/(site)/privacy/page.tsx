import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "GradientLab generates CSS, PNG and SVG entirely in your browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "GradientLab never receives your designs. Every gradient, shadow, glass panel and shape is computed by code running inside your own browser tab. We have no servers that process designs, no database and no user accounts.",
    ],
  },
  {
    title: "What happens to your designs",
    body: [
      "The code you copy and the PNG and SVG files you export are generated locally and handed to you through your browser's clipboard and download features.",
      "CSS that you paste into the Paste CSS dialog is read by a parser that runs on your device. It is not sent anywhere.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "GradientLab does not collect, store or transmit your designs, the CSS you paste, or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your designs.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "GradientLab does not use tracking or advertising cookies. Three things are saved in your browser's local storage so they persist between visits: your light or dark theme preference, the design you were last working on, and the favourites you choose to save. They stay on your device, and you can remove them at any time by clearing site data in your browser settings.",
    ],
  },
  {
    title: "Share links",
    body: [
      "When you press Share, the design is encoded into the link itself (the part after “?d=”). Nothing is uploaded to create it. Anyone you send the link to can see and edit a copy of that design, and the server that hosts the site may see the link in its access log when it is opened, as with any web address. Do not put anything confidential in the sample text of a design you share.",
    ],
  },
  {
    title: "Clipboard access",
    body: [
      "Copy buttons write to your clipboard only when you press them. GradientLab never reads your clipboard: to bring CSS in, you paste it yourself into the Paste CSS dialog.",
    ],
  },
  {
    title: "Third parties",
    body: ["No third-party analytics, advertising or tracking scripts are loaded by the application. Fonts are bundled with the site and served from the same host."],
  },
  {
    title: "Working offline",
    body: ["Once the lab has loaded you can disconnect from the internet and keep working. This is a simple way to verify that nothing is sent anywhere."],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-mono text-xs tracking-[0.14em] text-brand uppercase">Privacy</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 18, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px]">
          <strong>Your designs stay on your device.</strong> GradientLab has no backend: it cannot see, store or share what you make.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
