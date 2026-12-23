import { type Hue, type Space, isHex } from "./color";
import { BACKDROPS, CLIP_PRESETS, type ClipDesign, type GlassDesign, MAX_BLOBS, MAX_BOX_SHADOWS, MAX_TEXT_SHADOWS, type MeshDesign, type RadiusDesign, SAMPLE_LABEL, type ShapeDesign, type TextDesign, makeBlob, makeTextShadow } from "./designs";
import { type Finish, MOTION_EASES, MOTION_LOOPS, type Moved, plainFinish } from "./finish";
import { EASES, GRADIENT_TYPES, type GradientDesign, type GradientLayer, HUES, MAX_LAYERS, MAX_STOPS, RADIAL_SIZES, SPACES, makeLayer, makeStop, uid } from "./gradient";
import { GRADIENT_PRESETS, MESH_PRESETS, meshPresetDesign, presetDesign } from "./presets";
import { type ShadowDesign, type ShadowLayer, type TextShadowLayer, makeShadow } from "./shadow";

export const TOOLS = ["gradient", "mesh", "shadow", "text", "glass", "shape"] as const;
export type ToolId = (typeof TOOLS)[number];

export const TOOL_LABELS: Record<ToolId, string> = {
  gradient: "Gradient",
  mesh: "Mesh",
  shadow: "Box shadow",
  text: "Text",
  glass: "Glass",
  shape: "Shape",
};

/**
 * The sample headline that is laid over a gradient or a mesh to see whether it can be read. Not part of the design.
 * Its colour is "auto" or a hex value, and only a colour of one's own can let the light through.
 */
export type TextCheck = { on: boolean; text: string; sample?: boolean; size: number; weight: number; x: number; y: number; color: string; alpha: number };

export const CHECK_LABEL = "Can you read this?";
export const defaultCheck = (): TextCheck => ({ on: false, text: CHECK_LABEL, sample: true, size: 64, weight: 700, x: 50, y: 50, color: "auto", alpha: 1 });

export type LabState = {
  tool: ToolId;
  gradient: GradientDesign;
  mesh: MeshDesign;
  shadow: ShadowDesign;
  text: TextDesign;
  glass: GlassDesign;
  shape: ShapeDesign;
  check: TextCheck;
  /** The saved design that the work in a tool came from, so that it can be brought up to date. */
  from: Partial<Record<ToolId, string>>;
};

export type ToolData = { [K in ToolId]: { tool: K; data: LabState[K] } }[ToolId];

/** The same names on every visit, because this state is also what the server writes into the page. */
function named(state: LabState): LabState {
  let count = 0;
  const names = new Map<string, string>();
  const rename = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(rename);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => {
        if (key !== "id" && key !== "activeId") return [key, rename(inner)];
        const old = String(inner);
        if (!names.has(old)) names.set(old, `d${++count}`);
        return [key, names.get(old)];
      }),
    );
  };
  return rename(state) as LabState;
}

/** What the lab shows on a first visit. */
export function defaultState(): LabState {
  return named({
    tool: "gradient",
    gradient: presetDesign(GRADIENT_PRESETS[0]),
    mesh: meshPresetDesign(MESH_PRESETS[0]),
    shadow: {
      mode: "smooth",
      layers: [makeShadow({ y: 1, blur: 2, alpha: 0.1 }), makeShadow({ y: 8, blur: 24, alpha: 0.16 })],
      elevation: 32,
      lightAngle: 0,
      smoothCount: 5,
      softness: 2,
      intensity: 0.3,
      shadowColor: "#1e1b4b",
      boxColor: "#ffffff",
      canvasColor: "#eef0f6",
      radius: 20,
    },
    text: {
      sample: true,
      text: SAMPLE_LABEL,
      fontSize: 120,
      weight: 800,
      font: "sans",
      letterSpacing: -4,
      color: "#111827",
      bg: "#f8fafc",
      gradientOn: true,
      gradient: makeLayer({ angle: 90, space: "oklch", stops: [makeStop("#5b2bff", 0), makeStop("#ff3d8b", 55), makeStop("#ff9d00", 100)] }),
      shadows: [makeTextShadow({ y: 6, blur: 14, color: "#5b2bff", alpha: 0.28 })],
    },
    glass: { blur: 14, saturation: 170, tint: "#ffffff", tintAlpha: 0.18, borderWidth: 1, borderAlpha: 0.35, radius: 22, noise: 0.08, shadow: true, backdrop: "aurora" },
    shape: {
      mode: "radius",
      radius: { mode: "blob", unit: "px", linked: true, tl: 24, tr: 24, br: 24, bl: 24, top: 34, right: 42, bottom: 62, left: 58 },
      clip: { type: "polygon", points: CLIP_PRESETS[5].points(), cx: 50, cy: 50, r: 45, rx: 48, ry: 34, top: 8, right: 8, bottom: 8, left: 8, round: 24 },
    },
    check: defaultCheck(),
    from: {},
  });
}

