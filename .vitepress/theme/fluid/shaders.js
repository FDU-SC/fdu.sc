// GLSL ES 3.00 sources for the homepage wind tunnel.
//
// The lattice passes are the WebGL2 backend of wind-tunnel/web (regularised
// BGK + Smagorinsky, half-way bounce-back, sponges), cut down to a wind from
// the left and extended with a pointer "stir" force. The drawing passes are
// new: the flow carries smoke on a grid finer than the lattice (smoke-tunnel
// streaks), and the picture is rebuilt at screen resolution from it, lit and
// developed like a photograph of a smoke tunnel (B-spline upsampling, ageing
// smoke spreads, a pool of light, grain).
//
// Lattice state, 3 RGBA float textures per ping-pong set:
//   F0 = f0 f1 f2 f3,  F1 = f4 f5 f6 f7,  F2 = f8 (rho - 1) ux uy
// Populations are stored as deviations f_i - w_i (keeps fp16 storage usable).
// Texel row y is lattice row y (y grows downward on screen).
const HEADER = /* glsl */ `#version 300 es
//DEFINES
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** Full-screen triangle; lattice passes use gl_FragCoord, the display pass uses vUv (origin top-left). */
export const FULLSCREEN_VS = /* glsl */ `${HEADER}
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

// The 9 populations travel as a vec4 pair plus a float, never as an array:
// some mobile drivers reject the array code ANGLE generates.
const LBM_COMMON = /* glsl */ `
uniform ivec2 uN;
uniform float uUIn;
uniform sampler2D uSolid;

// Direction order: rest, E, S, W | N, SE, SW, NW | NE   (y grows downward)
const vec4 CXA = vec4(0.0, 1.0, 0.0, -1.0);
const vec4 CYA = vec4(0.0, 0.0, 1.0, 0.0);
const vec4 CXB = vec4(0.0, 1.0, -1.0, -1.0);
const vec4 CYB = vec4(-1.0, 1.0, 1.0, -1.0);
const float CX8 = 1.0;
const float CY8 = -1.0;
const vec4 WA = vec4(4.0 / 9.0, 1.0 / 9.0, 1.0 / 9.0, 1.0 / 9.0);
const vec4 WB = vec4(1.0 / 9.0, 1.0 / 36.0, 1.0 / 36.0, 1.0 / 36.0);
const float W8 = 1.0 / 36.0;

layout(location = 0) out vec4 oF0;
layout(location = 1) out vec4 oF1;
layout(location = 2) out vec4 oF2;

bool solidAt(ivec2 p) {
  return texelFetch(uSolid, p, 0).r > 0.0;
}

vec4 feqA(float rho, vec2 u) {
  vec4 cu = 3.0 * (CXA * u.x + CYA * u.y);
  return WA * rho * (1.0 + cu + 0.5 * cu * cu - 1.5 * dot(u, u));
}
vec4 feqB(float rho, vec2 u) {
  vec4 cu = 3.0 * (CXB * u.x + CYB * u.y);
  return WB * rho * (1.0 + cu + 0.5 * cu * cu - 1.5 * dot(u, u));
}
float feq8(float rho, vec2 u) {
  float cu = 3.0 * (CX8 * u.x + CY8 * u.y);
  return W8 * rho * (1.0 + cu + 0.5 * cu * cu - 1.5 * dot(u, u));
}

#ifdef HALF_STORE
// Round to the nearest half float ourselves (ties to even), so the render
// target conversion is exact even on GPUs that convert by truncation.
float toHalf(float x) {
  uint bits = floatBitsToUint(x);
  int e = int((bits >> 23u) & 0xffu) - 127;
  float ulp = exp2(float(max(e, -14) - 10));
  return roundEven(x / ulp) * ulp;
}
vec4 toHalf(vec4 v) {
  return vec4(toHalf(v.x), toHalf(v.y), toHalf(v.z), toHalf(v.w));
}
#else
vec4 toHalf(vec4 v) {
  return v;
}
#endif

void store(vec4 a, vec4 b, float c) {
  float rho = dot(a, vec4(1.0)) + dot(b, vec4(1.0)) + c;
  vec2 m = vec2(dot(a, CXA) + dot(b, CXB) + c * CX8, dot(a, CYA) + dot(b, CYB) + c * CY8);
  oF0 = toHalf(a - WA);
  oF1 = toHalf(b - WB);
  oF2 = toHalf(vec4(c - W8, rho - 1.0, m / rho));
}
`;

