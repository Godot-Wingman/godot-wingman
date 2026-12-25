// Draws the README badges as SVG files. Run it like this:
//
//   bun run scripts/draw-badges.ts <folder> <badge>=<value> [<badge>=<value> ...]
//   bun run scripts/draw-badges.ts docs/images/badges godot=4.5+ license=AGPL-3.0
//
// The workflow .github/workflows/badges.yml draws the badges that change (release, tests).
// Every badge gets two files: <badge>.svg for GitHub's dark theme and <badge>-light.svg.
// The letters are outlines of the Inter typeface at 15 px (SIL Open Font License 1.1), kept in
// badge-letters.json, so a badge looks the same on every computer.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import letterOutlines from "./badge-letters.json" with { type: "json" };

type Theme = "dark" | "light";
type LetterOutlines = Record<string, { width: number; outline: string }>;

interface BadgeDesign {
  label: string;
  color: Record<Theme, string>;
  /** Drawn in a 16 x 16 square. */
  icon: string;
}

const HEIGHT = 24;
const LABEL_START = 23;
const SPACE_BEFORE_VALUE = 5;
const TEXT_BASELINE = 17.3;
const LABEL_COLOR: Record<Theme, string> = { dark: "#9aa4b2", light: "#59636e" };
const FAILED_COLOR: Record<Theme, string> = { dark: "#ff7085", light: "#cf222e" };

const BADGE_DESIGNS: Record<string, BadgeDesign> = {
  release: {
    label: "Release",
    color: { dark: "#8da5f3", light: "#4a5fc1" },
    icon: '<path d="M8 .8 14.6 4 8 7.2 1.4 4zM1 5.4l6.3 3.1v6.7L1 12.1zm14 0v6.7l-6.3 3.1V8.5z"/>',
  },
  tests: {
    label: "Tests",
    color: { dark: "#8eef97", light: "#1a7f37" },
    icon: '<path d="M3.2 1.9c0-.9.9-1.4 1.7-1l8.6 6.1c.7.5.7 1.5 0 2l-8.6 6.1c-.8.4-1.7-.1-1.7-1z"/>',
  },
  godot: {
    label: "Godot",
    color: { dark: "#5fb2ff", light: "#2f74a8" },
    icon: '<path transform="scale(.6667)" d="M9.5598.683c-1.096.244-2.1812.5831-3.1983 1.0951.023.8981.081 1.7582.199 2.6323-.395.253-.81.47-1.178.766-.375.288-.7581.564-1.0971.9011-.6781-.448-1.3962-.869-2.1352-1.2411C1.3532 5.6934.608 6.6186 0 7.6546c.458.7411.936 1.4352 1.4521 2.0942h.014v6.3565c.012 0 .023 0 .035.003l3.8963.376c.204.02.364.184.378.3891l.12 1.7201 3.3994.242.234-1.587c.03-.206.207-.358.415-.358h4.1114c.208 0 .385.152.415.358l.234 1.587 3.3993-.242.12-1.72a.4196.4196 0 01.378-.3891l3.8954-.376c.012 0 .023-.003.035-.003v-.5071h.002V9.7498h.014c.516-.659.994-1.3531 1.4521-2.0942-.608-1.036-1.3541-1.9611-2.1512-2.8192-.739.372-1.4571.793-2.1352 1.2411-.339-.337-.721-.613-1.096-.901-.369-.296-.7841-.5131-1.1781-.7661.117-.8741.175-1.7342.199-2.6323-1.0171-.512-2.1012-.851-3.1983-1.095-.438.736-.838 1.533-1.1871 2.3121-.414-.069-.829-.094-1.2461-.099h-.016c-.417.005-.832.03-1.2461.099-.349-.779-.749-1.576-1.1881-2.3121l.001-.001zM6.4765 9.9889c1.2971 0 2.3492 1.0511 2.3492 2.3482s-1.052 2.3482-2.3492 2.3482c-1.296 0-2.3482-1.051-2.3482-2.3482 0-1.297 1.0511-2.3482 2.3482-2.3482zm11.049 0c1.296 0 2.3482 1.0511 2.3482 2.3482s-1.0511 2.3482-2.3482 2.3482-2.3492-1.051-2.3492-2.3482c0-1.297 1.051-2.3482 2.3492-2.3482zm-10.824.9301c-.861 0-1.559.698-1.559 1.5591s.698 1.5582 1.559 1.5582c.8611 0 1.5592-.698 1.5592-1.5582 0-.86-.697-1.559-1.5591-1.559zm10.598 0c-.8611 0-1.5582.698-1.5582 1.5591s.697 1.5582 1.5581 1.5582c.8611 0 1.5592-.698 1.5592-1.5582 0-.86-.697-1.559-1.5592-1.559zm-5.2985.453c.417 0 .757.308.757.6871v2.1622c0 .379-.339.687-.757.687s-.756-.308-.756-.687V12.059c0-.379.339-.687.756-.687zM1.4601 16.9464c.002.377.006.789.006.871 0 3.7014 4.6944 5.4795 10.5269 5.5005h.014c5.8325-.02 10.5259-1.7991 10.5259-5.5004 0-.084.005-.495.007-.871l-3.5023.338-.121 1.729a.421.421 0 01-.389.3901l-4.1814.296a.4203.4203 0 01-.415-.358l-.238-1.6141h-3.3863l-.238 1.6141a.4192.4192 0 01-.4451.357l-4.1513-.296c-.208-.015-.375-.181-.389-.389l-.12-1.7292-3.5044-.337z"/>',
  },
  license: {
    label: "License",
    color: { dark: "#ffca5f", light: "#8a5a00" },
    icon: '<path fill-rule="evenodd" d="M2.5 2.2C2.5 1.5 3 1 3.7 1H9v4.5h4.5v8.3c0 .7-.5 1.2-1.2 1.2H3.7c-.7 0-1.2-.5-1.2-1.2zM5 8v1.5h6V8zm0 3v1.5h4V11zM10.3 1l3.2 3.2h-3.2z"/>',
  },
};

