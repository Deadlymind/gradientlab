import { Lab } from "@/lab/Lab";
import { metaOf } from "../meta";

export const metadata = metaOf(
  "/lab/",
  "The lab: gradient, mesh, shadow, text, glass and shape tools · GradientLab",
  "Build CSS gradients, mesh gradients, layered box shadows, text shadows, gradient text, glass panels, blob border radius and clip-path shapes with a live preview. Copy CSS, custom properties or Tailwind classes.",
);

export default function LabPage() {
  return <Lab />;
}
