/**
 * The living picture: the edge of one very large cell, and a light behind it that rises once, then drifts slowly along the
 * rim and follows the pointer a little. One shader, drawn over the still of the same picture (still.css), which stays where
 * there is no WebGL2, where the processor would have to draw, and for people who want no motion.
 */

/** Seconds the light takes to rise, and those from day to night (page.css has the same). */
const RISE = 3;
const TURN = 0.8;
/** Where only the light's drift moves, this many pictures a second are enough. */
const QUIET = 30;
/** A picture that keeps the graphics card longer than this, in milliseconds, is one of a slow card. */
const SLOW = 45;
/** How browsers name a processor that draws in place of a graphics card. */
const NO_CARD = /swiftshader|llvmpipe|softpipe|software|basic render/i;

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

// Lengths are in pixels of the picture; o and i, the distance from the rim outward and inward, in heights of the window.
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 cell;   // its highest point, its radius, the window's height
uniform vec4 beam;   // the light on the rim: its angle, its width, its strength, its reach
uniform vec2 tone;   // 0 day, 1 night; pixels to a CSS pixel
out vec4 color;

float hash(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  vec2 p = gl_FragCoord.xy - cell.xy + vec2(0.0, cell.z);
  float d = length(p) - cell.z;
  float o = max(d, 0.0) / cell.w;
  float i = max(-d, 0.0) / cell.w;
  float turned = (atan(p.x, p.y) - beam.x) / beam.y;
  float f = exp(-turned * turned) * beam.z;
  float inside = clamp(0.5 - d, 0.0, 1.0);
  // The rim is a line one CSS pixel wide, whatever the pixels of the screen or of the picture.
  float line = max(0.0, 1.0 - abs(d) / max(tone.y, 1.0)) * min(tone.y, 1.0);
  float halo = 0.62 * exp(-o * 4.2 / beam.w) + 0.38 * exp(-o * 17.0 / beam.w);

  vec3 day = vec3(0.9843, 0.9804, 0.9725);
  day = mix(day, vec3(1.0, 0.80, 0.71), 0.95 * halo * f);
  day = mix(day, vec3(0.965, 0.42, 0.29), 0.80 * exp(-o * 13.0 / beam.w) * f);
  day = mix(day, mix(vec3(0.9922, 0.9882, 0.9843), vec3(1.0, 0.86, 0.79), 0.75 * exp(-i * 10.0) * f), inside);
  day = mix(day, vec3(0.88, 0.29, 0.18), line * (0.55 * f + 0.10));

  vec3 night = vec3(0.0353, 0.0392, 0.0549) + (vec3(0.95, 0.27, 0.13) * 0.80 * halo + vec3(1.0, 0.72, 0.50) * 0.75 * exp(-o * 70.0)) * f;
  night = mix(night, vec3(0.0196, 0.0235, 0.0314) + vec3(0.85, 0.25, 0.14) * 0.34 * exp(-i * 13.0) * f, inside);
  night = mix(night, vec3(1.0, 0.90, 0.80), line * (0.95 * f + 0.05));

  // A screen has 256 steps of each color, too few for so wide a halo. Noise of one step to either side, another for each
  // color and evened out between neighbors, hides them.
  vec3 noise = vec3(0.0);
  for (int k = 0; k < 3; k += 1) {
    vec2 q = gl_FragCoord.xy + 71.0 * float(k);
    noise[k] = hash(q) - hash(q + vec2(1.0, 0.0));
  }
  color = vec4(mix(day, night, tone.x) + noise / 255.0, 1.0);
}`;

const nextFrame = () => new Promise((resolve) => { requestAnimationFrame(resolve); });
const ease = (x) => x * x * (3 - 2 * x);

/** The program, once the driver has it; null where it refuses. */
async function compile(gl) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  do await nextFrame(); while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  return Object.fromEntries(['cell', 'beam', 'tone'].map((name) => [name, gl.getUniformLocation(program, name)]));
}

async function live() {
  const root = document.documentElement;
  const page = document.querySelector('.page');
  const picture = document.querySelector('.picture');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');

  // The words and the still are on the screen first: asking for the graphics card can hold the page for a moment.
  await nextFrame();
  await nextFrame();
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  const named = gl.getParameter(gl.RENDERER);
  const more = /^WebKit/.test(named) && gl.getExtension('WEBGL_debug_renderer_info');
  if (NO_CARD.test(more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : named)) return;
  const at = await compile(gl);
  if (!at) return;

  let beat = 0;         // the next frame's number; 0: at rest
  let last = 0;
  let painted = 0;      // when the last picture was asked for
  let fence = null;     // of a picture the card still draws
  let slow = 0;         // slow pictures, one after the other
  let fine = 1;         // how much of the screen's fineness the picture has
  let view = null;      // where the page has the cell, in CSS pixels; null: to be read
  let risen = 0;
  let drift = 0;
  let night = root.dataset.theme === 'dark' ? 1 : 0;
  const lead = { aim: 0, at: 0, speed: 0 };

  const paint = () => {
    if (!view) {
      const box = page.getBoundingClientRect();
      // The height of the window, with a phone's bars shown: the measure of the page.
      const tall = parseFloat(getComputedStyle(canvas).minHeight);
      view = { width: box.width, height: box.height, crest: picture.getBoundingClientRect().top - box.top, tall };
    }
    const { tall } = view;
    // Never coarser than one pixel to a CSS pixel: the rim stays fine.
    const density = Math.max(1, (devicePixelRatio || 1) * fine);
    const [width, height] = [Math.round(view.width * density), Math.round(view.height * density)];
    if (canvas.width !== width || canvas.height !== height) {
      [canvas.width, canvas.height] = [width, height];
      gl.viewport(0, 0, width, height);
    }
    const up = 1 - (1 - risen) ** 3;
    const wide = Math.min(0.3, Math.atan(0.3 * view.width / tall));
    gl.uniform4f(at.cell, width / 2, height - view.crest * density, Math.max(1.35 * tall, 1.05 * view.width) * density, tall * density);
    // Rising, the light is first narrow and close to the rim.
    gl.uniform4f(at.beam, 0.1 * Math.sin(drift * 0.09) + lead.at, wide * (1 + 0.13 * Math.sin(drift * 0.13)) * (0.6 + 0.4 * up), up, 0.4 + 0.6 * up);
    gl.uniform2f(at.tone, ease(night), density);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    painted = performance.now();
  };

  /** True once the card is done with the last picture. No second one waits: the browser draws the page with the same card. */
  const isFree = () => {
    if (!fence) return true;
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(fence);
    fence = null;
    slow = performance.now() - painted > SLOW ? slow + 1 : 0;
    return true;
  };

  const rest = () => {
    cancelAnimationFrame(beat);
    beat = 0;
    root.classList.remove('is-live');
  };
  const frame = (now) => {
    beat = requestAnimationFrame(frame);
    if (!isFree()) return;
    if (slow > 8) {
      // Coarser pictures first; then the still.
      if (Math.max(1, (devicePixelRatio || 1) * fine) === 1) { rest(); return; }
      fine *= 0.7;
      slow = 0;
    }
    const dark = root.dataset.theme === 'dark' ? 1 : 0;
    const isQuiet = risen === 1 && night === dark && Math.abs(lead.aim - lead.at) + Math.abs(lead.speed) < 0.002;
    if (isQuiet && now - last < 1000 / QUIET - 2) return;
    const step = Math.min(0.1, (now - last) / 1000);
    last = now;
    risen = Math.min(1, risen + step / RISE);
    drift += step * risen;
    lead.speed += ((lead.aim - lead.at) * 5 - lead.speed * 4.5) * step;
    lead.at += lead.speed * step;
    night += Math.sign(dark - night) * Math.min(Math.abs(dark - night), step / TURN);
    paint();
  };
  const go = () => {
    if (calm.matches) { rest(); return; }
    if (beat) return;
    last = performance.now();
    beat = requestAnimationFrame(frame);
    root.classList.add('is-live');
  };

  canvas.addEventListener('webglcontextlost', () => { rest(); canvas.remove(); });
  calm.addEventListener('change', go);
  addEventListener('pointermove', (event) => { lead.aim = 0.1 * (event.clientX / innerWidth * 2 - 1); }, { passive: true });
  root.addEventListener('pointerleave', () => { lead.aim = 0; });

  new ResizeObserver(() => { view = null; }).observe(page);

  // The first picture nobody sees: with it the driver finishes its work. Then the light goes on from where the still has it.
  picture.after(canvas);
  paint();
  while (!isFree()) await nextFrame();
  slow = 0;
  const rising = document.getAnimations().find((one) => one.animationName === 'rise');
  if (rising) risen = Math.min(1, Math.max(0, rising.currentTime - 300) / 1000 / RISE);
  else if (!calm.matches) risen = 1;
  go();
}

live();