function drawWords(words: string, start: number, letters: LetterOutlines, color: string) {
  let position = start;
  let outlines = "";
  for (const character of words) {
    const letter = letters[character];
    if (!letter) throw new Error(`badge-letters.json has no outline for "${character}" in "${words}".`);
    if (letter.outline) {
      outlines += `<path transform="translate(${position.toFixed(2)} ${TEXT_BASELINE})" d="${letter.outline}"/>`;
    }
    position += letter.width;
  }
  return { drawing: `<g fill="${color}">${outlines}</g>`, end: position };
}

export function drawBadge(badgeName: string, value: string, theme: Theme): string {
  const design = BADGE_DESIGNS[badgeName];
  if (!design) {
    throw new Error(`Unknown badge "${badgeName}". Known: ${Object.keys(BADGE_DESIGNS).join(", ")}.`);
  }
  if (!value) throw new Error(`The badge "${badgeName}" has no value.`);
  const color = badgeName === "tests" && value === "failing" ? FAILED_COLOR[theme] : design.color[theme];
  const label = drawWords(design.label, LABEL_START, letterOutlines.regular, LABEL_COLOR[theme]);
  const valueText = drawWords(value, label.end + SPACE_BEFORE_VALUE, letterOutlines.semibold, color);
  const width = Math.ceil(valueText.end + 1);
  const title = `${design.label} ${value}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${HEIGHT}" width="${width}" height="${HEIGHT}" role="img" aria-label="${title}"><title>${title}</title><g fill="${color}" transform="translate(0 4)">${design.icon}</g>${label.drawing}${valueText.drawing}</svg>\n`;
}

if (import.meta.main) {
  const [folder, ...badges] = process.argv.slice(2);
  if (!folder || badges.length === 0) {
    throw new Error("Usage: bun run scripts/draw-badges.ts <folder> <badge>=<value> ...");
  }
  mkdirSync(folder, { recursive: true });
  for (const badge of badges) {
    const [badgeName = "", value = ""] = badge.split("=");
    writeFileSync(join(folder, `${badgeName}.svg`), drawBadge(badgeName, value, "dark"));
    writeFileSync(join(folder, `${badgeName}-light.svg`), drawBadge(badgeName, value, "light"));
  }
}
