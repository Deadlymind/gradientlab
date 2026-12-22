/** Finds the one declaration in a piece of CSS that matters: in a bare value as well as in a whole style sheet. */
import { t } from "@/i18n";

export type Declaration = {
  /** Empty when only a value was given. */
  property: string;
  value: string;
  /** The rule it stands in. */
  block: number;
  /** It stands in keyframes, where it only counts for a moment. */
  moment: boolean;
};
export type Found = Declaration & {
  /** What the reader of the result should know about the value. */
  warnings: string[];
  /** Others that fit do not belong to this one. */
  more: boolean;
  /** Everything that stands in the same rule, in its order, and this one among it. */
  rule: readonly Declaration[];
  at: number;
};

/** Splits on a separator that is not inside parentheses. */
export function splitTopLevel(input: string, separator: "," | " "): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    const isSep = separator === "," ? ch === "," : /\s/.test(ch);
    if (isSep && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** What stands in the bracket that opens just before `from`, also when it never closes. */
export function inside(text: string, from: number): string {
  let end = from;
  for (let depth = 1; end < text.length; end++) {
    if (text[end] === "(") depth++;
    else if (text[end] === ")" && --depth === 0) break;
  }
  return text.slice(from, end);
}

const NAMED = /^(--[\w-]+|-?[a-z][a-z0-9-]*)\s*:\s*([\s\S]+)$/i;

/** All declarations, and the values that the same code gives to its variables. */
function readSheet(input: string): { declarations: Declaration[]; known: ReadonlyMap<string, string> } {
  const css = input.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^[ \t]*\/\/.*$/gm, " ");
  const declarations: Declaration[] = [];
  const own = new Map<string, { value: string; block: number }>();
  const initial = new Map<string, string>();
  /** The rules around the current place. The outermost one is the text itself. */
  const open = [{ block: 0, moment: false, variable: "" }];
  let [blocks, depth, address] = [0, 0, 0];
  let [text, quote] = ["", ""];

  const end = () => {
    const written = text.trim();
    text = "";
    // A bracket that was never closed ends here too, except in an address, where a semicolon is a part of it.
    depth = 0;
    address = 0;
    if (!written) return;
    const { block, moment, variable } = open[open.length - 1];
    const named = NAMED.exec(written);
    const property = !named ? "" : named[1].startsWith("--") ? named[1] : named[1].toLowerCase();
    // In a script the value stands in quotes.
    const value = (named ? named[2] : written).replace(/!important\s*$/i, "").trim().replace(/^(["'])([^"']*)\1,?$/, "$2");
    declarations.push({ property, value, block, moment });
    if (variable && property === "initial-value") initial.set(variable, value);
    // The first rule counts, because the later ones are for a dark page or a pointer above it.
    if (property.startsWith("--") && !moment && (own.get(property)?.block ?? block) === block) own.set(property, { value, block });
  };

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      text += ch;
      if (ch === "\\") text += css[++i] ?? "";
      else if (ch === quote || ch === "\n") quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      text += ch;
    } else if (ch === "(") {
      depth++;
      if (!address && text.slice(-3).toLowerCase() === "url") address = depth;
      text += ch;
    } else if (ch === ")") {
      if (address === depth) address = 0;
      depth = Math.max(0, depth - 1);
      text += ch;
    } else if (address) text += ch;
    else if (ch === ";") end();
    else if (ch === "{") {
      const rule = text.trim();
      const outer = open[open.length - 1];
      open.push({ block: ++blocks, moment: outer.moment || /^@(-\w+-)?keyframes\b/i.test(rule), variable: /^@property\s+(--[\w-]+)/i.exec(rule)?.[1] ?? "" });
      text = "";
      depth = 0;
    } else if (ch === "}") {
      end();
      if (open.length > 1) open.pop();
    } else text += ch;
  }
  end();
  return { declarations, known: new Map([...initial, ...[...own].map(([name, { value }]) => [name, value] as const)]) };
}

/** Puts the values in the place of the variables: those the same code gives, else the fallbacks. */
function withVariables(value: string, known: ReadonlyMap<string, string>, warnings: string[]): string {
  let rest = value;
  // A variable that needs itself would never come to an end.
  let turns = 200;
  for (let from = 0; turns > 0 && rest.length < 100_000; turns--) {
    const at = rest.toLowerCase().indexOf("var(", from);
    if (at < 0) break;
    const body = inside(rest, at + 4);
    const end = at + 5 + body.length;
    const [name, ...fallback] = splitTopLevel(body, ",");
    const own = known.get(name);
    if (own === undefined && !fallback.length) {
      from = end;
      continue;
    }
    if (own === undefined) warnings.push(t("“{name}” is not known here, so its fallback was used.", { name }));
    rest = rest.slice(0, at) + (own ?? fallback.join(", ")) + rest.slice(end);
    from = at;
  }
  return rest;
}

export const plainName = (property: string): string => property.replace(/^-(webkit|moz|o|ms)-/, "");
const PREFIXED = /(^|[\s:,(])-(webkit|moz|o|ms)-/i;
/** `background` and `background-image` are one thing. Every variable is one of its own. */
const thing = ({ property, block }: Declaration, index: number): string => (property ? `${block} ${property.startsWith("--") ? property : plainName(property).split("-")[0]}` : `value ${index}`);

/**
 * The declaration that counts among those that fit. Of several rules it is the first one, and inside a rule the last
 * one wins, as in a browser. Variables, keyframes and prefixed fallbacks only count when there is nothing else.
 */
export function findDeclaration(input: string, fits: (one: Declaration) => boolean): Found | null {
  const { declarations, known } = readSheet(input);
  const all = declarations.map((one) => {
    const warnings: string[] = [];
    return { ...one, value: withVariables(one.value, known, warnings), warnings };
  });
  let some = all.filter(fits);
  for (const better of [(one: Declaration) => !one.moment, (one: Declaration) => !one.property.startsWith("--"), (one: Declaration) => !PREFIXED.test(`${one.property}:${one.value}`)]) {
    const kept = some.filter(better);
    if (kept.length) some = kept;
  }
  if (!some.length) return null;
  const things = some.map(thing);
  const chosen = some[things.lastIndexOf(things[0])];
  const rule = all.filter((one) => one.block === chosen.block);
  return { ...chosen, more: things.some((one) => one !== things[0]), rule, at: rule.indexOf(chosen) };
}