export const LBM_STEP_FS = /* glsl */ `${HEADER}
${LBM_COMMON}
uniform sampler2D uF0;
uniform sampler2D uF1;
uniform sampler2D uF2;
uniform float uTau0;
uniform float uSmag;
// Pointer stir for this step: a vortex dipole centred on the pointer.
uniform vec2 uStirPos; // centre, lattice coords
uniform vec4 uStir;    // kick per step at the centre (xy), 1 / radius^2, on (> 0)

float ramp(float d, float width) {
  float t = (width - d) / width;
  return t * t;
}

// Pressure-only sponge across a line of len cells with a free-slip wall at both ends.
float wallSponge(int i, int len) {
  if (i == 0 || i == len - 1) return 0.0;
  int d = min(i, len - 1 - i) - 1;
  if (d >= min(24, len / 4)) return 0.0;
  return 0.08 * ramp(float(d), 24.0);
}

// Free-stream sponge growing toward the outlet (far end).
float outletSponge(int i, int len) {
  if (i == len - 1) return 0.0;
  int d = len - 2 - i;
  if (d >= min(48, len / 4)) return 0.0;
  return 0.05 * ramp(float(d), 48.0);
}

// Velocity increment the pointer adds at cell p (zero almost everywhere).
//
// The kick is divergence-free: the velocity of the stream function
// psi = A s G, with G a Gaussian, a the coordinate along the stroke and s
// across it. That is a jet along the stroke with return flow at its sides,
// the vortex pair a moving paddle leaves behind. A plain push would compress
// the fluid ahead of it and rarefy it behind, and in the (weakly
// compressible) lattice fluid that radiates as sound, which the pressure view
// shows as fast concentric ripples.
vec2 stirKick(ivec2 p, vec2 u) {
  if (uStir.w <= 0.0) return vec2(0.0);
  vec2 x = vec2(p) + 0.5 - uStirPos;
  float k = uStir.z;
  float q = dot(x, x) * k;
  if (q > 9.0) return vec2(0.0);
  float amp = length(uStir.xy);
  vec2 d = uStir.xy / amp;
  vec2 n = vec2(-d.y, d.x);
  float a = dot(x, d);
  float s = dot(x, n);
  vec2 kick = amp * exp(-q) * ((1.0 - 2.0 * s * s * k) * d + 2.0 * a * s * k * n);
  // Never drive the local flow toward the compressibility limit.
  return kick * clamp((0.16 - length(u)) / 0.05, 0.0, 1.0);
}

// Pull-stream + collide for an interior cell; result in (a, b, c).
void update(ivec2 p, out vec4 a, out vec4 b, out float c) {
  if (solidAt(p)) {
    a = WA;
    b = WB;
    c = W8;
    return;
  }
  vec4 ha = texelFetch(uF0, p, 0) + WA;
  vec4 hb = texelFetch(uF1, p, 0) + WB;
  float hc = texelFetch(uF2, p, 0).x + W8;

  // f_i comes from p - c_i; a solid source reflects our own opposite population.
  ivec2 s;
  a.x = ha.x;
  s = p + ivec2(-1, 0); a.y = solidAt(s) ? ha.w : texelFetch(uF0, s, 0).y + WA.y;
  s = p + ivec2(0, -1); a.z = solidAt(s) ? hb.x : texelFetch(uF0, s, 0).z + WA.z;
  s = p + ivec2(1, 0);  a.w = solidAt(s) ? ha.y : texelFetch(uF0, s, 0).w + WA.w;
  s = p + ivec2(0, 1);  b.x = solidAt(s) ? ha.z : texelFetch(uF1, s, 0).x + WB.x;
  s = p + ivec2(-1, -1); b.y = solidAt(s) ? hb.w : texelFetch(uF1, s, 0).y + WB.y;
  s = p + ivec2(1, -1); b.z = solidAt(s) ? hc   : texelFetch(uF1, s, 0).z + WB.z;
  s = p + ivec2(1, 1);  b.w = solidAt(s) ? hb.y : texelFetch(uF1, s, 0).w + WB.w;
  s = p + ivec2(-1, 1); c   = solidAt(s) ? hb.z : texelFetch(uF2, s, 0).x + W8;

  float rho = dot(a, vec4(1.0)) + dot(b, vec4(1.0)) + c;
  float invRho = 1.0 / rho;
  vec2 u = vec2(dot(a, CXA) + dot(b, CXB) + c * CX8, dot(a, CYA) + dot(b, CYB) + c * CY8) * invRho;

  vec4 ea = feqA(rho, u);
  vec4 eb = feqB(rho, u);
  float ec = feq8(rho, u);
  vec4 qa = a - ea;
  vec4 qb = b - eb;
  float qc = c - ec;

  // Non-equilibrium momentum flux -> local eddy viscosity.
  float diag = qb.y + qb.z + qb.w + qc;
  float pxx = qa.y + qa.w + diag;
  float pyy = qa.z + qb.x + diag;
  float pxy = qb.y - qb.z + qb.w - qc;
  float piMag = sqrt(pxx * pxx + pyy * pyy + 2.0 * pxy * pxy);
  float tau = 0.5 * (uTau0 + sqrt(uTau0 * uTau0 + uSmag * piMag * invRho));

  // Regularised non-equilibrium part, scaled by (1 - omega).
  float k = (1.0 - 1.0 / tau) * 4.5;
  float tr = pxx + pyy;
  float r0 = k * (4.0 / 9.0) * (-tr / 3.0);
  float rx = k * (1.0 / 9.0) * (2.0 / 3.0 * pxx - pyy / 3.0);
  float ry = k * (1.0 / 9.0) * (2.0 / 3.0 * pyy - pxx / 3.0);
  float rd = k * (1.0 / 36.0) * (2.0 / 3.0 * tr + 2.0 * pxy);
  float ra = k * (1.0 / 36.0) * (2.0 / 3.0 * tr - 2.0 * pxy);

  float sp = wallSponge(p.y, uN.y);
  float sf = outletSponge(p.x, uN.x);
  vec2 u0 = vec2(uUIn, 0.0);
  float absorb = sp * (1.0 - rho) * invRho;

  vec4 pa = ea + vec4(r0, rx, ry, rx) + absorb * ea;
  vec4 pb = eb + vec4(ry, rd, ra, rd) + absorb * eb;
  float pc = ec + ra + absorb * ec;

  // Pointer force, exact-difference method: shift the equilibrium by du.
  vec2 du = stirKick(p, u);
  if (du != vec2(0.0)) {
    vec2 u2 = u + du;
    pa += feqA(rho, u2) - ea;
    pb += feqB(rho, u2) - eb;
    pc += feq8(rho, u2) - ec;
  }

  a = pa + sf * (feqA(1.0, u0) - pa);
  b = pb + sf * (feqB(1.0, u0) - pb);
  c = pc + sf * (feq8(1.0, u0) - pc);
}

// One time step for every cell, border included: border cells recompute the
// interior cell they copy (outlet) or mirror (free-slip wall); the inlet
// column is pinned to the free-stream equilibrium.
void main() {
  ivec2 g = ivec2(gl_FragCoord.xy);
  int nx = uN.x;
  int ny = uN.y;
  ivec2 s = g;
  bool mirror = false;
  if (s.y == 0) { s.y = 1; mirror = true; } else if (s.y == ny - 1) { s.y = ny - 2; mirror = true; }
  bool inlet = s.x == 0;
  if (s.x == nx - 1) s.x = nx - 2; // zero-gradient outlet

  vec4 a;
  vec4 b;
  float c;
  if (inlet) {
    vec2 u0 = vec2(uUIn, 0.0);
    a = feqA(1.0, u0);
    b = feqB(1.0, u0);
    c = feq8(1.0, u0);
  } else {
    update(s, a, b, c);
  }

  if (mirror) {
    // Reflect y: 2<->4, 5<->8, 6<->7.
    store(vec4(a.x, a.y, b.x, a.w), vec4(a.z, c, b.w, b.z), b.y);
  } else {
    store(a, b, c);
  }
}
`;

