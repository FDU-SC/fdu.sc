// Live numbers from the hero's wind tunnel, shared with the rest of the
// homepage (the "live tunnel" section reads them).
import { shallowRef } from 'vue'

/**
 * Latest controller stats (see createHeroFluid().stats()), null until the
 * tunnel runs.
 * @type {import('vue').ShallowRef<null | Record<string, any>>}
 */
export const fluidStats = shallowRef(null)

/**
 * 'starting' (server render, loading, pre-roll), 'live', 'still' (reduced
 * motion: one developed frame, no stepping) or 'off' (no WebGL2: static
 * wordmark).
 * @type {import('vue').ShallowRef<'starting' | 'live' | 'still' | 'off'>}
 */
export const fluidStatus = shallowRef('starting')

export const fmtRe = (re) => (re >= 1000 ? `${(re / 1000).toFixed(1)}k` : re.toFixed(0))

export const fmtInt = (n) => Math.round(n).toLocaleString('en-US')
