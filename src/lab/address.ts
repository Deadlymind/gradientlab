/** What a link to the lab asks for. */
import { GRADIENT_PRESETS, MESH_PRESETS, meshPresetDesign, presetDesign } from "@/engine/presets";
import { TOOLS, type ToolData, type ToolId, decodeShare, encodeShare } from "@/engine/state";

export type Asked = { kind: "design" | "preset"; item: ToolData } | { kind: "tool"; tool: ToolId } | { kind: "broken" };

/** "#d=" holds a whole design, and older links have it in "?d=". "?preset=" and "?tool=" come from the home page. */
export function readAddress({ hash, search }: Pick<Location, "hash" | "search">): Asked | null {
  const params = new URLSearchParams(search);
  const code = new URLSearchParams(hash.replace(/^#/, "")).get("d") ?? params.get("d");
  if (code !== null) {
    const item = decodeShare(code);
    return item ? { kind: "design", item } : { kind: "broken" };
  }
  const name = params.get("preset");
  if (name !== null) {
    const gradient = GRADIENT_PRESETS.find((preset) => preset.name === name);
    if (gradient) return { kind: "preset", item: { tool: "gradient", data: presetDesign(gradient) } };
    const mesh = MESH_PRESETS.find((preset) => preset.name === name);
    return mesh ? { kind: "preset", item: { tool: "mesh", data: meshPresetDesign(mesh) } } : { kind: "broken" };
  }
  const tool = TOOLS.find((one) => one === params.get("tool"));
  return tool ? { kind: "tool", tool } : null;
}

/**
 * A link with the design behind the # sign, which browsers do not send to the server. It asks for this look of the
 * app, because the classic one does not know links of this kind.
 */
export const linkTo = ({ origin, pathname }: Pick<Location, "origin" | "pathname">, item: ToolData): string => `${origin}${pathname}?look=new#d=${encodeShare(item)}`;