/** Free stream plus an optional Lamb-Oseen seed vortex; solids at rest. */
export const LBM_INIT_FS = /* glsl */ `${HEADER}
${LBM_COMMON}
uniform vec4 uSeed; // x, y, core radius, peak swirl (0 = none)

void main() {
  ivec2 g = ivec2(gl_FragCoord.xy);
  vec2 u = vec2(uUIn, 0.0);
  if (uSeed.w > 0.0) {
    vec2 d = vec2(g) - uSeed.xy;
    float r2 = max(dot(d, d), 1e-6);
    float rc = uSeed.z;
    float swirl = uSeed.w * 1.4 * rc * (1.0 - exp(-r2 / (rc * rc))) / r2;
    u += swirl * vec2(-d.y, d.x);
  }
  if (solidAt(g)) u = vec2(0.0);
  store(feqA(1.0, u), feqB(1.0, u), feq8(1.0, u));
}
`;

/**
 * Starts a new lattice from an old one (after a resize): equilibrium at the
 * old density and velocity, bilinearly resampled. uMap takes a new cell
 * centre to old lattice coordinates (q_old = q_new * scale + offset); cells
 * that fall outside the old lattice get the free stream.
 */
export const LBM_RESAMPLE_FS = /* glsl */ `${HEADER}
${LBM_COMMON}
uniform sampler2D uOld; // old F2: f8, rho - 1, ux, uy
uniform ivec2 uOldN;
uniform vec3 uMap;      // scale, offset.xy

vec3 oldAt(ivec2 p) {
  return texelFetch(uOld, clamp(p, ivec2(0), uOldN - 1), 0).yzw;
}

void main() {
  ivec2 g = ivec2(gl_FragCoord.xy);
  vec2 q = (vec2(g) + 0.5) * uMap.x + uMap.yz - 0.5; // old texel-centre coords
  float rho = 1.0;
  vec2 u = vec2(uUIn, 0.0);
  if (all(greaterThanEqual(q, vec2(0.0))) && all(lessThanEqual(q, vec2(uOldN - 1)))) {
    ivec2 i = ivec2(floor(q));
    vec2 f = q - vec2(i);
    vec3 m = mix(mix(oldAt(i), oldAt(i + ivec2(1, 0)), f.x), mix(oldAt(i + ivec2(0, 1)), oldAt(i + ivec2(1, 1)), f.x), f.y);
    rho = 1.0 + m.x;
    u = m.yz;
  }
  if (solidAt(g)) {
    rho = 1.0;
    u = vec2(0.0);
  }
  store(feqA(rho, u), feqB(rho, u), feq8(rho, u));
}
`;

