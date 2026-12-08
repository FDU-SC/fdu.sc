// D2Q9 LBM on WebGL2 (fragment-shader passes over ping-pong float textures),
// adapted from wind-tunnel/web/wind-tunnel/gl-sim.js + lattice.js: the wind
// always comes from the left, the obstacle mask is supplied whole, and each
// step can carry a pointer stir.

import { FULLSCREEN_VS, LBM_INIT_FS, LBM_RESAMPLE_FS, LBM_STEP_FS, REDUCE_BLOCK, REDUCE_FS } from './shaders.js';

/** Texture units, fixed for the whole module. */
export const UNIT = { F0: 0, F1: 1, F2: 2, SOLID: 3, FLOW: 4, OLD: 5, DYE: 6, HAT: 7, VEL: 8 };

export function compileProgram(gl, vsSrc, fsSrc, label = '') {
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`${label} ${type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'} shader: ${log}`);
    }
    return s;
  };
  const vs = shader(gl.VERTEX_SHADER, vsSrc);
  const fs = shader(gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`${label} link: ${gl.getProgramInfoLog(p)}`);
  }
  const loc = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    loc[name] = gl.getUniformLocation(p, name);
  }
  return { program: p, loc };
}

export function texture(gl, w, h, internal, filter) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export function framebuffer(gl, textures) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return ok ? fb : (gl.deleteFramebuffer(fb), null);
}

export class FluidSim {
  /**
   * @param {WebGL2RenderingContext} gl
   * @param {number} nx
   * @param {number} ny
   * @param {{ precision?: 'fp32' | 'fp16' }} [opts] precision: preferred storage; fp16 halves the
   *   memory traffic per step (LBM is bandwidth-bound). Falls back to whatever the GPU can render to.
   */
  constructor(gl, nx, ny, { precision: prefer } = {}) {
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (nx < 16 || ny < 16) throw new Error('lattice too small');
    if (nx > maxTex || ny > maxTex) throw new Error(`lattice ${nx}x${ny} exceeds MAX_TEXTURE_SIZE ${maxTex}`);
    this.gl = gl;
    this.nx = nx;
    this.ny = ny;
    /** Inlet speed and kinematic viscosity, lattice units. */
    this.uIn = 0.07;
    this.nu = 0.007;
    this.cSmag = 0.12;
    this.steps = 0;
    /** 1 = solid, 0 = fluid, row-major with y pointing down. */
    this.solid = new Uint8Array(nx * ny);
    this.solidDirty = true;

    // Most precise float format we can render into.
    const candidates = [];
    if (gl.getExtension('EXT_color_buffer_float')) candidates.push(['fp32', gl.RGBA32F]);
    if (gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')) {
      candidates.push(['fp16', gl.RGBA16F]);
    }
    if (prefer === 'fp16') candidates.reverse();
    for (const [precision, internal] of candidates) {
      const sets = [0, 1].map(() => [0, 1, 2].map(() => texture(gl, nx, ny, internal, gl.NEAREST)));
      const fbs = sets.map((s) => framebuffer(gl, s));
      if (fbs.every(Boolean)) {
        this.precision = precision;
        this.sets = sets;
        this.fbs = fbs;
        break;
      }
      sets.flat().forEach((t) => gl.deleteTexture(t));
      fbs.forEach((f) => f && gl.deleteFramebuffer(f));
    }
    if (!this.sets) throw new Error('WebGL2 is available but cannot render to float textures on this GPU');
    this.cur = 0;

    this.solidTex = texture(gl, nx, ny, gl.R8, gl.NEAREST);
    this.vao = gl.createVertexArray(); // empty: full-screen passes use gl_VertexID

    const defs = (src) => src.replace('//DEFINES', this.precision === 'fp16' ? '#define HALF_STORE' : '');
    this.step = compileProgram(gl, FULLSCREEN_VS, defs(LBM_STEP_FS), 'lbm step');
    this.init = compileProgram(gl, FULLSCREEN_VS, defs(LBM_INIT_FS), 'lbm init');
    this.reduce = compileProgram(gl, FULLSCREEN_VS, defs(REDUCE_FS), 'reduce');
    this.resample = compileProgram(gl, FULLSCREEN_VS, defs(LBM_RESAMPLE_FS), 'resample');
    for (const { program, loc } of [this.step, this.init, this.resample]) {
      gl.useProgram(program);
      gl.uniform1i(loc.uF0, UNIT.F0);
      gl.uniform1i(loc.uF1, UNIT.F1);
      gl.uniform1i(loc.uF2, UNIT.F2);
      gl.uniform1i(loc.uSolid, UNIT.SOLID);
      gl.uniform2i(loc.uN, nx, ny);
    }
    gl.useProgram(this.reduce.program);
    gl.uniform1i(this.reduce.loc.uF2, UNIT.F2);
    gl.uniform2i(this.reduce.loc.uN, nx, ny);

    // Divergence check target and async readback.
    this.rw = Math.ceil(nx / REDUCE_BLOCK);
    this.rh = Math.ceil(ny / REDUCE_BLOCK);
    this.reduceTex = texture(gl, this.rw, this.rh, gl.RGBA8, gl.NEAREST);
    this.reduceFb = framebuffer(gl, [this.reduceTex]);
    this.pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, this.rw * this.rh * 4, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.statusPending = false;
  }

