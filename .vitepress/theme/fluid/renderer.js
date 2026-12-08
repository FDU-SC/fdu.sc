// Turns the lattice into pictures: a lattice-sized pass extracts a filterable
// flow texture (velocity, vorticity, solid flag) that the smoke is advected
// with, and a full-screen pass draws the smoke through the view rectangle.

import { DISPLAY_FS, FLOW_FS, FULLSCREEN_VS } from './shaders.js';
import { UNIT, compileProgram, framebuffer } from './sim.js';

export class FluidRenderer {
  /**
   * @param {WebGL2RenderingContext} gl
   * @param {import('./sim.js').FluidSim} sim
   */
  constructor(gl, sim) {
    this.gl = gl;
    this.sim = sim;
    const { nx, ny } = sim;

    // Half float is filterable in core WebGL2 and renderable wherever the
    // simulation itself runs (it needs float targets too).
    this.flowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.flowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, nx, ny);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.flowFb = framebuffer(gl, [this.flowTex]);
    if (!this.flowFb) throw new Error('cannot render to RGBA16F');

    this.flow = compileProgram(gl, FULLSCREEN_VS, FLOW_FS.replace('//DEFINES', ''), 'flow');
    gl.useProgram(this.flow.program);
    gl.uniform1i(this.flow.loc.uF2, UNIT.F2);
    gl.uniform1i(this.flow.loc.uSolid, UNIT.SOLID);
    gl.uniform2i(this.flow.loc.uN, nx, ny);

    this.display = compileProgram(gl, FULLSCREEN_VS, DISPLAY_FS.replace('//DEFINES', ''), 'display');
    gl.useProgram(this.display.program);
    gl.uniform1i(this.display.loc.uDye, UNIT.DYE);
    gl.uniform2f(this.display.loc.uN, nx, ny);

    this.vao = gl.createVertexArray();
  }

  /** Refreshes flowTex from the lattice's current state. */
  updateFlow() {
    const { gl, sim } = this;
    gl.disable(gl.BLEND);
    sim.uploadSolids();
    sim.bindSet(sim.cur);
    gl.bindVertexArray(this.vao);
    gl.useProgram(this.flow.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.flowFb);
    gl.viewport(0, 0, sim.nx, sim.ny);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * @param {import('./dye.js').DyeField} dye
   * @param {{
   *   width: number, height: number, css: number[], dpr: number, view: number[], fade: number,
   *   look: ReturnType<typeof import('./palettes.js').resolvePalette>,
   *   scrims: Float32Array, scrimCount: number, seed: number,
   * }} o
   *   width/height: drawing buffer; css: canvas size in CSS px; view: visible lattice rect [x0, y0, w, h];
   *   seed: grain pattern of this frame
   */
  draw(dye, o) {
    const { gl } = this;
    const d = this.display;
    const L = o.look;
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, o.width, o.height);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0 + UNIT.DYE);
    gl.bindTexture(gl.TEXTURE_2D, dye.texture);
    gl.useProgram(d.program);
    gl.uniform4fv(d.loc.uView, o.view);
    gl.uniform2fv(d.loc.uCss, o.css);
    gl.uniform3fv(d.loc.uBg, L.bg);
    gl.uniform3fv(d.loc.uTint, L.tint);
    gl.uniform4f(d.loc.uLook, L.smoke ? 1 : 0, L.gain, L.peak, L.lift);
    gl.uniform4fv(d.loc.uAge, L.age);
    gl.uniform4fv(d.loc.uLight, L.light);
    gl.uniform4fv(d.loc['uScrim[0]'], o.scrims);
    gl.uniform1i(d.loc.uScrims, o.scrimCount);
    gl.uniform2f(d.loc.uScrimK, L.scrim, L.scrimFeather);
    gl.uniform3f(d.loc.uGrid, L.gridSpacing, L.grid, o.dpr);
    gl.uniform3f(d.loc.uFrame, o.fade, L.grain, o.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  destroy() {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    gl.deleteTexture(this.flowTex);
    gl.deleteFramebuffer(this.flowFb);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.flow.program);
    gl.deleteProgram(this.display.program);
  }
}