/** Divergence check: one fragment per BLOCK x BLOCK tile, 1 if it holds NaN/inf or runaway density. */
export const REDUCE_BLOCK = 16;
export const REDUCE_FS = /* glsl */ `${HEADER}
uniform sampler2D uF2;
uniform ivec2 uN;
out vec4 oBad;

void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * ${REDUCE_BLOCK};
  float bad = 0.0;
  for (int dy = 0; dy < ${REDUCE_BLOCK}; dy++) {
    for (int dx = 0; dx < ${REDUCE_BLOCK}; dx++) {
      ivec2 p = base + ivec2(dx, dy);
      if (p.x < uN.x && p.y < uN.y) {
        float rho = texelFetch(uF2, p, 0).y + 1.0;
        if (!(rho > 0.05 && rho < 20.0)) bad = 1.0;
      }
    }
  }
  oBad = vec4(bad, 0.0, 0.0, 1.0);
}
`;

/**
 * Lattice -> flow texture, still at lattice resolution, half float so it can
 * be filtered: rg = velocity (cells per step), b = vorticity, a = solid flag.
 * Low viscosity leaves a grid-scale checkerboard in the lattice fields; the
 * 3x3 binomial on the velocity and the central differences of the curl both
 * cancel that Nyquist mode, while real flow features span many cells.
 */