// --- Sanitising: share links, opened files and stored work are untrusted input ------------------------------

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const num = (v: unknown, def: number, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const hex = (v: unknown, def: string) => (isHex(v) ? v.toLowerCase() : def);
const bool = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);
const id = (v: unknown) => (typeof v === "string" && /^[\w-]{1,24}$/.test(v) ? v : uid());
/** Two parts with the same name could not be told apart. */
const distinct = <T extends { id: string }>(items: T[], taken = new Set<string>()): T[] =>
  items.map((item) => {
    const one = taken.has(item.id) ? { ...item, id: uid() } : item;
    taken.add(one.id);
    return one;
  });

const some = <T,>(v: unknown, clean: (v: unknown) => T): T | undefined => (v === undefined ? undefined : clean(v));

function cleanMoved(v: unknown): Moved {
  const o = obj(v);
  const moved: Moved = {
    angle: some(o.angle, (n) => num(n, 0, 0, 360)),
    x: some(o.x, (n) => num(n, 50, -50, 150)),
    y: some(o.y, (n) => num(n, 50, -50, 150)),
    color: some(o.color, (c) => hex(c, "#808080")),
    alpha: some(o.alpha, (n) => num(n, 1, 0, 1)),
    pos: some(o.pos, (n) => num(n, 0, 0, 100)),
    size: some(o.size, (n) => num(n, 55, 10, 100)),
  };
  return Object.fromEntries(Object.entries(moved).filter(([, value]) => value !== undefined));
}

/** `ids` are the parts the design has: a movement of anything else is dropped. */
function cleanFinish(r: Raw, ids: ReadonlySet<string>): Finish {
  const plain = plainFinish();
  const grain = obj(r.grain);
  const veil = obj(r.veil);
  const motion = obj(r.motion);
  return {
    grain: { amount: num(grain.amount, 0, 0, 100), size: num(grain.size, 1, 1, 4) },
    veil: { color: hex(veil.color, plain.veil.color), alpha: num(veil.alpha, 0, 0, 1) },
    motion: {
      on: bool(motion.on, false),
      // More than three flashes in a second can be dangerous, and "from the start again" jumps once in each round.
      seconds: num(motion.seconds, plain.motion.seconds, 0.5, 120),
      ease: oneOf(motion.ease, MOTION_EASES, plain.motion.ease),
      loop: oneOf(motion.loop, MOTION_LOOPS, plain.motion.loop),
      to: Object.fromEntries(Object.entries(obj(motion.to)).flatMap(([key, value]) => (ids.has(key) ? [[key, cleanMoved(value)] as const] : [])).filter(([, moved]) => Object.keys(moved).length)),
    },
  };
}

export function cleanLayer(v: unknown): GradientLayer {
  const r = obj(v);
  const d = makeLayer();
  const stops = arr(r.stops, MAX_STOPS).map((s) => {
    const o = obj(s);
    return { id: id(o.id), color: hex(o.color, "#808080"), alpha: num(o.alpha, 1, 0, 1), pos: num(o.pos, 0, 0, 100) };
  });
  return {
    id: id(r.id),
    type: oneOf(r.type, GRADIENT_TYPES, d.type),
    repeating: bool(r.repeating, false),
    visible: bool(r.visible, true),
    angle: num(r.angle, d.angle, 0, 360),
    shape: oneOf(r.shape, ["circle", "ellipse"] as const, d.shape),
    size: oneOf(r.size, RADIAL_SIZES, d.size),
    x: num(r.x, 50, -50, 150),
    y: num(r.y, 50, -50, 150),
    space: oneOf<Space>(r.space, SPACES, "srgb"),
    hue: oneOf<Hue>(r.hue, HUES, "shorter"),
    smooth: bool(r.smooth, false),
    smoothSteps: num(r.smoothSteps, 5, 1, 12),
    ease: oneOf(r.ease, EASES, "ease-in-out"),
    // A share of the turn cannot be more than all of it.
    scale: num(r.scale, 100, 0.5, r.type === "conic" ? 100 : 2000),
    unit: oneOf(r.unit, ["%", "px"] as const, "%"),
    stops: stops.length >= 2 ? stops : d.stops,
  };
}

