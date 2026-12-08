// Homepage hero wind tunnel: createHeroFluid({ canvas, logo, logoUrl }) -> controller.
//
// Simulation and picture live at different resolutions. The lattice is sized
// in "logo units" (the logo is always ~logoCells cells tall, which fixes the
// Reynolds number), with hidden margins around the visible area so the inlet,
// outlet sponge and side walls stay off screen. What is drawn is smoke: a
// rake upstream releases thin streaks, the flow carries them on a grid about
// as fine as the CSS pixels, and the canvas samples that grid through a view
// rectangle at device resolution, lit like a photograph of a smoke tunnel
// (palettes.js). The pointer stirs the flow and trails smoke of its own. The logo
// itself is a DOM element laid out by CSS; this module rasterises the same
// SVG into the lattice at the element's position, so the obstacle the fluid
// sees lines up with the crisp vector logo the user sees.

import { DyeField } from './dye.js';
import { PALETTES, resolvePalette } from './palettes.js';
import { FluidRenderer } from './renderer.js';
import { FluidSim } from './sim.js';

const DEFAULTS = {
  uIn: 0.085,
  nu: 0.0015,
  /** Smagorinsky constant of the subgrid model (damps grid-scale eddies). */
  cSmag: 0.14,
  /** Lattice steps per second of wall-clock time. */
  stepsPerSecond: 1200,
  /** Logo height in lattice cells: Re = uIn * logoCells / nu (~2400 here). */
  logoCells: 43,
  /** Upper bound on nx * ny; the whole lattice is scaled down past it. */
  cellBudget: 250_000,
  /** Budget on touch-first devices (phones, tablets). */
  cellBudgetTouch: 130_000,
  /** Hidden lattice cells around the visible area. */
  margin: { left: 8, right: 36, top: 10, bottom: 10 },
  /** Minimum cells between the inlet and the logo's leading edge. */
  upstream: 72,
  /**
   * Lattice storage: 'auto' measures the GPU at start-up (calibrate) and picks
   * whichever of fp32 / fp16 runs faster; 'fp32' or 'fp16' forces one.
   */
  precision: 'auto',
  /**
   * Start-up calibration: time the lattice on this GPU before the pre-roll and
   * fit the work to it. The LBM step moves ~96 B per cell in fp32 (48 in
   * fp16) and is bound by memory bandwidth, which on phones and thin laptops
   * is far below what 1200 steps/s on the full lattice needs.
   */
  calibrate: true,
  /** The lattice may take at most 1/headroom of the GPU's time (the smoke, the display and the page need the rest). */
  headroom: 2.5,
  /** Share of the GPU's time left to the rest of the page, whatever the hero's own fixed work. */
  reserve: 0.25,
  /** GPU time a frame's fixed work (smoke, display) may take before the canvas resolution is lowered, ms. */
  frameBudgetMs: 5,
  /** Lowest canvas resolution, device px per CSS px. */
  minDpr: 1,
  /** The lattice may shrink to this share of its cells before the flow is slowed instead. */
  minCellShare: 0.3,
  /** GPU time per pre-roll frame, ms: the pre-roll never queues more than this. */
  prerollFrameMs: 10,
  /**
   * Longest the pre-roll may keep the hero static, s (reduced motion: its
   * still frame). One second in, the pre-roll is cut to what fits at the pace
   * it actually runs: a slow GPU reveals a younger wake instead of none.
   */
  prerollSeconds: 4,
  prerollStillSeconds: 4,
  maxDpr: 2,
  /** Cap on canvas device pixels: the dye is ~1 texel per CSS px, so more buys little. */
  maxCanvasPixels: 4_200_000,

  /** Stir footprint radius as a fraction of the logo height. */
  stirRadius: 0.16,
  /**
   * Peak velocity one pass of the pointer leaves behind, lattice units
   * (reached by fast strokes; the free stream is 0.085).
   */
  stirImpulse: 0.06,
  /** Pointer speed (cells per step) at which a stroke gets ~76% of the impulse. */
  stirSpeedRef: 0.15,
  /** Time constant of the pointer velocity smoothing, ms: the stir fades in and out, never switches. */
  stirSmoothing: 50,
  /** Top speed of the stir source, cells per step (well below the lattice sound speed 0.577). */
  stirMaxSource: 0.25,

  /** Dye texels per CSS pixel. */
  dyeDensity: 1,
  dyeDensityTouch: 1.2,
  /** Upper bound on dye texels. */
  dyeBudget: 2_000_000,
  dyeBudgetTouch: 700_000,
  /** Smoke rake: streak spacing and the half-height of the band, in logo heights. */
  rakeSpacing: 0.12,
  rakeExtent: 0.82,
  /** On narrow screens the logo spans the width and is short: a taller band fills the hero. */
  rakeExtentNarrow: 2.4,
  /** Streaks never closer than this, CSS px. */
  rakeMinSpacing: 10,
  /** Streak thickness (Gaussian sigma), CSS px. */
  streakWidth: 1.15,
  /** Rake concentration, and the share of it that comes in puffs. */
  rakeIntensity: 1,
  rakePuff: 0.4,
  /** Smoke half-life, seconds of flow time: the wake fades out across the screen. */
  dyeHalfLife: 3,
  /**
   * Half-life of the smoke's fresh part: smoke spreads out as it ages, crisp
   * round the letters and soft in the far wake (see age in palettes.js).
   */
  freshHalfLife: 1.6,
  /**
   * Smoke wand (the pointer): smoke laid down per frame by a fast stroke, the
   * trail's width in logo heights, and the concentration it tops up to (the
   * rake's streaks peak near 1).
   */
  splatAmount: 0.45,
  splatRadius: 0.022,
  splatCap: 0.8,

  /** Name in PALETTES, or a { light, dark } object of the same shape. */
  palette: 'tunnel',
  /**
   * Steps run unseen after a (re)start, as fast as frames allow, so the wake
   * has formed by the time anything is shown.
   */
  preroll: 2400,
  /** The rake opens this many steps before the reveal: streaks are just entering when the picture appears. */
  dyeLead: 420,
  /** Pre-roll with reduced motion, whose single still frame should show the developed flow. */
  prerollStill: 9000,
  /** Fade-in once the pre-roll is done, seconds. */
  fadeIn: 0.6,
  /** At the reveal the flow runs this many times faster, easing to normal over introSeconds. */
  introBoost: 2.2,
  introSeconds: 2.8,
  /** The governor's floor on the flow speed (share of stepsPerSecond). */
  minSpeed: 0.35,
  /** Elements whose boxes the dye fades under (the hero copy). */
  protect: [],
  onStart: null,
  onLost: null,
  onNotice: null,
};

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/**
 * @param {{ canvas: HTMLCanvasElement, logo: HTMLElement, logoUrl: string } & Partial<typeof DEFAULTS>} options
 *   canvas: covers the hero; logo: the element the obstacle follows; logoUrl: SVG of the logo shape
 */