export const FLOW_FS = /* glsl */ `${HEADER}
uniform sampler2D uF2;
uniform sampler2D uSolid;
uniform ivec2 uN;
out vec4 oFlow;

vec2 velAt(ivec2 p) {
  return texelFetch(uF2, clamp(p, ivec2(0), uN - 1), 0).zw;
}

void main() {
  ivec2 g = ivec2(gl_FragCoord.xy);
  vec2 n = velAt(g + ivec2(0, -1));
  vec2 s = velAt(g + ivec2(0, 1));
  vec2 e = velAt(g + ivec2(1, 0));
  vec2 w = velAt(g + ivec2(-1, 0));
  vec2 u = vec2(0.0);
  for (int j = -2; j <= 2; j++) {
    float wy = j == 0 ? 6.0 : (j == 1 || j == -1 ? 4.0 : 1.0);
    for (int i = -2; i <= 2; i++) {
      float wx = i == 0 ? 6.0 : (i == 1 || i == -1 ? 4.0 : 1.0);
      u += wx * wy * velAt(g + ivec2(i, j));
    }
  }
  u /= 256.0;
  float curl = 0.5 * ((e.y - w.y) - (s.x - n.x));
  bool solid = texelFetch(uSolid, g, 0).r > 0.0;
  oFlow = vec4(solid ? vec2(0.0) : u, curl, solid ? 1.0 : 0.0);
}
`;

// Cubic B-spline sample of mip level lod at normalised position uv: C2-smooth,
// 4 bilinear taps.
const BSPLINE = /* glsl */ `
vec4 bspline(sampler2D tex, vec2 uv, float lod) {
  vec2 size = vec2(textureSize(tex, int(lod)));
  vec2 st = uv * size - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / size;
  vec2 h1 = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * textureLod(tex, h0, lod) + g1.x * textureLod(tex, vec2(h1.x, h0.y), lod)) +
         g1.y * (g0.x * textureLod(tex, vec2(h0.x, h1.y), lod) + g1.x * textureLod(tex, h1, lod));
}
`;

// ---- dye: smoke carried by the flow ----
//
// The dye lives on its own grid, finer than the lattice (about one texel per
// CSS pixel), so filaments come out much thinner than the flow structures
// that stretch them, as smoke does. Advection is MacCormack (forward
// semi-Lagrangian, then half the error of a backward trip, clamped to the
// neighbours of the departure point so it cannot overshoot), which keeps
// streaks crisp across a whole screen of travel where plain semi-Lagrangian
// would blur them in a second. Channels: r = smoke concentration; g = the
// part of it released recently (it decays faster, so g / r says how fresh the
// smoke is: fresh smoke is drawn crisp, old smoke spread out); b, a unused.

const DYE_COMMON = /* glsl */ `
uniform sampler2D uVel; // this frame's displacement in uv, on the dye grid (DYE_VEL_FS)

vec2 vel(vec2 uv) {
  return texture(uVel, uv).xy;
}
`;

