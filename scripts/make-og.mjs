// Generates the Open Graph image at public/og.png.
// Run with: node scripts/make-og.mjs
// Uses sharp, which is installed alongside Next.js.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await mkdir(path.join(root, "public"), { recursive: true });

const font = "Segoe UI, Helvetica Neue, Arial, sans-serif";
const mono = "Consolas, Menlo, monospace";
let dots = "";
for (let y = 24; y < 630; y += 28) for (let x = 24; x < 1200; x += 28) dots += `<circle cx="${x}" cy="${y}" r="1.4" fill="#1b1340" opacity=".13"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="spectrum" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b2bff"/><stop offset=".3" stop-color="#3f7dff"/><stop offset=".55" stop-color="#00c2ff"/><stop offset=".8" stop-color="#3fe6a8"/><stop offset="1" stop-color="#b6ff3c"/></linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5b2bff"/><stop offset=".3" stop-color="#3f7dff"/><stop offset=".55" stop-color="#00c2ff"/><stop offset=".8" stop-color="#3fe6a8"/><stop offset="1" stop-color="#b6ff3c"/></linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation="20"/><feOffset dy="16"/><feComponentTransfer><feFuncA type="linear" slope=".18"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1200" height="630" fill="#fbfbfe"/>
  ${dots}
  <g transform="translate(72 70) scale(2.25)">
    <rect width="32" height="32" rx="8" fill="url(#spectrum)"/><rect x="5.5" y="14.5" width="21" height="3" rx="1.5" fill="#fff" fill-opacity=".55"/><rect x="8" y="10" width="5" height="12" rx="2.5" fill="#fff"/><rect x="19" y="10" width="5" height="12" rx="2.5" fill="#10082e" stroke="#fff" stroke-width="1.5"/>
  </g>
  <text x="164" y="121" font-family="${font}" font-size="40" font-weight="700" fill="#14102b">Gradient<tspan fill="#5b2bff">Lab</tspan></text>
  <text font-family="${font}" font-size="66" font-weight="800" fill="#14102b" letter-spacing="-2">
    <tspan x="72" y="268">Mix your CSS</tspan>
    <tspan x="72" y="344" fill="#5b2bff">by eye.</tspan>
    <tspan x="72" y="420">Copy it by the line.</tspan>
  </text>
  <text x="72" y="486" font-family="${font}" font-size="24" fill="#55516b">Free gradient, mesh, shadow, glass and shape generator.</text>
  <text x="72" y="522" font-family="${font}" font-size="24" fill="#55516b">Runs in your browser. Nothing is uploaded.</text>
  <g filter="url(#shadow)"><rect x="700" y="96" width="428" height="438" rx="28" fill="#fff"/></g>
  <rect x="700" y="96" width="428" height="438" rx="28" fill="none" stroke="#e3e1ee"/>
  <rect x="718" y="114" width="392" height="230" rx="18" fill="url(#spectrum)"/>
  <rect x="734" y="368" width="360" height="30" rx="8" fill="url(#bar)"/>
  <g stroke="#fff" stroke-width="3">
    <rect x="726" y="386" width="16" height="24" rx="5" fill="#5b2bff"/><rect x="924" y="386" width="16" height="24" rx="5" fill="#00c2ff"/><rect x="1086" y="386" width="16" height="24" rx="5" fill="#b6ff3c"/>
  </g>
  <rect x="718" y="432" width="392" height="84" rx="14" fill="#f3f2f9"/>
  <text font-family="${mono}" font-size="17" fill="#14102b">
    <tspan x="736" y="466">background: <tspan fill="#5b2bff">linear-gradient</tspan>(</tspan>
    <tspan x="736" y="494">  135deg in oklch, #5b2bff, …);</tspan>
  </text>
</svg>`;

const out = path.join(root, "public", "og.png");
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log("wrote", path.relative(root, out));