function cleanGradient(v: unknown): GradientDesign {
  const r = obj(v);
  const taken = new Set<string>();
  const layers = distinct(arr(r.layers, MAX_LAYERS).map(cleanLayer), taken).map((layer) => ({ ...layer, stops: distinct(layer.stops, taken) }));
  if (layers.length === 0) layers.push(makeLayer());
  const activeId = layers.some((l) => l.id === r.activeId) ? (r.activeId as string) : layers[0].id;
  return { layers, activeId, ...cleanFinish(r, new Set(layers.flatMap((layer) => [layer.id, ...layer.stops.map((stop) => stop.id)]))) };
}

function cleanMesh(v: unknown, d: MeshDesign): MeshDesign {
  const r = obj(v);
  const blobs = distinct(
    arr(r.blobs, MAX_BLOBS).map((b) => {
      const o = obj(b);
      return { ...makeBlob(hex(o.color, "#808080"), num(o.x, 50, -20, 120), num(o.y, 50, -20, 120), num(o.size, 55, 10, 100), num(o.alpha, 1, 0, 1)), id: id(o.id) };
    }),
    new Set(["base"]),
  );
  if (blobs.length === 0) return d;
  return { base: hex(r.base, d.base), blobs, activeId: blobs.some((b) => b.id === r.activeId) ? (r.activeId as string) : blobs[0].id, ...cleanFinish(r, new Set(["base", ...blobs.map((blob) => blob.id)])) };
}

export function cleanShadowLayer(v: unknown): ShadowLayer {
  const o = obj(v);
  return { id: id(o.id), x: num(o.x, 0, -200, 200), y: num(o.y, 0, -200, 200), blur: num(o.blur, 0, 0, 300), spread: num(o.spread, 0, -100, 100), color: hex(o.color, "#000000"), alpha: num(o.alpha, 0.2, 0, 1), inset: bool(o.inset, false) };
}

function cleanShadow(v: unknown, d: ShadowDesign): ShadowDesign {
  const r = obj(v);
  return {
    mode: oneOf(r.mode, ["smooth", "layers"] as const, d.mode),
    layers: arr(r.layers, MAX_BOX_SHADOWS).map(cleanShadowLayer),
    elevation: num(r.elevation, d.elevation, 0, 120),
    lightAngle: num(r.lightAngle, 0, 0, 360),
    smoothCount: num(r.smoothCount, d.smoothCount, 2, 8),
    softness: num(r.softness, d.softness, 0.5, 4),
    intensity: num(r.intensity, d.intensity, 0, 1),
    shadowColor: hex(r.shadowColor, d.shadowColor),
    boxColor: hex(r.boxColor, d.boxColor),
    canvasColor: hex(r.canvasColor, d.canvasColor),
    radius: num(r.radius, d.radius, 0, 200),
  };
}

export function cleanTextShadow(v: unknown): TextShadowLayer {
  const o = obj(v);
  return { id: id(o.id), x: num(o.x, 0, -100, 100), y: num(o.y, 0, -100, 100), blur: num(o.blur, 0, 0, 100), color: hex(o.color, "#000000"), alpha: num(o.alpha, 0.3, 0, 1) };
}

function cleanText(v: unknown, d: TextDesign): TextDesign {
  const r = obj(v);
  const text = typeof r.text === "string" ? r.text.slice(0, 80) : d.text;
  return {
    text,
    sample: r.sample === true && text === SAMPLE_LABEL,
    fontSize: num(r.fontSize, d.fontSize, 12, 200),
    weight: num(r.weight, d.weight, 100, 900),
    font: oneOf(r.font, ["sans", "serif", "mono"] as const, "sans"),
    letterSpacing: num(r.letterSpacing, d.letterSpacing, -10, 30),
    color: hex(r.color, d.color),
    bg: hex(r.bg, d.bg),
    gradientOn: bool(r.gradientOn, d.gradientOn),
    gradient: r.gradient ? cleanLayer(r.gradient) : d.gradient,
    shadows: arr(r.shadows, MAX_TEXT_SHADOWS).map(cleanTextShadow),
  };
}