/**
 * The frame's dye displacement (velocity x steps, in uv) on the dye grid,
 * from the lattice velocity by cubic B-spline. Sampling the lattice
 * bilinearly instead would kink the velocity gradient at every lattice line,
 * and filaments that cross those lines at a shallow angle pick up a kink at
 * each one: zigzags all along the wake.
 */
export const DYE_VEL_FS = /* glsl */ `${HEADER}
uniform sampler2D uFlow;
uniform ivec2 uSize;
uniform vec2 uStep; // lattice steps / lattice size
out vec4 oVel;
${BSPLINE}
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(uSize);
  oVel = vec4(bspline(uFlow, uv, 0.0).xy * uStep, 0.0, 0.0);
}
`;

/** Forward semi-Lagrangian step (midpoint backtrace). */
export const DYE_ADVECT_FS = /* glsl */ `${HEADER}
${DYE_COMMON}
uniform sampler2D uDye;
out vec4 oDye;

void main() {
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uDye, 0));
  vec2 back = uv - vel(uv - 0.5 * vel(uv));
  oDye = textureLod(uDye, back, 0.0);
}
`;

/**
 * MacCormack correction, then sources and sinks: decay, the smoke rake at
 * the inlet, the pointer's smoke wand, and nothing inside solids.
 */
export const DYE_CORRECT_FS = /* glsl */ `${HEADER}
${DYE_COMMON}
uniform sampler2D uFlow; // for the solid flag
uniform sampler2D uDye; // previous state
uniform sampler2D uHat; // forward step of it
uniform vec2 uN;        // lattice size
uniform vec2 uDecay;    // multipliers for this frame: smoke (r), its fresh part (g)
// Smoke rake: streaks every spacing cells across [top, bottom], released at x < uRakeSrc.x.
uniform vec4 uRake;     // top, bottom, spacing, streak sigma (lattice cells)
uniform vec4 uRakeSrc;  // source x end (cells), time (s), intensity, puff depth
// Smoke wand: the pointer's trail along this frame's stroke.
uniform vec4 uSplatSeg; // x0, y0, x1, y1 (cells)
uniform vec4 uSplat;    // amount, 1 / r^2, cap, on (> 0)
out vec4 oDye;

float hash11(float n) {
  return fract(sin(n * 91.3458) * 47453.5453);
}

// One streak per spacing, like the beads of oil on a smoke wire. Each streak
// starts on its own (a staggered release as the tunnel spins up), carries
// its own share of smoke and puffs now and then, so the flow reads as moving
// even where it runs straight.
float rake(float y, float t) {
  float k = floor((y - uRake.x) / uRake.z + 0.5);
  float yc = uRake.x + k * uRake.z;
  if (yc < uRake.x - 1e-3 || yc > uRake.y + 1e-3) return 0.0;
  float d = (y - yc) / uRake.w;
  float start = 0.7 * hash11(k + 3.0);
  float on = smoothstep(start, start + 0.35, t);
  float period = 1.6 + 1.8 * hash11(k + 11.0);
  float ph = fract(t / period + hash11(k + 29.0));
  float puff = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.1, 0.34, ph));
  float level = (1.0 - uRakeSrc.w) + uRakeSrc.w * puff;
  float share = 0.65 + 0.35 * hash11(k + 47.0);
  return exp(-0.5 * d * d) * on * level * share * uRakeSrc.z;
}

void main() {
  ivec2 g = ivec2(gl_FragCoord.xy);
  vec2 size = vec2(textureSize(uDye, 0));
  vec2 uv = gl_FragCoord.xy / size;
  vec2 v = vel(uv);
  vec2 back = uv - vel(uv - 0.5 * v);
  vec2 fwd = uv + vel(uv + 0.5 * v);

  vec4 phi = texelFetch(uDye, g, 0);
  vec4 hat = texelFetch(uHat, g, 0);
  vec4 res = hat + 0.5 * (phi - textureLod(uHat, fwd, 0.0));

  ivec2 i = ivec2(floor(back * size - 0.5));
  ivec2 hi = ivec2(size) - 1;
  vec4 a = texelFetch(uDye, clamp(i, ivec2(0), hi), 0);
  vec4 b = texelFetch(uDye, clamp(i + ivec2(1, 0), ivec2(0), hi), 0);
  vec4 c = texelFetch(uDye, clamp(i + ivec2(0, 1), ivec2(0), hi), 0);
  vec4 d = texelFetch(uDye, clamp(i + ivec2(1, 1), ivec2(0), hi), 0);
  res = clamp(res, min(min(a, b), min(c, d)), max(max(a, b), max(c, d))) * vec4(uDecay, 0.0, 0.0);

  vec2 q = uv * uN;
  if (q.x < uRakeSrc.x) res.rg = vec2(rake(q.y, uRakeSrc.y));

  // The pointer is a smoke wand, as used to probe a real tunnel by hand: a
  // thin trail of fresh smoke along its stroke, topping up towards the cap
  // (so lingering never piles it up), which the flow then carries off. The
  // stroke's start has drifted with this frame's flow, as the smoke released
  // there did: each frame's piece of trail joins the last one end to end
  // instead of stepping sideways from it.
  if (uSplat.w > 0.0) {
    vec2 p0 = uSplatSeg.xy + vel(uSplatSeg.xy / uN) * uN;
    vec2 seg = uSplatSeg.zw - p0;
    float t = clamp(dot(q - p0, seg) / max(dot(seg, seg), 1e-6), 0.0, 1.0);
    vec2 dq = q - p0 - t * seg;
    float s = uSplat.x * exp(-dot(dq, dq) * uSplat.y);
    res.rg += s * clamp(1.0 - res.r / uSplat.z, 0.0, 1.0);
  }

  res *= 1.0 - smoothstep(0.3, 0.7, texture(uFlow, uv).w);
  oDye = max(res, vec4(0.0));
}
`;

