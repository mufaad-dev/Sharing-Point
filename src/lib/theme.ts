/**
 * Two colors in, a full dark and light palette out. The admin picks an accent (buttons, time
 * left) and a background; everything else follows from those in OKLCH, where equal steps look
 * equally large whatever the hue. Text and accents are pushed until they're readable, so no
 * choice can produce a site nobody can use.
 */
export const DEFAULT_ACCENT = "#ffc845";
export const DEFAULT_BASE = "#0e2b30";

export const HEX_COLOR = /^#[0-9a-f]{6}$/;

export interface Theme {
  ground: string;
  surface: string;
  raised: string;
  line: string;
  text: string;
  muted: string;
  tick: string;
  spent: string;
  mine: string;
  code: string;
  action: string;
  "action-hover": string;
  "on-action": string;
  "hl-keyword": string;
}

/** The hand-picked original, used as long as nobody changes the colors. */
const ORIGINAL: { dark: Theme; light: Theme } = {
  dark: {
    ground: "#0e2b30",
    surface: "#153a40",
    raised: "#1e4b52",
    line: "#2d6068",
    text: "#ebf4f2",
    muted: "#a3c3c0",
    tick: "#ffc845",
    spent: "#2d6068",
    mine: "#22565f",
    code: "#0a2125",
    action: "#ffc845",
    "action-hover": "#ffd772",
    "on-action": "#10272b",
    "hl-keyword": "#ffc845",
  },
  light: {
    ground: "#e4edec",
    surface: "#ffffff",
    raised: "#eff5f4",
    line: "#bccfce",
    text: "#0e2b30",
    muted: "#486568",
    tick: "#0d6976",
    spent: "#bccfce",
    mine: "#cbe4e2",
    code: "#f3f8f7",
    action: "#ffc845",
    "action-hover": "#ffd772",
    "on-action": "#10272b",
    "hl-keyword": "#8a3c9c",
  },
};

export const PRESETS: { name: string; accent: string; base: string }[] = [
  { name: "Meter", accent: DEFAULT_ACCENT, base: DEFAULT_BASE },
  { name: "Harbor", accent: "#5cc8ff", base: "#14213d" },
  { name: "Orchard", accent: "#b7e36a", base: "#1c2b1e" },
  { name: "Plum", accent: "#ff9ec7", base: "#2e1a33" },
  { name: "Brick", accent: "#ff8552", base: "#2f1f1b" },
  { name: "Slate", accent: "#ffffff", base: "#20242b" },
];

type Lch = [l: number, c: number, h: number];

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const channels = (hex: string) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

function toLch(hex: string): Lch {
  const [r, g, b] = channels(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}

function linearOf([L, C, h]: Lch) {
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Colors a screen can't show lose saturation until it can. */
function toHex([L, C, h]: Lch): string {
  let rgb = linearOf([L, C, h]);
  for (let c = C; c > 0 && rgb.some((v) => v < -0.001 || v > 1.001); ) {
    c -= 0.004;
    rgb = linearOf([L, Math.max(0, c), h]);
  }
  return `#${rgb
    .map((v) =>
      Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** Moves a color lighter or darker until it stands out enough from what's behind it. */
function readable(hex: string, behind: string, ratio: number, step: number): string {
  let [l, c, h] = toLch(hex);
  let out = hex;
  while (contrast(out, behind) < ratio && l > 0 && l < 1) {
    l = Math.min(1, Math.max(0, l + step));
    out = toHex([l, c, h]);
  }
  return out;
}

export function themeVars(accent: string, base: string): { dark: Theme; light: Theme } {
  if (accent === DEFAULT_ACCENT && base === DEFAULT_BASE) return ORIGINAL;

  const [baseL, baseC, h] = toLch(base);
  const c = Math.min(baseC, 0.075);
  const l = Math.min(0.31, Math.max(0.14, baseL));
  const d = (lift: number, chroma = 1) => toHex([l + lift, c * chroma, h]);
  const p = (lightness: number, chroma: number) => toHex([lightness, c * chroma, h]);

  const button = (ground: string, step: number) => {
    const action = readable(accent, ground, 1.35, step);
    const dark = toHex([0.22, Math.min(c, 0.03), h]);
    const [al, ac, ah] = toLch(action);
    return {
      action,
      "action-hover": toHex([al > 0.93 ? al - 0.06 : al + 0.04, ac * 0.9, ah]),
      "on-action": contrast(dark, action) >= 4.5 || contrast(dark, action) > contrast("#ffffff", action) ? dark : "#ffffff",
    };
  };

  const ground = d(0);
  const darkTick = readable(accent, d(0.055, 1.2), 3.2, 0.02);
  const lightGround = p(0.94, 0.28);
  return {
    dark: {
      ground,
      surface: d(0.055, 1.2),
      raised: d(0.115, 1.4),
      line: d(0.187, 1.55),
      text: p(0.96, 0.28),
      muted: p(0.8, 0.95),
      tick: darkTick,
      spent: d(0.187, 1.55),
      mine: d(0.152, 1.6),
      code: d(-0.039, 0.85),
      ...button(ground, 0.02),
      "hl-keyword": darkTick,
    },
    light: {
      ground: lightGround,
      surface: "#ffffff",
      raised: p(0.965, 0.2),
      line: p(0.84, 0.6),
      text: p(0.27, 1),
      muted: p(0.48, 0.95),
      tick: readable(accent, lightGround, 4.6, -0.02),
      spent: p(0.84, 0.6),
      mine: p(0.9, 0.75),
      code: p(0.975, 0.14),
      ...button(lightGround, -0.02),
      "hl-keyword": "#8a3c9c",
    },
  };
}

const declarations = (theme: Theme) =>
  Object.entries(theme)
    .map(([name, value]) => `--${name}:${value}`)
    .join(";");

/** Overrides the variables in globals.css. The extra `html` makes these win whatever the order. */
export function themeCss(accent: string, base: string) {
  const { dark, light } = themeVars(accent, base);
  return `html:root{${declarations(dark)}}html[data-theme="light"]{${declarations(light)}}`;
}

export const styleVars = (theme: Theme) => Object.fromEntries(Object.entries(theme).map(([k, v]) => [`--${k}`, v])) as React.CSSProperties;