function cleanGlass(v: unknown, d: GlassDesign): GlassDesign {
  const r = obj(v);
  return {
    blur: num(r.blur, d.blur, 0, 60),
    saturation: num(r.saturation, d.saturation, 0, 300),
    tint: hex(r.tint, d.tint),
    tintAlpha: num(r.tintAlpha, d.tintAlpha, 0, 1),
    borderWidth: num(r.borderWidth, d.borderWidth, 0, 8),
    borderAlpha: num(r.borderAlpha, d.borderAlpha, 0, 1),
    radius: num(r.radius, d.radius, 0, 80),
    noise: num(r.noise, d.noise, 0, 0.5),
    shadow: bool(r.shadow, d.shadow),
    backdrop: oneOf(r.backdrop, BACKDROPS, d.backdrop),
  };
}

function cleanShape(v: unknown, d: ShapeDesign): ShapeDesign {
  const r = obj(v);
  const ra = obj(r.radius);
  const c = obj(r.clip);
  const radius: RadiusDesign = {
    mode: oneOf(ra.mode, ["corners", "blob"] as const, d.radius.mode),
    unit: oneOf(ra.unit, ["px", "%"] as const, d.radius.unit),
    linked: bool(ra.linked, d.radius.linked),
    tl: num(ra.tl, d.radius.tl, 0, 400),
    tr: num(ra.tr, d.radius.tr, 0, 400),
    br: num(ra.br, d.radius.br, 0, 400),
    bl: num(ra.bl, d.radius.bl, 0, 400),
    top: num(ra.top, d.radius.top, 0, 100),
    right: num(ra.right, d.radius.right, 0, 100),
    bottom: num(ra.bottom, d.radius.bottom, 0, 100),
    left: num(ra.left, d.radius.left, 0, 100),
  };
  const points = arr(c.points, 40).map((p) => {
    const o = obj(p);
    return { id: id(o.id), x: num(o.x, 50, 0, 100), y: num(o.y, 50, 0, 100) };
  });
  const clip: ClipDesign = {
    type: oneOf(c.type, ["polygon", "circle", "ellipse", "inset"] as const, d.clip.type),
    points: points.length >= 3 ? points : d.clip.points,
    cx: num(c.cx, 50, 0, 100),
    cy: num(c.cy, 50, 0, 100),
    r: num(c.r, 45, 1, 100),
    rx: num(c.rx, 48, 1, 100),
    ry: num(c.ry, 34, 1, 100),
    top: num(c.top, 8, 0, 49),
    right: num(c.right, 8, 0, 49),
    bottom: num(c.bottom, 8, 0, 49),
    left: num(c.left, 8, 0, 49),
    round: num(c.round, 24, 0, 200),
  };
  return { mode: oneOf(r.mode, ["radius", "clip"] as const, d.mode), radius, clip };
}

function cleanCheck(v: unknown): TextCheck {
  const d = defaultCheck();
  if (v === undefined) return d;
  const r = obj(v);
  const text = typeof r.text === "string" ? r.text.slice(0, 80) : d.text;
  return {
    on: bool(r.on, false),
    text,
    sample: r.sample === true && text === CHECK_LABEL,
    size: num(r.size, d.size, 12, 200),
    weight: num(r.weight, d.weight, 100, 900),
    x: num(r.x, 50, 0, 100),
    y: num(r.y, 50, 0, 100),
    color: isHex(r.color) ? r.color.toLowerCase() : "auto",
    alpha: isHex(r.color) ? num(r.alpha, 1, 0, 1) : 1,
  };
}

/** Returns a safe copy of one tool's data, or null when the tool name is unknown. */
export function cleanToolData(tool: unknown, data: unknown): ToolData | null {
  const d = defaultState();
  switch (tool) {
    case "gradient": return { tool, data: cleanGradient(data) };
    case "mesh": return { tool, data: cleanMesh(data, d.mesh) };
    case "shadow": return { tool, data: cleanShadow(data, d.shadow) };
    case "text": return { tool, data: cleanText(data, d.text) };
    case "glass": return { tool, data: cleanGlass(data, d.glass) };
    case "shape": return { tool, data: cleanShape(data, d.shape) };
    default: return null;
  }
}