/** Carries the dye over to a new grid after a resize; uMap takes new uv to old uv. */
export const DYE_RESAMPLE_FS = /* glsl */ `${HEADER}
uniform sampler2D uOld;
uniform ivec2 uSize;
uniform vec4 uMap; // scale.xy, offset.xy
out vec4 oDye;

void main() {
  vec2 o = gl_FragCoord.xy / vec2(uSize) * uMap.xy + uMap.zw;
  bool inside = all(greaterThanEqual(o, vec2(0.0))) && all(lessThanEqual(o, vec2(1.0)));
  oDye = inside ? textureLod(uOld, o, 0.0) : vec4(0.0);
}
`;

/**
 * Screen-resolution picture, made to look like a photograph of a smoke
 * tunnel, not a light show. Each pixel maps to a lattice position through
 * uView and reads the smoke with a cubic B-spline (C2-smooth, 4 bilinear
 * taps).
 *   Age: smoke spreads as it ages (in a real tunnel the streaks go soft
 *     downstream), so where g / r says it is old, the smoke is read from a
 *     blurred mip level instead of the sharp one. A trace of a wider blur
 *     (scatter) gives dense smoke a little depth.
 *   smoke (dark pages): smoke in a light sheet scatters the light falling on
 *     it. It is mixed over the background towards the colour of that light,
 *     never brighter and never glowing, and the light falls off from a broad
 *     pool, as a lamp's does.
 *   ink (light pages): dye in water absorbs, bg * ink^amount (Beer-Lambert),
 *     so thin wisps tint the paper and dense ones reach the ink colour.
 * The amount saturates with concentration (an exponent, lift, brings up the
 * thin, stretched wisps of the wake), and a fine grain sits on the smoke.
 * Text boxes get a soft scrim (the smoke fades under them) so the copy stays
 * readable, and a faint measurement grid sits on top, like the reference
 * grid on a tunnel window.
 */
