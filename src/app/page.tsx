import { readGradient, readMesh } from "@/engine/picture";
import { DeadZone } from "@/home/DeadZone";
import { FromPicture } from "@/home/FromPicture";
import { Hero } from "@/home/Hero";
import { SixWords } from "@/home/SixWords";
import { Wall } from "@/home/Wall";
import { ridges } from "@/home/ridges";
import { site } from "./meta";
import "@/home/home.css";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: site.name,
  description: site.description,
  url: site.url,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function HomePage() {
  // Worked out while the site is built, by the same code that reads a visitor's own picture.
  const picture = ridges();
  const gradient = readGradient(picture);
  const mesh = readMesh(picture);
  if (!gradient || !mesh) throw new Error("The example picture is empty.");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero />
      <DeadZone />
      <FromPicture example={{ gradient, mesh }} />
      <Wall />
      <SixWords />
    </>
  );
}
