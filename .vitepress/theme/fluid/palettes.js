// Looks for the hero smoke, after photographs of smoke and dye tunnels: one
// colour, lit, nothing glows. Each palette has a light and a dark variant.
//
//   look:     'smoke' (smoke in a light sheet over a dark page: it scatters
//             the light on it) or 'ink' (dye in water over a light page: it
//             absorbs)
//   color:    smoke: the light falling on it; ink: the ink at full strength
//   gain:     gain on the concentration
//   peak:     amount of the densest smoke (0..1): opacity of smoke, depth of ink
//   lift:     exponent on the concentration; below 1 it brings up thin wisps
//   age:      how far old smoke spreads (0 = crisp everywhere), and the
//             freshness range [from, to] over which it does (1 = just released)
//   scatter:  trace of a wide blur on dense smoke, for depth
//   light:    smoke only: pool of light [x, y, radius] in fractions of the
//             canvas, and the light level at its rim (1 = even light)
//   grain:    film grain on the smoke (0..1)
//   scrim:    how much the smoke fades under the hero's text (0..1)
//   grid:     opacity of the measurement grid (0 = none), gridSpacing in CSS px

export const PALETTES = {
  tunnel: {
    light: {
      look: 'ink',
      color: '#1c2430',
      gain: 1.5,
      peak: 0.8,
      lift: 0.85,
      age: [0.85, 0.12, 0.6],
      scatter: 0.1,
      grain: 0.05,
      scrim: 0.85,
      grid: 0.03,
      gridSpacing: 56,
    },
    dark: {
      look: 'smoke',
      color: '#ebe8e2',
      gain: 1,
      peak: 0.72,
      lift: 0.85,
      age: [0.85, 0.12, 0.6],
      scatter: 0.22,
      light: [0.5, 0.42, 0.62, 0.4],
      grain: 0.06,
      scrim: 0.82,
      grid: 0.03,
      gridSpacing: 56,
    },
  },
};

export const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function hexToSrgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

/** Palette variant + page background (sRGB 0..1) -> display uniforms. */
export function resolvePalette(variant, bgSrgb) {
  const [age, from, to] = variant.age ?? [0, 0, 1];
  return {
    smoke: variant.look === 'smoke',
    tint: hexToSrgb(variant.color).map(toLinear),
    bg: bgSrgb.map(toLinear),
    gain: variant.gain ?? 1,
    peak: variant.peak ?? 0.7,
    lift: variant.lift ?? 1,
    age: [age, from, to, variant.scatter ?? 0],
    light: variant.light ?? [0.5, 0.5, 1, 1],
    grain: variant.grain ?? 0,
    scrim: variant.scrim,
    scrimFeather: 36,
    grid: variant.grid,
    gridSpacing: variant.gridSpacing,
  };
}