export const DISPLAY_FS = /* glsl */ `${HEADER}
uniform sampler2D uDye;
uniform vec4 uView;     // visible rect in lattice coords: x0, y0, w, h
uniform vec2 uN;        // lattice size
uniform vec2 uCss;      // canvas size, CSS px
uniform vec3 uBg;       // page background, linear sRGB
uniform vec3 uTint;     // smoke: the light on it; ink: the ink at full strength (linear sRGB)
uniform vec4 uLook;     // smoke (1) / ink (0), gain on the concentration, peak amount, lift
uniform vec4 uAge;      // how far old smoke spreads (0..1), freshness range over which it does, scatter
uniform vec4 uLight;    // pool of light: centre (canvas uv), radius (canvas uv), level at the rim
uniform vec4 uScrim[4]; // x0, y0, x1, y1 (CSS px)
uniform vec2 uScrimK;   // strength, feather (CSS px)
uniform int uScrims;
uniform vec3 uGrid;     // spacing (CSS px), opacity, device px per CSS px
uniform vec3 uFrame;    // fade, grain, grain seed
in vec2 vUv;
out vec4 oColor;

${BSPLINE}

vec3 toSrgb(vec3 lin) {
  lin = clamp(lin, 0.0, 1.0);
  return mix(12.92 * lin, 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lin));
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = (uView.xy + vUv * uView.zw) / uN;
  vec2 px = vUv * uCss;

  float scrim = 0.0;
  for (int k = 0; k < 4; k++) {
    if (k >= uScrims) break;
    vec4 r = uScrim[k];
    vec2 d = max(max(r.xy - px, px - r.zw), 0.0);
    scrim = max(scrim, 1.0 - smoothstep(0.0, uScrimK.y, length(d)));
  }
  float keep = uFrame.x * (1.0 - uScrimK.x * scrim);

  // Smoke (r) and its fresh part (g): sharp, and spread out (~2.5 px).
  vec2 sharp = bspline(uDye, uv, 0.0).rg;
  vec2 spread = bspline(uDye, uv, 2.0).rg;
  float fresh = clamp(spread.y / max(spread.x, 1e-4), 0.0, 1.0);
  float c = mix(sharp.x, spread.x, uAge.x * (1.0 - smoothstep(uAge.y, uAge.z, fresh)));
  if (uAge.w > 0.0) c += uAge.w * bspline(uDye, uv, 4.0).r;
  float amount = uLook.z * (1.0 - exp(-pow(max(c * uLook.y, 0.0), uLook.w))) * keep;

  vec3 col;
  if (uLook.x > 0.5) {
    vec2 r = (vUv - uLight.xy) / uLight.z;
    float lit = mix(uLight.w, 1.0, exp(-dot(r, r)));
    col = mix(uBg, uTint * lit, amount);
  } else {
    col = uBg * pow(uTint, vec3(amount));
  }
  col = toSrgb(col);
  col *= 1.0 + uFrame.y * amount * (2.0 * hash(gl_FragCoord.xy + uFrame.z) - 1.0);

  // Measurement grid: hairlines with brighter crosses where they meet,
  // mixed in display space so it looks equally faint on light and dark.
  if (uGrid.y > 0.0) {
    vec2 gd = abs(fract(px / uGrid.x + 0.5) - 0.5) * uGrid.x;
    vec2 hair = 1.0 - smoothstep(0.0, 1.0, gd * uGrid.z);
    float tick = step(max(gd.x, gd.y), 4.0) * max(hair.x, hair.y);
    float line = max(max(hair.x, hair.y) * 0.55, tick);
    col = mix(col, uLook.x > 0.5 ? vec3(1.0) : vec3(0.0), line * uGrid.y);
  }
  col += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.3) - 1.0) / 255.0;
  oColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
