// Smoke carried by the flow: a tracer concentration, and the part of it
// released recently, on a grid finer than the lattice, advected once per
// frame with the lattice velocity. This is what the hero shows: smoke-tunnel
// streaks released upstream of the logo, and the trail of the pointer's
// smoke wand.

import { DYE_ADVECT_FS, DYE_CORRECT_FS, DYE_RESAMPLE_FS, DYE_VEL_FS, FULLSCREEN_VS } from './shaders.js';
import { UNIT, compileProgram, framebuffer } from './sim.js';

/** Mip levels kept for the display, which reads old smoke from level 2 and the scatter from level 4. */
const LEVELS = 6;

export class DyeField {
  /**
   * @param {WebGL2RenderingContext} gl
   * @param {number} nx lattice width this dye covers
   * @param {number} ny lattice height
   * @param {number} k dye texels per lattice cell
   */
  constructor(gl, nx, ny, k) {
    this.gl = gl;
    this.nx = nx;
    this.ny = ny;
    this.width = Math.max(16, Math.round(nx * k));
    this.height = Math.max(16, Math.round(ny * k));
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (this.width > maxTex || this.height > maxTex) throw new Error('dye grid exceeds MAX_TEXTURE_SIZE');
    this.levels = Math.min(LEVELS, Math.floor(Math.log2(Math.max(this.width, this.height))) + 1);

    const make = (levels) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, this.width, this.height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, levels - 1);
      return t;
    };
    // Ping-pong state (with mips for the display), the forward-step scratch, and
    // the frame's displacement field on this grid.
    this.tex = [make(this.levels), make(this.levels)];
    this.hat = make(1);
    this.vel = make(1);
    this.fbs = this.tex.map((t) => framebuffer(gl, [t]));
    this.hatFb = framebuffer(gl, [this.hat]);
    this.velFb = framebuffer(gl, [this.vel]);
    if (!this.fbs.every(Boolean) || !this.hatFb || !this.velFb) {
      this.destroy();
      throw new Error('cannot render to RGBA16F (dye)');
    }
    this.cur = 0;
    /** The mip chain is stale (the display reads it). */
    this.mipsDirty = true;

    this.velocity = compileProgram(gl, FULLSCREEN_VS, DYE_VEL_FS.replace('//DEFINES', ''), 'dye velocity');
    this.advect = compileProgram(gl, FULLSCREEN_VS, DYE_ADVECT_FS.replace('//DEFINES', ''), 'dye advect');
    this.correct = compileProgram(gl, FULLSCREEN_VS, DYE_CORRECT_FS.replace('//DEFINES', ''), 'dye correct');
    this.resample = compileProgram(gl, FULLSCREEN_VS, DYE_RESAMPLE_FS.replace('//DEFINES', ''), 'dye resample');
    for (const { program, loc } of [this.velocity, this.advect, this.correct]) {
      gl.useProgram(program);
      gl.uniform1i(loc.uFlow, UNIT.FLOW);
      gl.uniform1i(loc.uVel, UNIT.VEL);
      gl.uniform1i(loc.uDye, UNIT.DYE);
      gl.uniform1i(loc.uHat, UNIT.HAT);
    }
    gl.useProgram(this.velocity.program);
    gl.uniform2i(this.velocity.loc.uSize, this.width, this.height);
    gl.useProgram(this.correct.program);
    gl.uniform2f(this.correct.loc.uN, nx, ny);
    gl.useProgram(this.resample.program);
    gl.uniform1i(this.resample.loc.uOld, UNIT.OLD);
    gl.uniform2i(this.resample.loc.uSize, this.width, this.height);
    this.vao = gl.createVertexArray();
    this.clear();
  }

  get texture() {
    return this.tex[this.cur];
  }

  clear() {
    const gl = this.gl;
    for (const fb of this.fbs) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.mipsDirty = true;
  }

  /**
   * Starts from another dye grid (after a resize). `map` = [scale, ox, oy]
   * takes this lattice's coordinates to the old lattice's, as in
   * FluidSim.resampleFrom.
   */
  resampleFrom(old, [scale, ox, oy]) {
    const gl = this.gl;
    const { program, loc } = this.resample;
    gl.useProgram(program);
    gl.uniform4f(loc.uMap, (this.nx * scale) / old.nx, (this.ny * scale) / old.ny, ox / old.nx, oy / old.ny);
    gl.activeTexture(gl.TEXTURE0 + UNIT.OLD);
    gl.bindTexture(gl.TEXTURE_2D, old.texture);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbs[this.cur]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.mipsDirty = true;
  }

  /**
   * Advances the dye by `steps` lattice steps through the velocity in
   * `flowTex` (FluidRenderer.flowTex), then applies the sources.
   * @param {{
   *   steps: number, flowTex: WebGLTexture, decay: number[],
   *   rake: number[], rakeSrc: number[],
   *   splat: null | { x0: number, y0: number, x1: number, y1: number, amount: number, radius: number, cap: number },
   * }} o
   *   decay: this frame's multipliers [smoke, fresh part]; rake: [top, bottom, spacing, sigma] in cells;
   *   rakeSrc: [source x end, time s, intensity, puff depth]; splat: the wand's stroke (cells) and the
   *   smoke it lays down per frame, up to cap
   */
  step(o) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.width, this.height);
    gl.activeTexture(gl.TEXTURE0 + UNIT.FLOW);
    gl.bindTexture(gl.TEXTURE_2D, o.flowTex);

    gl.useProgram(this.velocity.program);
    gl.uniform2f(this.velocity.loc.uStep, o.steps / this.nx, o.steps / this.ny);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.velFb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.activeTexture(gl.TEXTURE0 + UNIT.VEL);
    gl.bindTexture(gl.TEXTURE_2D, this.vel);
    gl.activeTexture(gl.TEXTURE0 + UNIT.DYE);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.useProgram(this.advect.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hatFb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const { loc } = this.correct;
    gl.useProgram(this.correct.program);
    gl.activeTexture(gl.TEXTURE0 + UNIT.HAT);
    gl.bindTexture(gl.TEXTURE_2D, this.hat);
    gl.uniform2fv(loc.uDecay, o.decay);
    gl.uniform4fv(loc.uRake, o.rake);
    gl.uniform4fv(loc.uRakeSrc, o.rakeSrc);
    const s = o.splat;
    if (s && s.amount > 0) {
      gl.uniform4f(loc.uSplatSeg, s.x0, s.y0, s.x1, s.y1);
      gl.uniform4f(loc.uSplat, s.amount, 1 / (s.radius * s.radius), s.cap, 1);
    } else {
      gl.uniform4f(loc.uSplat, 0, 1, 0, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbs[1 - this.cur]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cur ^= 1;
    this.mipsDirty = true;
  }

  /** Rebuilds the mip chain of the current state if it changed (the display reads it). */
  buildMips() {
    if (!this.mipsDirty) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + UNIT.DYE);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.mipsDirty = false;
  }

  destroy() {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    this.tex?.forEach((t) => gl.deleteTexture(t));
    gl.deleteTexture(this.hat);
    gl.deleteTexture(this.vel);
    this.fbs?.forEach((f) => f && gl.deleteFramebuffer(f));
    this.hatFb && gl.deleteFramebuffer(this.hatFb);
    this.velFb && gl.deleteFramebuffer(this.velFb);
    for (const p of [this.velocity, this.advect, this.correct, this.resample]) p && gl.deleteProgram(p.program);
    this.vao && gl.deleteVertexArray(this.vao);
  }
}
