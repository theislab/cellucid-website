/**
 * Writes site/landing/still.css: node tools/still.mjs [--check]
 *
 * The still is the picture of horizon.js with its light risen, as gradients: no file to fetch, sharp in every window, and
 * the living picture takes over from it without a jump. The formulas here are those of the shader there, sampled at the
 * distances below: change both together, and compare them with tools/seam.mjs.
 *
 * Rings around the cell's center carry the light at its full strength. A fan of the sky's color lies over them and leaves
 * them free where the beam is; a veil over the cell, white by day and black by night, gives its body the shade it has beside
 * the sky, and the rings are the stronger for it there. All in one element as large as the window, and no masks: masks and
 * larger elements cost seconds where the processor draws the page.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../site/landing/still.css', import.meta.url));
/** Distances from the rim, in heights of the window. */
const OUT = [0, 0.004, 0.009, 0.016, 0.026, 0.04, 0.058, 0.08, 0.11, 0.15, 0.2, 0.26, 0.33, 0.42, 0.53, 0.67, 0.84, 1.05, 1.4];
const IN = [0, 0.01, 0.022, 0.036, 0.055, 0.08, 0.11, 0.15, 0.2, 0.27, 0.36, 0.5];
const { abs, exp } = Math;
const mix = (a, b, share) => a.map((v, k) => v + (b[k] - v) * share);
const halo = (o) => 0.62 * exp(-o * 4.2) + 0.38 * exp(-o * 17);
const hex = (name) => [1, 3, 5].map((k) => parseInt(name.slice(k, k + 2), 16) / 255);

const DAY = {
  name: 'day', sky: hex('#fbfaf8'), body: hex('#fdfcfb'), rim: [0.88, 0.29, 0.18], lit: 0.65, unlit: 0.1, veil: [1, 1, 1], share: 0.4,
  outside: (o) => mix(mix(DAY.sky, [1, 0.8, 0.71], 0.95 * halo(o)), [0.965, 0.42, 0.29], 0.8 * exp(-o * 13)),
  inside: (i) => mix(DAY.body, [1, 0.86, 0.79], 0.75 * exp(-i * 10)),
  // Two layers of light lie over each other by day, so it falls off a little later than one would.
  beam: (f) => 1.3 * f - 0.3 * f * f,
};
const NIGHT = {
  name: 'night', sky: hex('#090a0e'), body: hex('#050608'), rim: [1, 0.9, 0.8], lit: 1, unlit: 0.05, veil: [0, 0, 0], share: 0.42,
  outside: (o) => NIGHT.sky.map((v, k) => v + [0.95, 0.27, 0.13][k] * 0.8 * halo(o) + [1, 0.72, 0.5][k] * 0.75 * exp(-o * 70)),
  inside: (i) => NIGHT.body.map((v, k) => v + [0.85, 0.25, 0.14][k] * 0.34 * exp(-i * 13)),
  beam: (f) => f,
};

const number = (value, digits) => String(+value.toFixed(digits));
const color = (rgb, alpha = 1) => `rgb(${rgb.map((v) => number(Math.min(1, v) * 255, 1)).join(' ')}${alpha === 1 ? '' : ` / ${number(alpha, 4)}`})`;
const at = (distance, unit = 'vh') => `calc(var(--r) ${distance < 0 ? '-' : '+'} ${unit === 'px' ? `${abs(distance)}px` : `${number(abs(distance) * 100, 1)} * var(--vh)`})`;
const written = ({ name, sky, body, rim, lit, unlit, veil, share, outside, inside, beam }) => {
  const around = '50% calc(100 * var(--vh) - var(--below) + var(--r))';
  const rings = (...stops) => `radial-gradient(circle at ${around}, ${stops.join(', ')})`;
  // The rim is a line one pixel wide.
  const thin = rings(`transparent ${at(-1, 'px')}`, `${color(rim, unlit)} var(--r)`, `transparent ${at(1, 'px')}`);
  const fan = `conic-gradient(from calc(-3 * var(--wide)) at ${around}, ${
    Array.from({ length: 25 }, (_, k) => k / 4 - 3).map((a) => `${color(sky, 1 - (abs(a) === 3 ? 0 : beam(exp(-a * a))))} calc(${number(a + 3, 2)} * var(--wide))`).join(', ')}, ${color(sky)} 0)`;
  const bright = (rgb) => rgb.map((v) => Math.min(1, v));
  const veiled = (rgb) => rgb.map((v, k) => (v - veil[k] * share) / (1 - share));
  const light = rings(
    ...IN.toReversed().map((i) => `${color(veiled(inside(i)))} ${i === 0 ? at(-1, 'px') : at(-i)}`), `${color(veiled(mix(inside(0), rim, lit / 2)))} ${at(-0.5, 'px')}`,
    `${color(mix(bright(outside(0)), rim, lit))} ${at(-0.5, 'px')}`, ...OUT.map((o) => `${color(outside(o))} ${o === 0 ? at(1, 'px') : at(o)}`));
  return `.${name} { background: ${thin}, ${rings(`${color(body)} ${at(-0.5, 'px')}`, `${color(sky)} ${at(0.5, 'px')}`)}; }
.${name}::before { background: ${thin}, ${rings(`${color(veil, share)} ${at(-0.5, 'px')}`, `${color(veil, 0)} ${at(-0.5, 'px')}`)}, ${fan}, ${light}; }
`;
};

const css = `/* The picture with its light risen, as gradients. Written by tools/still.mjs. */
${written(DAY)}${written(NIGHT)}`;
if (process.argv.includes('--check')) {
  if (readFileSync(FILE, 'utf8') !== css) throw new Error('site/landing/still.css is not what tools/still.mjs writes: run it.');
} else writeFileSync(FILE, css);
