"use client";
// A small picture of a design, made from the design itself.
import type { CSSProperties } from "react";
import { FONT_STACKS, clipCss, glassParts, meshCss, radiusCss } from "@/engine/designs";
import { gradientCss, layerCss } from "@/engine/gradient";
import { activeShadows, dropShadowCss, shadowCss, textShadowCss } from "@/engine/shadow";
import type { ToolData } from "@/engine/state";

function inside(item: ToolData): CSSProperties | null {
  switch (item.tool) {
    case "gradient":
    case "mesh":
      return null;
    case "shadow":
      return { width: "46%", height: "46%", backgroundColor: item.data.boxColor, borderRadius: Math.min(10, item.data.radius / 4), boxShadow: shadowCss(activeShadows(item.data).map((one) => ({ ...one, x: one.x / 4, y: one.y / 4, blur: one.blur / 4, spread: one.spread / 4 }))) };
    case "text": {
      const { gradientOn, gradient, color, font, weight, shadows } = item.data;
      const small = shadows.map((one) => ({ ...one, x: one.x / 4, y: one.y / 4, blur: one.blur / 4 }));
      return { font: `${weight} 22px/1.2 ${FONT_STACKS[font]}`, ...(gradientOn ? { color: "transparent", backgroundImage: layerCss(gradient), backgroundClip: "text", WebkitBackgroundClip: "text", filter: small.length ? dropShadowCss(small) : undefined } : { color, textShadow: small.length ? textShadowCss(small) : undefined }) };
    }
    case "glass": {
      const parts = glassParts(item.data);
      return { width: "60%", height: "60%", backgroundColor: parts.tint, border: parts.border, borderRadius: Math.min(12, item.data.radius / 3) };
    }
    case "shape":
      return { width: 40, height: 40, backgroundColor: "currentColor", ...(item.data.mode === "radius" ? { borderRadius: item.data.radius.mode === "corners" && item.data.radius.unit === "px" ? item.data.radius.tl / 4 : radiusCss(item.data.radius) } : { clipPath: clipCss(item.data.clip) }) };
  }
}

function behind(item: ToolData): CSSProperties {
  switch (item.tool) {
    case "gradient":
      return { backgroundImage: gradientCss(item.data) };
    case "mesh":
      return { backgroundColor: item.data.base, backgroundImage: meshCss(item.data) };
    case "shadow":
      return { backgroundColor: item.data.canvasColor };
    case "text":
      return { backgroundColor: item.data.bg };
    case "glass":
      return { backgroundImage: "linear-gradient(120deg, #5b2bff, #ff3d8b 60%, #ffb347)" };
    case "shape":
      return {};
  }
}

export function Thumb({ item, className = "" }: { item: ToolData; className?: string }) {
  const middle = inside(item);
  return (
    <span className={`thumb checks ${className}`} aria-hidden="true" data-preview="">
      <span style={behind(item)}>{middle ? <span style={middle}>{item.tool === "text" ? "Aa" : null}</span> : null}</span>
    </span>
  );
}
