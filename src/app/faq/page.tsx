import Link from "next/link";
import { metaOf } from "../meta";
import { TOPICS } from "./questions";
import "../reading.css";

export const metadata = metaOf(
  "/faq/",
  "FAQ · GradientLab",
  "Answers about GradientLab, the free CSS gradient, shadow and glass generator: privacy, colour spaces, smooth gradients, mesh gradients, layered shadows, pasting CSS and export formats.",
);

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: TOPICS.flatMap(({ list }) => list).map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  return (
    <div className="read">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="read-light dawn">
        <h1>Frequently asked questions</h1>
        <p>The fastest way to find out is to open the lab and move a few sliders.</p>
        <Link className="btn" href="/lab/">
          Open the lab
        </Link>
      </div>
      <div className="read-plate">
        {TOPICS.map(({ title, list }) => (
          <section key={title}>
            <h2>{title}</h2>
            {list.map(({ q, a }) => (
              <details key={q}>
                <summary>
                  <h3>{q}</h3>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
