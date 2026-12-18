import type { Metadata } from "next";
import { Suspense } from "react";
import { Workspace } from "@/components/lab/workspace";

export const metadata: Metadata = {
  title: "The lab: gradient, mesh, shadow, text, glass and shape tools",
  description:
    "Build CSS gradients, mesh gradients, layered box shadows, text shadows, gradient text, glass panels, blob border radius and clip-path shapes with a live preview. Copy CSS, custom properties or Tailwind classes.",
  alternates: { canonical: "/lab/" },
};

export default function LabPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1440px] px-5 py-10 text-sm text-muted-foreground">Loading the lab…</div>}>
      <Workspace />
    </Suspense>
  );
}