export function cleanState(v: unknown): LabState {
  const r = obj(v);
  const d = defaultState();
  return {
    tool: oneOf(r.tool, TOOLS, "gradient"),
    gradient: r.gradient ? cleanGradient(r.gradient) : d.gradient,
    mesh: cleanMesh(r.mesh, d.mesh),
    shadow: r.shadow ? cleanShadow(r.shadow, d.shadow) : d.shadow,
    text: r.text ? cleanText(r.text, d.text) : d.text,
    glass: cleanGlass(r.glass, d.glass),
    shape: r.shape ? cleanShape(r.shape, d.shape) : d.shape,
    check: cleanCheck(r.check),
    from: Object.fromEntries(TOOLS.flatMap((tool) => (typeof obj(r.from)[tool] === "string" ? [[tool, String(obj(r.from)[tool]).slice(0, 40)]] : []))),
  };
}

/** Puts a design in the place of the one in its tool. `from` is its name on the shelf, if it has one. */
export function applyToolData(state: LabState, item: ToolData, from?: string): LabState {
  return { ...state, tool: item.tool, [item.tool]: item.data, from: { ...state.from, [item.tool]: from } } as LabState;
}

/** What is in the open tool now has nothing to do with a saved design. */
export const asNew = (state: LabState): LabState => ({ ...state, from: { ...state.from, [state.tool]: undefined } });

// --- Share links ----------------------------------------------------------------------------

function toBase64Url(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): string {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** Packs one tool's design into a URL-safe string for the `?d=` parameter. */
export function encodeShare(item: ToolData): string {
  return toBase64Url(JSON.stringify({ t: item.tool, s: item.data }));
}

export function decodeShare(param: string): ToolData | null {
  try {
    const parsed = obj(JSON.parse(fromBase64Url(param)));
    return cleanToolData(parsed.t, parsed.s);
  } catch {
    return null;
  }
}

// --- What the classic design of the lab keeps in this browser -----------------------------------------
//
// Both designs live at one address and share its storage. What the classic one has kept belongs to it, so it is
// only read here. The one exception is the button that clears everything, on the privacy page.

const CLASSIC = { state: "gradientlab:state:v1", sample: "gradientlab:sampleText:v1", favourites: "gradientlab:favourites:v1" } as const;
type Reads = Pick<Storage, "getItem">;

/** A design as text without the names of its parts, which can be made up anew each time it is read. */
export const plainText = (value: unknown): string => JSON.stringify(value, (key, inner: unknown) => (key === "id" || key === "activeId" ? undefined : inner));

/** The designs in all the tools. Which tool is open, and whether a text is still the example, is no work. */
export const workOf = ({ gradient, mesh, shadow, text, glass, shape }: LabState): string => plainText({ gradient, mesh, shadow, text: { ...text, sample: undefined }, glass, shape });

/** The work that is open in the classic design, or null when nobody has done anything there. */
export function readClassicState(storage: Reads): LabState | null {
  try {
    const raw = storage.getItem(CLASSIC.state);
    if (!raw) return null;
    const state = cleanState(JSON.parse(raw));
    // It notes next to the state whether the text is still the example.
    if (state.text.text === SAMPLE_LABEL && storage.getItem(CLASSIC.sample) === "1") state.text.sample = true;
    // It also keeps its own examples, as soon as it is opened. They differ from these here in one tool.
    const examples = defaultState();
    return workOf(state) === workOf({ ...examples, text: { ...examples.text, fontSize: 72, letterSpacing: -2 } }) ? null : state;
  } catch {
    return null;
  }
}

export function readClassicFavourites(storage: Reads): unknown[] {
  try {
    return arr(JSON.parse(storage.getItem(CLASSIC.favourites) ?? "[]"), 500);
  } catch {
    return [];
  }
}

/** Everything the classic design keeps, letter by letter, so that clearing it can be taken back. */
export const classicSaves = (storage: Reads): Record<string, string> =>
  Object.fromEntries(
    Object.values(CLASSIC).flatMap((key) => {
      const value = storage.getItem(key);
      return value === null ? [] : [[key, value]];
    }),
  );
export const clearClassicSaves = (storage: Pick<Storage, "removeItem">): void => Object.values(CLASSIC).forEach((key) => storage.removeItem(key));
