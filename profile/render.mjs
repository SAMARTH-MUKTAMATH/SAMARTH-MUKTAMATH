import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import subsetFont from "subset-font";
import { percents, streaks } from "./calc.mjs";

const here = (p) => new URL(p, import.meta.url);
const config = JSON.parse(await readFile(here("config.json")));
const real = existsSync(here("data/github.json"));
const data = real ? JSON.parse(await readFile(here("data/github.json"))) : sampleData();

const THEMES = {
  light: { card: "#FBF3EC", border: "#EAD3CC", text: "#1E0B0C", dim: "#7A5E5A", ramp: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"], accent: "#E1141A", face: ["#4A0407", "#9A0B10", "#D9151B", "#EC6E65", "#F4AEA5"] },
  dark: { card: "#140A0B", border: "#2E1A1C", text: "#FBF3EC", dim: "#A98F8B", ramp: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"], accent: "#FF5A5E", face: ["#3A0A0D", "#7A0F15", "#D0151B", "#FF5A5E", "#FFC9C4"] },
};

// ---- helpers

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (n) => n.toLocaleString("en-US");

// Seeded, so a daily run with the same numbers produces the same files.
function seeded(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

function sampleData() {
  const rand = seeded(7);
  const days = Array.from({ length: 365 }, (_, i) => {
    const level = rand() < 0.35 ? 0 : 1 + Math.floor(rand() * 4);
    return { date: new Date(Date.now() - (364 - i) * 864e5).toISOString().slice(0, 10), count: level * 2, level };
  });
  return {
    contributions: 960, prs: 24, issues: 12, stars: 36, repos: 18, followers: 10, days,
    total: days.reduce((n, d) => n + d.count, 0),
    languages: [["TypeScript", "#3178c6", 48], ["JavaScript", "#f1e05a", 27], ["Svelte", "#ff3e00", 15], ["CSS", "#663399", 10]].map(([name, color, size]) => ({ name, color, size })),
  };
}

const fontFile = (w) => readFile(here(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`));
const fonts = { 400: await fontFile(400), 700: await fontFile(700) };

// Every card holds both themes. They share one loop, with the second theme running half a loop behind the first.
const LOOP = 28;
let shift = 0;
const delay = (s) => `style="animation-delay:${+(s + shift).toFixed(2)}s"`;
const box = (x, y, size, fill, extra = "") =>
  `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${size}" height="${size}" rx="${+(size * 0.2).toFixed(2)}" fill="${fill}" ${extra}/>`;
const text = (x, y, size, fill, value, extra = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`;

// Each loop starts on the finished card, clears it, and hands over to the other theme, so a card is never blank on load.
const CSS = `
text{font-family:JBM,ui-monospace,Menlo,Consolas,monospace;white-space:pre}
.b{font-weight:700}
.fade,.pop,.flip,.noise,.rise,.draw,.theme{animation:${LOOP}s ease-in-out both infinite;transform-box:fill-box;transform-origin:center}
.fade{animation-name:fade}.pop{animation-name:pop}.flip{animation-name:flip}.rise{animation-name:rise}
.noise{animation-name:noise;opacity:.28}
.draw{animation-name:draw;stroke-dasharray:1}
.theme{animation-name:theme}.second{opacity:0}
@keyframes theme{0%,23%{opacity:1}31%,73%{opacity:0}81%,100%{opacity:1}}
@keyframes fade{0%,18%{opacity:1}20%,80%{opacity:0}82%,100%{opacity:1}}
@keyframes pop{0%,18%{opacity:1;transform:scale(1)}20%,80%{opacity:0;transform:scale(.3)}82%,100%{opacity:1;transform:scale(1)}}
@keyframes flip{0%,18%{opacity:1;transform:scaleX(1)}20%,80%{opacity:0;transform:scaleX(0)}82%,100%{opacity:1;transform:scaleX(1)}}
@keyframes noise{0%,18%{opacity:.28}20%,80%{opacity:0}82%,86%{opacity:.9}91%,100%{opacity:.28}}
@keyframes rise{0%,18%{opacity:1;transform:translateY(0)}20%{opacity:0;transform:translateY(0)}20.1%,80%{opacity:0;transform:translateY(-40px)}82%,100%{opacity:1;transform:translateY(0)}}
@keyframes draw{0%,18%{opacity:1;stroke-dashoffset:0}20%{opacity:0;stroke-dashoffset:0}20.1%,80%{opacity:0;stroke-dashoffset:1}80.1%{opacity:1}86%,100%{opacity:1;stroke-dashoffset:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

async function card(w, h, title, body, style = "") {
  const shown = [...body.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => [m[0].includes('class="b'), m[1].replace(/<[^>]+>/g, "")]);
  let faces = "";
  for (const weight of [400, 700]) {
    const letters = shown.filter(([bold]) => bold === (weight === 700)).map(([, s]) => s).join("");
    if (!letters) continue;
    const plain = letters.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
    const font = await subsetFont(fonts[weight], plain, { targetFormat: "woff2" });
    faces += `@font-face{font-family:JBM;font-weight:${weight};src:url(data:font/woff2;base64,${font.toString("base64")}) format("woff2")}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><title>${esc(title)}</title><style>${faces}${style}${CSS}</style>${body}</svg>`;
}

function layer(draw, t, second) {
  shift = second ? -LOOP / 2 : 0;
  const [w, h, alt, body] = draw(t);
  const panel = `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>`;
  return [w, h, alt, `<g class="theme${second ? " second" : ""}" ${delay(0)}>${panel}${body}</g>`];
}

const heading = (t, value) => box(40, 32, 16, t.ramp[3]) + text(68, 47, 20, t.dim, value);
const sampleLabel = (t, w) => (real ? "" : text(w - 32, 47, 16, t.dim, "Sample data", 'text-anchor="end"'));

function icon(name, x, y, size, color) {
  const brand = simpleIcons[`si${name[0].toUpperCase()}${name.slice(1)}`];
  const lines = {
    linkedin: '<rect x="2" y="2" width="20" height="20" rx="3"/><path d="M7 10v7M7 6.8v.1M11.5 17v-7M11.5 13.5c0-4.5 6-4.5 6 0V17"/>',
    mail: '<rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6.5 9 6.5 9-6.5"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l4-4A4.5 4.5 0 0 0 14 3.6l-1.5 1.5M14 10a4.5 4.5 0 0 0-6.4 0l-4 4a4.5 4.5 0 0 0 6.4 6.4l1.5-1.5"/>',
  };
  if (!brand && !lines[name]) throw new Error(`No logo called "${name}" in simple-icons`);
  const inner = brand
    ? `<path fill="${color}" d="${brand.path}"/>`
    : `<g fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lines[name]}</g>`;
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${inner}</g>`;
}

// ---- photo

const mix = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

// The portrait on a CELLS x CELLS grid: tone from 0 (dark) to 1 (bright), null for backdrop.
const CELLS = 60;
async function readFace() {
  const { left, top, size } = config.photoCrop, W = CELLS * 10;
  const photo = sharp(fileURLToPath(here("avatar.jpg"))).removeAlpha().toColourspace("srgb");
  const [r0, g0, b0] = await photo.clone().extract({ left: 4, top: 4, width: 8, height: 8 }).resize(1, 1).raw().toBuffer();
  const px = await photo.clone().extract({ left, top, width: size, height: size }).resize(W, W).raw().toBuffer();
  // Strict colour match: the skin's bright rim is close to the backdrop, and a loose one eats into the head.
  // Backdrop is only what connects to the top or side edges, so white teeth stay part of the face.
  const isBackdrop = new Uint8Array(W * W);
  const queue = Array.from({ length: W }, (_, i) => [i, i * W, i * W + W - 1]).flat();
  while (queue.length) {
    const p = queue.pop();
    if (isBackdrop[p] || Math.hypot(px[p * 3] - r0, px[p * 3 + 1] - g0, px[p * 3 + 2] - b0) >= 35) continue;
    isBackdrop[p] = 1;
    if (p % W) queue.push(p - 1);
    if (p % W < W - 1) queue.push(p + 1);
    if (p >= W) queue.push(p - W);
    if (p < W * (W - 1)) queue.push(p + W);
  }
  const tones = Array.from({ length: CELLS * CELLS }, (_, i) => {
    const cx = i % CELLS, cy = Math.floor(i / CELLS), seen = [];
    for (let k = 0; k < 100; k++) {
      const at = (cy * 10 + Math.floor(k / 10)) * W + cx * 10 + (k % 10);
      if (!isBackdrop[at]) seen.push(0.3 * px[at * 3] + 0.59 * px[at * 3 + 1] + 0.11 * px[at * 3 + 2]);
    }
    // The median of the person's own pixels, so neither backdrop nor rim light bleeds into the outline.
    return seen.length < 40 ? null : seen.sort((a, b) => a - b)[seen.length >> 1];
  });
  // A square touching the person on one side only is a stray bump on the outline.
  const sides = (i) => [i % CELLS ? i - 1 : -1, i % CELLS < CELLS - 1 ? i + 1 : -1, i - CELLS, i + CELLS].filter((j) => tones[j] != null).length;
  tones.map((v, i) => v != null && sides(i) < 2).forEach((stray, i) => { if (stray) tones[i] = null; });
  const sorted = tones.filter((v) => v !== null).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
  return tones.map((v) => (v === null ? null : Math.max(0, Math.min(1, (v - lo) / (hi - lo)))));
}
const face = await readFace();

// ---- 5x7 pixel font, one number per row, five bits each

const LETTERS = Object.fromEntries(
  `A0E11111F111111 B1E11111E11111E C0E11101010110E D1E11111111111E E1F10101E10101F F1F10101E101010 G0E11101711110F H1111111F111111 I0E04040404040E J0702020202120C K11121418141211 L1010101010101F M111B1515111111 N11111915131111 O0E11111111110E P1E11111E101010 Q0E11111115120D R1E11111E141211 S0F10100E01011E T1F040404040404 U1111111111110E V11111111110A04 W1111111515150A X11110A040A1111 Y1111110A040404 Z1F01020408101F`
    .split(" ").map((s) => [s[0], s.slice(1).match(/../g).map((h) => parseInt(h, 16))]),
);

function nameSquares() {
  const lines = config.name.toUpperCase().split(" ");
  if (lines.length > 2 || !lines.every((l) => /^[A-Z]{1,9}$/.test(l))) throw new Error("config.name must be one or two words of up to 9 letters, A to Z");
  return lines.flatMap((line, l) => [...line].flatMap((ch, i) => LETTERS[ch].flatMap((row, r) =>
    [0, 1, 2, 3, 4].filter((c) => row & (16 >> c)).map((c) => ({ c: 1 + i * 6 + c, r: 1 + l * 9 + r })))));
}

// ---- cards

function header(t) {
  const SHADES = 14;
  // Squares are grouped by diagonal and shade: thousands of separate animations would make the page stutter.
  const diagonals = Array.from({ length: CELLS * 2 }, () => new Map());
  face.forEach((v, i) => {
    const c = i % CELLS, r = Math.floor(i / CELLS), edge = [c && i - 1, c < CELLS - 1 && i + 1, i - CELLS].some((j) => face[j] === null);
    // On a light card a bright outline would melt into the backdrop, so it is capped at a mid tone.
    const tone = edge && t === THEMES.light ? Math.min(v, 0.7) : v, step = Math.round(tone * (SHADES - 1)) / (SHADES - 1);
    const at = step * (t.face.length - 1), low = Math.min(Math.floor(at), t.face.length - 2);
    const color = v === null ? t.ramp[0] : mix(t.face[low], t.face[low + 1], at - low);
    const group = diagonals[c + r];
    group.set(color, (group.get(color) ?? "") + `M${34 + c * 6} ${45 + r * 6}h5v5h-5z`);
  });
  let out = diagonals.map((g, i) => (g.size ? `<g class="fade" ${delay(i * 0.018)}>${[...g].map(([f, d]) => `<path fill="${f}" d="${d}"/>`).join("")}</g>` : "")).join("");

  const X = 426, Y = 32, P = 15, S = 12.4, COLS = 55, ROWS = config.name.includes(" ") ? 18 : 9;
  const rand = seeded(42), lit = nameSquares(), isLit = new Set(lit.map(({ c, r }) => `${c},${r}`));
  for (let c = 0; c < COLS; c++) {
    let base = "", noise = "";
    for (let r = 0; r < ROWS; r++) {
      base += box(X + c * P, Y + r * P, S, t.ramp[0]);
      const level = Math.floor(rand() * 7) - 2;
      if (level > 0 && !isLit.has(`${c},${r}`)) noise += box(X + c * P, Y + r * P, S, t.ramp[Math.min(level, 2)]);
    }
    out += base + `<g class="noise" ${delay(c * 0.013)}>${noise}</g>`;
  }
  out += lit.map(({ c, r }) => box(X + c * P, Y + r * P, S, t.accent, `class="pop" ${delay(1 + c * 0.03 + r * 0.02)}`)).join("");
  const y = Y + ROWS * P;
  out += `<g class="fade" ${delay(2)}>${text(X, y + 42, 27, t.text, config.role, 'class="b"')}</g>`;
  out += `<g class="fade" ${delay(2.3)}>${text(X, y + 76, 21, t.text, config.pitch)}</g>`;
  out += `<g class="fade" ${delay(2.6)}>${box(X, y + 97, 13, t.ramp[3])}${text(X + 24, y + 109, 19, t.dim, config.location)}</g>`;
  return [1280, 450, `${config.name}. ${config.role}. ${config.pitch} ${config.location}.`, out];
}

function log(t) {
  const H = 52, top = 184, rows = config.log, MAIN = 48, BRANCH = 84;
  const y = (i) => top + i * H;
  // History is written bottom up, so the oldest commit appears first.
  const when = (i) => (rows.length - 1 - i) * 0.42;
  const line = (d, color, s) => `<path class="draw" pathLength="1" fill="none" stroke="${color}" stroke-width="2" d="${d}" ${delay(s)}/>`;
  let out = heading(t, "git log --graph") + `<g class="fade" ${delay(0)}>${config.brief.map((b, i) => text(40, 94 + i * 32, 21, i ? t.dim : t.text, b)).join("")}</g>`;
  out += line(`M${MAIN} ${y(rows.length - 1)}V${top}`, mix(t.dim, t.card, 0.4), 0);
  rows.forEach((r, i) => {
    if (!r.branch || rows[i - 1]?.branch) return;
    let end = i;
    while (rows[end + 1]?.branch) end++;
    const bend = (a, b) => `C${a[0]} ${(a[1] + b[1]) / 2} ${b[0]} ${(a[1] + b[1]) / 2} ${b[0]} ${b[1]}`;
    out += line(`M${MAIN} ${y(end + 1)}${bend([MAIN, y(end + 1)], [BRANCH, y(end)])}V${y(i)}${bend([BRANCH, y(i)], [MAIN, y(i - 1)])}`, t.accent, when(end + 1));
  });
  rows.forEach(({ type, message, note, branch }, i) => {
    const hash = createHash("sha1").update(type + message).digest("hex").slice(0, 7);
    const label = i ? `${type}: ` : "(HEAD -> main) ", Y = y(i) + 7;
    out += `<g class="fade" ${delay(when(i) + 0.2)}>${box((branch ? BRANCH : MAIN) - 6, y(i) - 6, 12, i && !branch ? t.dim : t.accent)}${text(124, Y, 19, t.dim, hash)}${text(226, Y, 21, t.accent, label, 'class="b"')}${text(226 + label.length * 12.6, Y, 21, t.text, message, i ? "" : 'class="b"')}${text(1240, Y, 19, t.dim, note, 'text-anchor="end"')}</g>`;
  });
  return [1280, y(rows.length - 1) + 46, config.brief.join(" ") + " How I work: " + rows.map((r) => `${r.type && r.type + ": "}${r.message}`).join("; "), out];
}

function stack(t) {
  const S = 136, G = 16;
  let out = heading(t, "stack");
  config.stack.forEach(({ name, icon: logo }, i) => {
    const x = 40 + (i % 8) * (S + G), y = 72 + Math.floor(i / 8) * (S + G);
    out += `<g class="flip" ${delay(0.2 + i * 0.1)}><rect x="${x}" y="${y}" width="${S}" height="${S}" rx="14" fill="${t.ramp[0]}"/>${icon(logo, x + 44, y + 28, 48, t.text)}${text(x + S / 2, y + 112, 17, t.text, name, 'text-anchor="middle"')}</g>`;
  });
  return [1280, 72 + Math.ceil(config.stack.length / 8) * (S + G) + 24, "Stack: " + config.stack.map((s) => s.name).join(", "), out];
}

function stats(t) {
  const items = [["contributions", data.contributions], ["PRs", data.prs], ["repos", data.repos]];
  const max = Math.log10(Math.max(...items.map(([, v]) => v), 9) + 1);
  let out = heading(t, "stats, all time") + sampleLabel(t, 630);
  items.forEach(([label, value], i) => {
    const x = 73 + i * 200, rows = value ? Math.max(1, Math.round((Math.log10(value + 1) / max) * 10)) : 0;
    for (let c = 0; c < 4; c++) out += box(x + c * 22, 320, 19, t.ramp[0]);
    for (let r = 0; r < rows; r++) {
      const shade = t.ramp[1 + Math.min(3, Math.floor((r / 10) * 4))];
      out += `<g class="rise" ${delay(0.2 + i * 0.15 + r * 0.14)}>${[0, 1, 2, 3].map((c) => box(x + c * 22, 320 - r * 22, 19, shade)).join("")}</g>`;
    }
    out += `<g class="fade" ${delay(0.4 + i * 0.15 + rows * 0.14)}>${text(x + 42, 320 - Math.max(rows - 1, 0) * 22 - 12, 24, t.text, num(value), 'class="b" text-anchor="middle"')}</g>`;
    out += text(x + 42, 366, 18, t.dim, label, 'text-anchor="middle"');
  });
  return [630, 392, `${real ? "" : "Sample data. "}All-time stats: ` + items.map(([l, v]) => `${num(v)} ${l}`).join(", "), out];
}

function languages(t) {
  const list = percents(data.languages), squares = list.flatMap((l) => Array(l.pct).fill(l));
  let out = heading(t, "languages") + sampleLabel(t, 630);
  for (let i = 0; i < 100; i++) {
    const x = 40 + (i % 10) * 29, y = 76 + Math.floor(i / 10) * 29;
    out += box(x, y, 25, t.ramp[0]);
    if (squares[i]) out += box(x, y, 25, squares[i].color, `class="pop" ${delay(0.2 + i * 0.03)}`);
  }
  let before = 0;
  list.forEach((l, i) => {
    const y = 104 + i * 46;
    out += `<g class="fade" ${delay(0.3 + before * 0.03)}>${box(366, y - 15, 18, l.color)}${text(396, y, 19, t.text, l.name)}${text(590, y, 19, t.dim, `${l.pct}%`, 'text-anchor="end"')}</g>`;
    before += l.pct;
  });
  return [630, 392, `${real ? "" : "Sample data. "}Languages: ` + list.map((l) => `${l.name} ${l.pct}%`).join(", "), out];
}

const day = (d, year) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year && { year: "numeric" }), timeZone: "UTC" });
const range = (run) => (run.length ? `${day(run[0].date)} - ${day(run.at(-1).date)}` : "no active streak");

function streak(t) {
  const { longest, current } = streaks(data.days);
  const P = 17, X = 40, Y = 108, offset = new Date(data.days[0].date).getUTCDay();
  const inRun = new Map(longest.map((d, i) => [d.date, i]));
  const step = Math.min(0.15, 2.5 / Math.max(longest.length, 1));
  const weeks = Array.from({ length: Math.ceil((data.days.length + offset) / 7) }, () => "");
  let run = "", months = "", lastLabel = -4;
  data.days.forEach((d, i) => {
    const c = Math.floor((i + offset) / 7), r = (i + offset) % 7, x = X + c * P, y = Y + r * P;
    weeks[c] += box(x, y, 14, t.ramp[d.level]);
    if (inRun.has(d.date)) run += `<g class="pop" ${delay(1.6 + inRun.get(d.date) * step)}>${box(x, y, 14, t.ramp[4], `stroke="${t.text}" stroke-width="2"`)}</g>`;
    if (d.date.endsWith("-01") && c - lastLabel > 3 && c < weeks.length - 1) {
      months += text(x, Y - 14, 16, t.dim, new Date(d.date).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }));
      lastLabel = c;
    }
  });
  let out = heading(t, "streak") + sampleLabel(t, 1280) + months;
  out += weeks.map((w, c) => `<g class="fade" ${delay(0.1 + c * 0.025)}>${w}</g>`).join("") + run;
  out += text(X, 264, 16, t.dim, "Less") + t.ramp.map((f, i) => box(X + 48 + i * 18, 251, 14, f)).join("") + text(X + 146, 264, 16, t.dim, "More");
  out += box(X + 236, 251, 14, t.ramp[4], `stroke="${t.text}" stroke-width="2"`) + text(X + 260, 264, 16, t.dim, "Longest streak");
  const days = (n) => `${n} ${n === 1 ? "day" : "days"}`;
  [
    [num(data.total), "contributions", `${day(data.days[0].date, true)} - ${day(data.days.at(-1).date, true)}`],
    [days(current.length), "current streak", range(current)],
    [days(longest.length), "longest streak", range(longest)],
  ].forEach(([value, label, dates], i) => {
    const y = 92 + i * 76;
    out += `<g class="fade" ${delay(0.6 + i * 0.5)}>${text(980, y, 26, t.text, value, 'class="b"')}${text(980 + value.length * 15.6 + 12, y, 16, t.dim, label)}${text(980, y + 25, 16, t.dim, dates)}</g>`;
  });
  return [1280, 300, `${real ? "" : "Sample data. "}${num(data.total)} contributions in the last year, current streak ${days(current.length)}, longest streak ${days(longest.length)}`, out];
}

const link = ({ label, icon: logo }) => (t) => {
  const x = (300 - (48 + label.length * 15)) / 2;
  const edge = Array.from({ length: 14 }, (_, i) => box(23 + i * 18.5, 74, 8, t.ramp[1 + (i % 4)], `class="pop" ${delay(0.1 + i * 0.06)}`)).join("");
  return [300, 96, label, icon(logo, x, 28, 32, t.ramp[3]) + text(x + 48, 53, 25, t.text, label, 'class="b"') + edge];
};

function footer(t) {
  let out = text(40, 54, 22, t.dim, "$") + text(66, 54, 22, t.text, "git push origin main");
  for (let i = 0; i < 60; i++) {
    out += box(40 + i * 20.1, 80, 16, t.ramp[0]);
    out += box(40 + i * 20.1, 80, 16, t.ramp[1 + Math.floor(i / 15)], `class="pop" ${delay(0.3 + i * 0.04)}`);
  }
  out += `<g class="fade" ${delay(2.8)}>${text(40, 134, 22, t.text, "Everything up-to-date", 'class="b"')}</g>`;
  return [1280, 164, "git push origin main: Everything up-to-date", out];
}

// The workflow draws one snake; its colours are CSS variables, so the same drawing serves both themes.
const snakeFile = here("data/snake.svg");
const snakeSvg = existsSync(snakeFile) ? await readFile(snakeFile, "utf8") : null;
const [, snakeStyle, snakeBody] = snakeSvg?.match(/<style>:root\{[^}]*\}([\s\S]*?)<\/style>([\s\S]*)<\/svg>/) ?? [];
if (snakeSvg && !snakeBody) throw new Error("data/snake.svg is not in the expected format");

function snake(t) {
  const colors = [["cb", "#00000010"], ["cs", t.text], ["ce", t.ramp[0]], ...t.ramp.map((c, i) => ["c" + i, c])];
  const body = `<svg x="18" y="40" width="1244" height="271.4" viewBox="-16 -32 880 192" style="${colors.map(([k, v]) => `--${k}:${v}`).join(";")}">${snakeBody}</svg>`;
  return [1280, 338, "A snake eating my contribution graph", heading(t, "snake") + body];
}

// ---- write everything

const linkId = (l) => `link-${l.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const cards = { header, log, stack, stats, languages, streak, footer, ...(snakeBody && { snake }), ...Object.fromEntries(config.links.map((l) => [linkId(l), link(l)])) };
await mkdir(here("cards/"), { recursive: true });
const alts = {};
for (const [name, draw] of Object.entries(cards)) {
  for (const [theme, t] of Object.entries(THEMES)) {
    const [w, h, alt, first] = layer(draw, t, false);
    const second = layer(draw, theme === "dark" ? THEMES.light : THEMES.dark, true).at(-1);
    alts[name] = alt;
    await writeFile(here(`cards/${name}-${theme}.svg`), await card(w, h, alt, first + second, name === "snake" ? snakeStyle : ""));
  }
}

// Without a fresh snake from the workflow, the last one drawn stays in place.
const hasSnake = existsSync(here("cards/snake-dark.svg"));
alts.snake ??= "A snake eating my contribution graph";

function page(picture) {
  const row = (...names) => `<p align="center">\n${names.map(([n, w]) => "  " + picture(n, w)).join("\n")}\n</p>`;
  return [
    row(["header", "100%"]), row(["log", "100%"]), row(["stack", "100%"]),
    row(["stats", "49%"], ["languages", "49%"]), row(["streak", "100%"]),
    ...(hasSnake ? [row(["snake", "100%"])] : []),
    `<p align="center">\n${config.links.map((l) => `  <a href="${esc(l.url)}">${picture(linkId(l), "23%")}</a>`).join("\n")}\n</p>`,
    row(["footer", "100%"]),
  ].join("\n\n") + "\n";
}

const readme = page((n, w) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${n}-dark.svg"><img src="profile/cards/${n}-light.svg" width="${w}" alt="${esc(alts[n])}"></picture>`);
await writeFile(here("../README.md"), "<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->\n\n" + readme);
await writeFile(here("preview.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Profile preview</title><style>body{max-width:846px;margin:auto;padding:32px;background:#fff}p{margin:0 0 16px}@media(prefers-color-scheme:dark){body{background:#0d1117}}</style>${readme.replaceAll("profile/cards/", "cards/")}</html>`);
console.log(`Drew ${Object.keys(cards).length * 2} cards with ${real ? "real" : "sample"} data.`);