  /** Replaces the obstacle mask (nx*ny bytes, nonzero = solid); a 2-cell frame stays fluid. */
  setMask(mask) {
    const { nx, ny, solid } = this;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        solid[i] = x >= 2 && y >= 2 && x < nx - 2 && y < ny - 2 && mask[i] ? 1 : 0;
      }
    }
    this.solidDirty = true;
  }

  /** Bounding box [x0, x1, y0, y1] of all solid cells, inclusive, or null. */
  solidBbox() {
    const { nx, ny, solid } = this;
    let x0 = nx, x1 = -1, y0 = ny, y1 = -1;
    for (let y = 0; y < ny; y++) {
      const row = y * nx;
      for (let x = 0; x < nx; x++) {
        if (solid[row + x]) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          y1 = y;
        }
      }
    }
    return x1 < 0 ? null : [x0, x1, y0, y1];
  }

  tau0() {
    return 3 * this.nu + 0.5;
  }

  /** Smagorinsky constant folded into the closed-form tau update. */
  smag() {
    return 18 * Math.SQRT2 * this.cSmag * this.cSmag;
  }

  /** Weak Lamb-Oseen vortex behind the obstacles so the wake starts shedding at once. */
  seedVortex() {
    const bb = this.solidBbox();
    if (!bb) return [0, 0, 1, 0];
    const [x0, x1, y0, y1] = bb;
    const span = y1 - y0 + 1;
    return [x1 + 0.6 * span, 0.5 * (y0 + y1), 0.4 * span, 0.15 * this.uIn];
  }

  bindSet(k) {
    const gl = this.gl;
    this.sets[k].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + UNIT.F0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
  }

  /** Binds the mask to its unit, uploading it first if it changed. */
  uploadSolids() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + UNIT.SOLID);
    gl.bindTexture(gl.TEXTURE_2D, this.solidTex);
    if (!this.solidDirty) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.nx, this.ny, gl.RED, gl.UNSIGNED_BYTE, this.solid);
    this.solidDirty = false;
  }

  /** Restart from the free stream plus the seed vortex. */
  reset() {
    const gl = this.gl;
    this.uploadSolids();
    gl.useProgram(this.init.program);
    gl.uniform1f(this.init.loc.uUIn, this.uIn);
    gl.uniform4fv(this.init.loc.uSeed, this.seedVortex());
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, this.nx, this.ny);
    gl.disable(gl.BLEND);
    for (const fb of this.fbs) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.steps = 0;
  }

  /**
   * Starts from another lattice's flow instead of the free stream, so a
   * resize does not throw the developed wake away. `map` = [scale, ox, oy]
   * takes this lattice's coordinates to the old one's.
   */
  resampleFrom(old, map) {
    const gl = this.gl;
    this.uploadSolids();
    const { program, loc } = this.resample;
    gl.useProgram(program);
    gl.uniform1f(loc.uUIn, this.uIn);
    gl.activeTexture(gl.TEXTURE0 + UNIT.OLD);
    gl.bindTexture(gl.TEXTURE_2D, old.sets[old.cur][2]);
    gl.uniform1i(loc.uOld, UNIT.OLD);
    gl.uniform2i(loc.uOldN, old.nx, old.ny);
    gl.uniform3fv(loc.uMap, map);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, this.nx, this.ny);
    gl.disable(gl.BLEND);
    for (const fb of this.fbs) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.steps = old.steps;
  }

  /**
   * Runs `count` time steps. `stir` (or null) is the pointer over the whole
   * batch: { x0, y0, x1, y1, ax, ay, radius } in lattice units, (ax, ay) the
   * kick per step; each step places the stir at its own point along the
   * stroke so the forcing follows the pointer smoothly between frames.
   */
  runSteps(count, stir = null) {
    if (count <= 0) return;
    const gl = this.gl;
    const { loc } = this.step;
    this.uploadSolids();
    gl.useProgram(this.step.program);
    gl.uniform1f(loc.uUIn, this.uIn);
    gl.uniform1f(loc.uTau0, this.tau0());
    gl.uniform1f(loc.uSmag, this.smag());
    if (stir) gl.uniform4f(loc.uStir, stir.ax, stir.ay, 1 / (stir.radius * stir.radius), 1);
    else gl.uniform4f(loc.uStir, 0, 0, 1, 0);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, this.nx, this.ny);
    gl.disable(gl.BLEND);
    for (let k = 0; k < count; k++) {
      if (stir) {
        const t = (k + 0.5) / count;
        gl.uniform2f(loc.uStirPos, stir.x0 + (stir.x1 - stir.x0) * t, stir.y0 + (stir.y1 - stir.y0) * t);
      }
      this.bindSet(this.cur);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbs[1 - this.cur]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.cur ^= 1;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.steps += count;
  }

  /**
   * Resolves true if the state holds NaN/inf or runaway density, null if a
   * check is already in flight. Reads back through a PBO behind a fence, so it
   * never stalls the GPU.
   */
  checkDiverged() {
    if (this.statusPending) return Promise.resolve(null);
    const gl = this.gl;
    this.statusPending = true;
    gl.useProgram(this.reduce.program);
    this.bindSet(this.cur);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reduceFb);
    gl.viewport(0, 0, this.rw, this.rh);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.readPixels(0, 0, this.rw, this.rh, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();

    return new Promise((resolve) => {
      const poll = () => {
        if (gl.isContextLost() || this.destroyed) {
          this.statusPending = false;
          return resolve(null);
        }
        const st = gl.clientWaitSync(sync, 0, 0);
        if (st === gl.TIMEOUT_EXPIRED) return setTimeout(poll, 8);
        gl.deleteSync(sync);
        const px = new Uint8Array(this.rw * this.rh * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        this.statusPending = false;
        let bad = false;
        for (let i = 0; i < px.length; i += 4) if (px[i]) bad = true;
        resolve(st === gl.WAIT_FAILED ? null : bad);
      };
      setTimeout(poll, 0);
    });
  }

  destroy() {
    this.destroyed = true;
    const gl = this.gl;
    if (gl.isContextLost()) return;
    this.sets.flat().forEach((t) => gl.deleteTexture(t));
    this.fbs.forEach((f) => gl.deleteFramebuffer(f));
    gl.deleteTexture(this.solidTex);
    gl.deleteTexture(this.reduceTex);
    gl.deleteFramebuffer(this.reduceFb);
    gl.deleteBuffer(this.pbo);
    gl.deleteVertexArray(this.vao);
    for (const p of [this.step, this.init, this.reduce, this.resample]) gl.deleteProgram(p.program);
  }
}