export async function createHeroFluid({ canvas, logo, logoUrl, ...options }) {
  const o = { ...DEFAULTS, ...options };
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: 'low-power',
  });
  if (!gl) throw new Error('WebGL2 is unavailable');

  const img = new Image();
  img.src = logoUrl;
  await img.decode();

  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /** What the start-up calibration fitted to this GPU (these defaults until it runs). */
  const fit = {
    /** Share of the cell budget in use. */
    cellShare: 1,
    /** Lattice storage asked of FluidSim (undefined: its own default, fp32 when renderable). */
    precision: o.precision === 'auto' ? undefined : o.precision,
    /** Measured lattice throughput, million cell updates per second, per precision tried. */
    measured: {},
    introBoost: o.introBoost,
    /** Lattice steps per pre-roll frame. */
    prerollBatch: 100,
    /** GPU time of a frame's fixed work (smoke, display), ms. */
    frameMs: 0,
    /** Canvas resolution cap, lowered when the display is too slow. */
    maxDpr: o.maxDpr,
  };

  // ---- layout: CSS geometry -> lattice geometry ----
  /** @returns {null | { s: number, nx: number, ny: number, view: number[], logo: number[] }} */
  const measure = (keep) => {
    const cr = canvas.getBoundingClientRect();
    const lr = logo.getBoundingClientRect();
    if (cr.width < 16 || cr.height < 16 || lr.width < 8 || lr.height < 2) return null;
    const lx = lr.left - cr.left;
    const ly = lr.top - cr.top;
    const m = o.margin;
    const at = (s) => {
      const left = Math.max(m.left, Math.ceil(o.upstream - lx * s));
      return {
        s,
        left,
        nx: Math.ceil(cr.width * s) + left + m.right,
        ny: Math.ceil(cr.height * s) + m.top + m.bottom,
      };
    };
    let g = at(o.logoCells / lr.height);
    const budget = (touchFirst ? o.cellBudgetTouch : o.cellBudget) * fit.cellShare;
    for (let i = 0; i < 3 && g.nx * g.ny > budget; i++) g = at(g.s * Math.sqrt(budget / (g.nx * g.ny)) * 0.995);
    // Small layout changes reuse the running lattice (more hidden margin)
    // instead of restarting the flow.
    if (keep && g.nx <= keep.nx && g.ny <= keep.ny && g.nx >= keep.nx * 0.9 && g.ny >= keep.ny * 0.9) {
      g.nx = keep.nx;
      g.ny = keep.ny;
    }
    const s = g.s;
    return {
      s,
      nx: g.nx,
      ny: g.ny,
      css: [cr.width, cr.height],
      view: [g.left, m.top, cr.width * s, cr.height * s],
      logo: [g.left + lx * s, m.top + ly * s, lr.width * s, lr.height * s],
    };
  };

  const maskCanvas = document.createElement('canvas');
  const buildMask = (L) => {
    maskCanvas.width = L.nx;
    maskCanvas.height = L.ny;
    const ctx = maskCanvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, L.nx, L.ny);
    ctx.drawImage(img, ...L.logo);
    const px = ctx.getImageData(0, 0, L.nx, L.ny).data;
    const mask = new Uint8Array(L.nx * L.ny);
    for (let i = 0; i < mask.length; i++) mask[i] = px[4 * i + 3] >= 128 ? 1 : 0;
    return mask;
  };

  /** Dye texels per lattice cell for layout L. */
  const dyeScale = (L) => {
    let k = (touchFirst ? o.dyeDensityTouch : o.dyeDensity) / L.s;
    k = Math.min(Math.max(k, 1), 4);
    const n = L.nx * L.ny * k * k;
    const budget = touchFirst ? o.dyeBudgetTouch : o.dyeBudget;
    if (n > budget) k = Math.max(1, k * Math.sqrt(budget / n));
    return k;
  };

  // ---- theme: follow the page background and VitePress's dark class ----
  const theme = { bg: [1, 1, 1], dark: false, look: null };
  let palette = typeof o.palette === 'string' ? PALETTES[o.palette] : o.palette;
  const readTheme = () => {
    const probe = getComputedStyle(canvas.parentElement).backgroundColor;
    const rgb = probe.match(/[\d.]+/g);
    if (rgb && rgb.length >= 3 && (rgb.length < 4 || +rgb[3] > 0)) theme.bg = rgb.slice(0, 3).map((v) => v / 255);
    theme.dark = document.documentElement.classList.contains('dark');
    theme.look = resolvePalette(theme.dark ? palette.dark : palette.light, theme.bg);
  };
  readTheme();

  // ---- text scrims: boxes of the hero copy, CSS px relative to the canvas ----
  const scrims = new Float32Array(16);
  let scrimCount = 0;
  const measureScrims = () => {
    const cr = canvas.getBoundingClientRect();
    scrimCount = 0;
    for (const el of o.protect) {
      if (!el || scrimCount >= 4) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      scrims.set([r.left - cr.left, r.top - cr.top, r.right - cr.left, r.bottom - cr.top], 4 * scrimCount++);
    }
  };

  // ---- state ----
  let L = measure(null);
  if (!L) throw new Error('hero has no size yet');
  let sim = null;
  let renderer = null;
  let dye = null;
  const state = {
    /** performance.now() when the pre-roll ended (0 while it runs). */
    shownAt: 0,
    /** Lattice step at which the pre-roll ends; when and at which step it began (pace). */
    prerollEnd: 0,
    prerollAt: 0,
    prerollFrom: 0,
    acc: 0,
    paused: false,
    /** Governor factor on stepsPerSecond, lowered when frames run long. */
    speed: 1,
    rate: 0,
    fps: 60,
    /** Share of recent frames skipped because the GPU was still busy (EMA). */
    busy: 0,
    /** Lattice step at which the rake opened. */
    dyeFrom: 0,
  };

  /** (Re)creates the lattice for layout L; with `prev`, carries the flow over from the old one. */
  const build = (prev) => {
    const next = new FluidSim(gl, L.nx, L.ny, { precision: fit.precision });
    next.uIn = o.uIn;
    next.nu = o.nu;
    next.cSmag = o.cSmag;
    next.setMask(buildMask(L));
    const nextRenderer = new FluidRenderer(gl, next);
    const nextDye = new DyeField(gl, L.nx, L.ny, dyeScale(L));
    if (sim && prev) {
      // Map in logo-relative coordinates so the wake stays attached to the logo.
      const scale = prev.logo[3] / L.logo[3];
      const map = [scale, prev.logo[0] - L.logo[0] * scale, prev.logo[1] - L.logo[1] * scale];
      next.resampleFrom(sim, map);
      nextDye.resampleFrom(dye, map);
    }
    renderer?.destroy();
    sim?.destroy();
    dye?.destroy();
    sim = next;
    renderer = nextRenderer;
    dye = nextDye;
    if (!prev) restart();
  };
  const restart = () => {
    sim.reset();
    dye?.clear();
    state.shownAt = 0;
    state.acc = 0;
    state.prerollEnd = reducedMotion.matches ? o.prerollStill : o.preroll;
    state.prerollAt = 0;
    state.dyeFrom = Math.max(0, (reducedMotion.matches ? 0 : o.preroll) - o.dyeLead);
  };
  build();

  // ---- GPU fences ----
  // requestAnimationFrame keeps firing while the GPU falls behind: commands
  // pile up in the browser's GPU process until it drains them all at once,
  // and on a slow GPU the page freezes for seconds. Every frame's work ends
  // in a fence, and a frame is skipped while two of ours are still pending.
  const fenceDone = (s) => gl.isContextLost() || gl.clientWaitSync(s, 0, 0) !== gl.TIMEOUT_EXPIRED;
  const fences = [];
  const gpuBehind = () => {
    while (fences.length && fenceDone(fences[0])) gl.deleteSync(fences.shift());
    return fences.length >= 2;
  };
  const fence = () => {
    fences.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
  };
  const gpuIdle = () =>
    new Promise((resolve) => {
      const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => (fenceDone(s) ? (gl.deleteSync(s), resolve()) : setTimeout(poll, 2));
      setTimeout(poll, 0);
    });

  const sizeCanvas = () => {
    const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, fit.maxDpr, Math.sqrt(o.maxCanvasPixels / area));
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  sizeCanvas();
  measureScrims();

  // ---- calibration: the pre-roll's first steps double as a benchmark ----
  /**
   * GPU time of `work(batch)`, ms: batches double until one takes 25 ms, then
   * the fastest of three counts, so that one stall (the page's own first
   * paints, image decoding) does not decide; if the fastest is too short to
   * time, the batch doubles again.
   */
  const timeBatches = async (work, maxBatch) => {
    const once = async (batch) => {
      const t0 = performance.now();
      work(batch);
      await gpuIdle();
      return performance.now() - t0;
    };
    work(1); // warm-up: driver-side compilation, first uploads
    await gpuIdle();
    for (let batch = 1; ; batch *= 2) {
      let ms = await once(batch);
      if (ms < 25 && batch < maxBatch) continue;
      ms = Math.min(ms, await once(batch), await once(batch));
      if (ms < 12 && batch < maxBatch) continue;
      return ms / batch;
    }
  };
  /** Lattice throughput on this GPU, million cell updates per second (the steps count towards the pre-roll). */
  const timeLattice = async () => (sim.nx * sim.ny) / ((await timeBatches((n) => sim.runSteps(n), 4096)) * 1e3);
  /** GPU time of a frame's fixed work, ms: flow extraction, the smoke's passes and the display at the canvas's size. */
  const timeFrame = async () => {
    const work = () => {
      renderer.updateFlow();
      // stepDye's passes with the rake shut (and the smoke cleared afterwards).
      dye.step({ steps: 1, flowTex: renderer.flowTex, decay: [1, 1], rake: [0, 0, 1, 1], rakeSrc: [4, 0, 0, 0], splat: null });
      dye.buildMips();
      renderer.draw(dye, {
        width: canvas.width,
        height: canvas.height,
        css: L.css,
        dpr: canvas.width / Math.max(1, L.css[0]),
        view: L.view,
        fade: 0,
        look: theme.look,
        scrims,
        scrimCount,
        seed: 0,
      });
    };
    const ms = await timeBatches((n) => {
      for (let i = 0; i < n; i++) work();
    }, 128);
    dye.clear();
    return ms;
  };
  /** Share of the GPU's time a frame's fixed work takes at 60 fps. */
  const frameShare = () => (fit.frameMs * 60) / 1000;
  /**
   * The lattice's demand at full speed (MLUPS), given the share of the GPU it
   * may take: at most 1/headroom, and what the frame's fixed work and a
   * reserve for the page leave.
   */
  const demand = () => {
    const share = Math.max(0.05, Math.min(1 / o.headroom, 1 - o.reserve - frameShare()));
    return (sim.nx * sim.ny * o.stepsPerSecond) / 1e6 / share;
  };
  const calibrate = async () => {
    // Let the page's first paints go by: they share the GPU and would skew the timings.
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    // The display first: past frameBudgetMs, fewer canvas pixels. Its cost
    // goes with the pixel count, and the smoke is ~1 texel per CSS px anyway.
    fit.frameMs = await timeFrame();
    if (fit.frameMs > o.frameBudgetMs) {
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const lower = Math.max(o.minDpr, dpr * Math.sqrt(o.frameBudgetMs / fit.frameMs));
      if (lower < dpr - 0.05) {
        fit.maxDpr = lower;
        sizeCanvas();
        fit.frameMs = await timeFrame();
      }
    }
    fit.measured[sim.precision] = await timeLattice();
    // fp16 halves the bytes per step but spends ALU on rounding (a GPU that is
    // short of compute rather than bandwidth runs it slower): tried only when
    // fp32 falls short, kept only when it wins.
    if (o.precision === 'auto' && sim.precision === 'fp32' && fit.measured.fp32 < demand()) {
      fit.precision = 'fp16';
      build();
      if (sim.precision === 'fp16') fit.measured.fp16 = await timeLattice();
      if (!(fit.measured.fp16 > fit.measured.fp32 * 1.1)) {
        fit.precision = 'fp32';
        build();
      }
    }
    let mlups = fit.measured[sim.precision];
    // Still short: fewer cells (Re drops with the logo's height in cells, the look survives).
    if (mlups < demand()) {
      const budget = touchFirst ? o.cellBudgetTouch : o.cellBudget;
      const share = Math.max(o.minCellShare, (mlups / demand()) * 0.97);
      fit.cellShare = Math.min(1, (share * sim.nx * sim.ny) / budget);
      L = measure(null) ?? L;
      build();
      mlups = fit.measured.fitted = await timeLattice();
    }
    // Still short: a slower flow. When even the slowest flow and the frame's
    // fixed work would take most of the GPU, the static wordmark is the better hero.
    const slowest = (sim.nx * sim.ny * o.stepsPerSecond * o.minSpeed) / 1e6 / mlups + frameShare();
    if (slowest > 0.85) {
      throw new Error(
        `GPU too slow for the wind tunnel (${mlups.toFixed(0)} MLUPS, ${fit.frameMs.toFixed(1)} ms per frame)`,
      );
    }
    const ratio = mlups / demand();
    state.speed = Math.min(1, Math.max(o.minSpeed, ratio));
    fit.introBoost = Math.min(o.introBoost, Math.max(1, ratio));
    const cells = sim.nx * sim.ny;
    fit.prerollBatch = Math.round(Math.min(100, Math.max(2, (mlups * 1e3 * o.prerollFrameMs) / cells)));
  };
  if (o.calibrate) {
    try {
      await calibrate();
    } catch (err) {
      renderer?.destroy();
      sim?.destroy();
      dye?.destroy();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      throw err;
    }
  }

  let relayoutTimer = 0;
  const relayout = () => {
    relayoutTimer = 0;
    if (destroyed || lost) return;
    sizeCanvas();
    measureScrims();
    const next = measure(sim);
    if (!next) return;
    const prev = L;
    L = next;
    if (next.nx !== sim.nx || next.ny !== sim.ny) build(prev);
    else sim.setMask(buildMask(L));
    pointer.active = false;
    stroke.vx = stroke.vy = 0;
    stroke.live = false;
    schedule();
  };
  const ro = new ResizeObserver(() => {
    sizeCanvas(); // keep the picture sharp right away; the lattice follows once resizing settles
    measureScrims();
    clearTimeout(relayoutTimer);
    relayoutTimer = setTimeout(relayout, 180);
  });
  ro.observe(canvas);
  ro.observe(logo);
  for (const el of o.protect) el && ro.observe(el);

  // ---- pointer: strokes in lattice coordinates, consumed once per frame ----
  const pointer = { active: false, x: 0, y: 0, px: 0, py: 0 };
  const toLattice = (e) => {
    const r = canvas.getBoundingClientRect();
    return [L.view[0] + (e.clientX - r.left) * L.s, L.view[1] + (e.clientY - r.top) * L.s];
  };
  const onMove = (e) => {
    const [x, y] = toLattice(e);
    if (!pointer.active) {
      pointer.active = true;
      pointer.px = x;
      pointer.py = y;
    }
    pointer.x = x;
    pointer.y = y;
  };
  const onEnd = () => (pointer.active = false);
  const onLeave = (e) => {
    if (!e.relatedTarget) pointer.active = false;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onMove, { passive: true });
  window.addEventListener('pointerup', onEnd, { passive: true });
  window.addEventListener('pointercancel', onEnd, { passive: true });
  document.addEventListener('pointerout', onLeave, { passive: true });
  // Page scroll moves the canvas under a still mouse: not a stroke.
  const onScroll = () => (pointer.active = false);
  window.addEventListener('scroll', onScroll, { passive: true });

  // Pointer velocity in cells per step, smoothed over frames: mouse events
  // and frames do not line up, and a stir that flickers on and off between
  // frames pumps sound into the tunnel.
  //
  // The stir source chases the pointer but never faster than stirMaxSource
  // cells per step: the lattice speed of sound is 0.577, and a forcing that
  // moves faster than that (a quick flick easily does) drags a Mach cone of
  // grid-scale stripes behind it. On a very fast flick the source lags and,
  // past a few radii, jumps ahead.
  const stroke = { vx: 0, vy: 0, x: 0, y: 0, live: false };
  const takeStroke = (n, dt) => {
    if (n <= 0) return null;
    const radius = Math.max(3, o.stirRadius * L.logo[3]);
    let rvx = 0;
    let rvy = 0;
    if (pointer.active) {
      if (!stroke.live) {
        stroke.live = true;
        stroke.x = pointer.x;
        stroke.y = pointer.y;
      }
      let dx = pointer.x - stroke.x;
      let dy = pointer.y - stroke.y;
      let d = Math.hypot(dx, dy);
      const maxLag = 4 * radius;
      if (d > maxLag) {
        stroke.x += dx * (1 - maxLag / d);
        stroke.y += dy * (1 - maxLag / d);
        dx = pointer.x - stroke.x;
        dy = pointer.y - stroke.y;
        d = maxLag;
      }
      const move = Math.min(d, o.stirMaxSource * n);
      if (d > 1e-6) {
        rvx = (dx / d) * (move / n);
        rvy = (dy / d) * (move / n);
      }
    } else {
      stroke.live = false;
    }
    const x0 = stroke.x;
    const y0 = stroke.y;
    stroke.x += rvx * n;
    stroke.y += rvy * n;
    const a = 1 - Math.exp(-dt / o.stirSmoothing);
    stroke.vx += (rvx - stroke.vx) * a;
    stroke.vy += (rvy - stroke.vy) * a;
    const v = Math.hypot(stroke.vx, stroke.vy);
    if (v < 1e-4) return null;
    // A pass over a cell lasts ~sqrt(pi) r / v steps, so this kick per step
    // leaves stirImpulse * tanh(v / stirSpeedRef) behind whatever the speed.
    const strength = Math.tanh(v / o.stirSpeedRef);
    const kick = (o.stirImpulse * strength * v) / (Math.sqrt(Math.PI) * radius);
    return {
      x0,
      y0,
      x1: stroke.x,
      y1: stroke.y,
      ax: (stroke.vx / v) * kick,
      ay: (stroke.vy / v) * kick,
      radius,
      strength,
    };
  };

  /** The rake band [top, bottom] in lattice rows, and its streak spacing. */
  const rakeBand = () => {
    const h = L.logo[3];
    const cy = L.logo[1] + h / 2;
    const spacing = Math.max(o.rakeSpacing * h, o.rakeMinSpacing * L.s);
    const extent = (L.css[0] < 640 ? o.rakeExtentNarrow : o.rakeExtent) * h;
    const half = Math.floor(extent / spacing) * spacing;
    return [cy - half, cy + half, spacing];
  };

  /**
   * Carries the dye through the last n lattice steps (renderer.flowTex must
   * be current) and releases the rake: streaks every rakeSpacing logo heights
   * across a band centred on the logo, at the inlet.
   */
  const stepDye = (n, splat) => {
    const [top, bottom, spacing] = rakeBand();
    dye.step({
      steps: n,
      flowTex: renderer.flowTex,
      decay: [o.dyeHalfLife, o.freshHalfLife].map((h) => Math.pow(0.5, n / (h * o.stepsPerSecond))),
      rake: [top, bottom, spacing, Math.max(0.35, o.streakWidth * L.s)],
      rakeSrc: [4, (sim.steps - state.dyeFrom) / o.stepsPerSecond, o.rakeIntensity, o.rakePuff],
      splat,
    });
  };

  // ---- loop: runs only while the canvas is on screen and the tab is visible ----
  let onScreen = true;
  let raf = 0;
  let last = 0;
  let lastDrawn = 0;
  let frames = 0;
  let minDt = 1000 / 60;
  let slowFor = 0;
  let fastFor = 0;
  let destroyed = false;
  let lost = false;
  let started = false;
  const notice = (msg) => o.onNotice && o.onNotice(msg);
  /** EMA weight for an interval of `ms`: time-based, so the averages keep up at 2 fps as well as at 120. */
  const ema = (ms) => 1 - Math.exp(-ms / 400);

  const frame = (now) => {
    raf = 0;
    if (destroyed || lost) return;
    const tick = last ? now - last : 1000 / 60;
    last = now;
    const still = reducedMotion.matches;
    const since = state.shownAt ? (now - state.shownAt) / 1000 : 0;
    const intro = state.shownAt && !still && since < o.introSeconds;

    // Governor: if frames take much longer than the display's own interval,
    // or the GPU is still busy with earlier frames, slow the flow down;
    // recover slowly. The intro's extra steps are not held against the GPU.
    if (tick > 4) minDt = Math.min(minDt * 1.0005, Math.max(tick, 4));
    const busy = gpuBehind();
    state.busy += (+busy - state.busy) * ema(tick);
    const behind = 1000 / state.fps > 1.6 * minDt || state.busy > 0.25;
    slowFor = behind && !intro && state.shownAt ? slowFor + tick : 0;
    fastFor = behind ? 0 : fastFor + tick;
    if (slowFor > 1500) {
      state.speed = Math.max(o.minSpeed, state.speed * 0.8);
      slowFor = 0;
    } else if (fastFor > 5000 && state.speed < 1) {
      state.speed = Math.min(1, state.speed * 1.1);
      fastFor = 0;
    }
    // Queue nothing on top of a GPU that is behind. The next frame makes up
    // the time (up to 100 ms), so the demand stays honest and the governor
    // sees it.
    if (busy) {
      schedule();
      return;
    }

    const realDt = lastDrawn ? now - lastDrawn : 1000 / 60;
    const dt = Math.min(realDt, 100);
    lastDrawn = now;
    state.fps += (1000 / realDt - state.fps) * ema(realDt);

    let n = 0;
    let fade = 0;
    if (state.paused && state.shownAt) {
      fade = 1;
    } else if (!state.shownAt) {
      // Pre-roll, hidden, in batches sized to this GPU (calibrate).
      if (!state.prerollAt) {
        state.prerollAt = now;
        state.prerollFrom = sim.steps;
      } else if (state.prerollFrom >= 0 && now - state.prerollAt > 1000) {
        // One second in: cut it to what fits in the time allowed at the pace it runs.
        const ran = now - state.prerollAt;
        const pace = (sim.steps - state.prerollFrom) / ran;
        const left = (still ? o.prerollStillSeconds : o.prerollSeconds) * 1000 - ran;
        const fits = Math.round(sim.steps + Math.max(still ? 0 : o.dyeLead, pace * left));
        if (fits < state.prerollEnd) {
          state.prerollEnd = fits;
          // The rake opens dyeLead steps before the reveal (now, if that has passed).
          if (!still && sim.steps < state.dyeFrom) state.dyeFrom = Math.max(sim.steps, fits - o.dyeLead);
        }
        state.prerollFrom = -1;
      }
      n = Math.max(0, Math.min(fit.prerollBatch, state.prerollEnd - sim.steps));
      if (sim.steps + n >= state.prerollEnd) state.shownAt = now;
    } else {
      fade = still ? 1 : smoothstep(0, o.fadeIn, since);
      if (!still) {
        const boost = 1 + (fit.introBoost - 1) * (1 - smoothstep(0, o.introSeconds, since));
        state.acc += (dt / 1000) * o.stepsPerSecond * state.speed * boost;
        n = Math.min(Math.floor(state.acc), 100);
        state.acc -= Math.floor(state.acc);
      }
    }
    state.rate += ((n * 1000) / realDt - state.rate) * ema(realDt);

    const stir = still || !state.shownAt ? null : takeStroke(n, dt);
    sim.runSteps(n, stir);
    renderer.updateFlow();
    if (n > 0) {
      stepDye(
        n,
        stir && {
          x0: stir.x0,
          y0: stir.y0,
          x1: stir.x1,
          y1: stir.y1,
          amount: o.splatAmount * stir.strength,
          radius: Math.max(0.6, o.splatRadius * L.logo[3]),
          cap: o.splatCap,
        },
      );
    }
    if (frames % 30 === 0) measureScrims(); // the copy animates in, fonts load late
    // Nothing is shown during the pre-roll (the canvas is still transparent): skip the display.
    if (state.shownAt) {
      dye.buildMips();
      renderer.draw(dye, {
        width: canvas.width,
        height: canvas.height,
        css: L.css,
        dpr: canvas.width / Math.max(1, L.css[0]),
        view: L.view,
        fade,
        look: theme.look,
        scrims,
        scrimCount,
        seed: (frames % 61) * 17.31,
      });
    }
    fence();
    if (!started && state.shownAt) {
      started = true;
      o.onStart && o.onStart();
    }

    if (++frames % 30 === 0 && n > 0) {
      const s = sim;
      s.checkDiverged().then((bad) => {
        if (bad && s === sim && !destroyed && !lost) {
          restart();
          notice('diverged, restarted');
        }
      });
    }
    // Reduced motion: stop once the still frame is on screen; theme and
    // layout changes call schedule() to redraw it.
    if (!(still && fade === 1)) schedule();
  };
  const schedule = () => {
    if (!raf && !destroyed && !lost && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    lastDrawn = 0;
  };

  const io = new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    if (onScreen) schedule();
    else stop();
  });
  io.observe(canvas);
  const onVisibility = () => (document.hidden ? stop() : schedule());
  document.addEventListener('visibilitychange', onVisibility);
  const onMotionPref = () => {
    restart();
    schedule();
  };
  reducedMotion.addEventListener('change', onMotionPref);

  const mo = new MutationObserver(() => {
    readTheme();
    schedule();
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });

  const onContextLost = (e) => {
    e.preventDefault();
    lost = true;
    stop();
    o.onLost && o.onLost('WebGL context lost');
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  schedule();

  return {
    get sim() {
      return sim;
    },
    reset() {
      restart();
      schedule();
    },
    /** Switches the colour scheme: a PALETTES name or a { light, dark } object. */
    setPalette(p) {
      palette = typeof p === 'string' ? PALETTES[p] : p;
      readTheme();
      schedule();
    },
    /**
     * Changes options on the fly: smoke and rake (any of the dye/fresh/rake/
     * streak/splat options), flow (uIn, nu, cSmag, stepsPerSecond) or lattice size
     * (logoCells, cellBudget; the flow is resampled onto the new lattice).
     */
    tune(opts) {
      for (const k of Object.keys(opts)) {
        if (/^(dye|fresh|rake|streak|splat|intro|stepsPerSecond)/.test(k)) o[k] = opts[k];
      }
      for (const k of ['uIn', 'nu', 'cSmag']) {
        if (k in opts) o[k] = sim[k] = opts[k];
      }
      if (['logoCells', 'cellBudget', 'cellBudgetTouch', 'dyeDensity', 'dyeBudget'].some((k) => k in opts)) {
        for (const k of ['logoCells', 'cellBudget', 'cellBudgetTouch']) if (k in opts) o[k] = opts[k];
        if ('dyeDensity' in opts || 'dyeBudget' in opts) {
          const prev = L;
          L = measure(null) ?? L;
          build(prev);
        } else {
          relayout();
        }
      }
      schedule();
    },
    /** Freezes the flow (the picture keeps redrawing). */
    setPaused(on) {
      state.paused = !!on;
      schedule();
    },
    /** Runs n extra steps right away, dye included (testing, screenshots). */
    advance(n, batch = 20) {
      for (let k = 0; k < n; k += batch) {
        const m = Math.min(batch, n - k);
        sim.runSteps(m);
        renderer.updateFlow();
        stepDye(m, null);
      }
      state.shownAt = performance.now() - 1e6; // skip the pre-roll, the fade and the intro
      schedule();
    },
    stats() {
      return {
        /** The flow is advancing (not paused, not held still for reduced motion). */
        running: !!state.shownAt && !state.paused && !reducedMotion.matches,
        still: reducedMotion.matches,
        uIn: sim.uIn,
        nu: sim.nu,
        cSmag: sim.cSmag,
        nx: sim.nx,
        ny: sim.ny,
        dye: [dye.width, dye.height],
        precision: sim.precision,
        re: (sim.uIn * L.logo[3]) / sim.nu,
        cellsPerPixel: L.s,
        steps: sim.steps,
        stepsPerSecond: state.rate,
        /** Million lattice-cell updates per second, the usual LBM throughput figure. */
        mlups: (sim.nx * sim.ny * state.rate) / 1e6,
        fps: state.fps,
        speed: state.speed,
        /** Share of frames skipped because the GPU was still busy with earlier ones. */
        busy: state.busy,
        /** Start-up calibration: measured MLUPS per precision tried, and the share of the cell budget in use. */
        measured: { ...fit.measured },
        cellShare: fit.cellShare,
        frameMs: fit.frameMs,
        canvas: [canvas.width, canvas.height],
      };
    },
    destroy() {
      destroyed = true;
      stop();
      clearTimeout(relayoutTimer);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotion.removeEventListener('change', onMotionPref);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      document.removeEventListener('pointerout', onLeave);
      window.removeEventListener('scroll', onScroll);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      for (const s of fences.splice(0)) gl.deleteSync(s);
      renderer?.destroy();
      sim?.destroy();
      dye?.destroy();
      // Hand the GPU memory back now rather than at garbage collection.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
