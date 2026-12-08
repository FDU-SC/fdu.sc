<script setup>
// Homepage hero: a live D2Q9 wind tunnel behind the FDUSC wordmark, drawn
// like a photograph of a smoke tunnel. A smoke rake upstream releases fine
// streaks; they wrap around the letters and roll up in the wake, and the
// pointer is a smoke wand: it stirs the flow and trails smoke of its own.
// The wordmark is a CSS-masked element (always crisp, and the static
// fallback when WebGL2 is missing); the simulation reads its position to
// place the obstacle.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { VPButton } from 'vitepress/theme'
import { fluidStats as stats, fluidStatus as status, fmtInt, fmtRe } from './fluidStats.js'

const { frontmatter } = useData()
const hero = computed(() => frontmatter.value.fluidHero ?? {})
const wordmark = withBase('/hero/fdusc-wordmark.svg')

const canvas = ref()
const logo = ref()
const eyebrow = ref()
const text = ref()
const tagline = ref()
const actions = ref()
const live = ref(false)
const touch = ref(false)

let ctl = null
let timer = 0
let disposed = false

onMounted(async () => {
  touch.value = matchMedia('(pointer: coarse)').matches
  try {
    const { createHeroFluid } = await import('../fluid/hero-fluid.js')
    if (disposed) return
    // Dev only: ?fluid-precision=fp32|fp16 forces the lattice storage (comparisons, screenshots).
    const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('fluid-precision') : null
    const c = await createHeroFluid({
      ...(forced && { precision: forced }),
      canvas: canvas.value,
      logo: logo.value,
      logoUrl: wordmark,
      // The dye fades under the copy so it stays readable over the wake.
      protect: [eyebrow.value, text.value, tagline.value, actions.value],
      onStart: () => (live.value = true),
      onLost: () => (live.value = false),
    })
    if (disposed) return c.destroy()
    ctl = c
    if (import.meta.env.DEV) window.__fluidHero = c
    const tick = () => {
      const s = ctl.stats()
      stats.value = s
      if (live.value) status.value = s.still ? 'still' : 'live'
    }
    tick()
    timer = setInterval(tick, 1000)
  } catch (err) {
    // No WebGL2 / float render targets: the static wordmark stays.
    status.value = 'off'
    console.warn('[FluidHero] static fallback:', err)
  }
})

onBeforeUnmount(() => {
  disposed = true
  clearInterval(timer)
  ctl?.destroy()
  ctl = null
  stats.value = null
  status.value = 'starting'
})
</script>

<template>
  <section v-if="frontmatter.fluidHero" class="FluidHero" :class="{ live }">
    <canvas ref="canvas" class="field" aria-hidden="true" />

    <div class="container">
      <h1 class="heading">
        <span v-if="hero.name" ref="eyebrow" class="eyebrow">
          <span class="rule" aria-hidden="true" />
          {{ hero.name }}
        </span>
        <span
          ref="logo"
          class="wordmark"
          role="img"
          aria-label="FDUSC"
          :style="{ '--wordmark': `url(${wordmark})` }"
        />
      </h1>
      <p v-if="hero.text" ref="text" class="text">{{ hero.text }}</p>
      <p v-if="hero.tagline" ref="tagline" class="tagline" v-html="hero.tagline" />
      <div v-if="hero.actions?.length" ref="actions" class="actions">
        <VPButton
          v-for="action in hero.actions"
          :key="action.link"
          tag="a"
          size="big"
          :theme="action.theme"
          :text="action.text"
          :href="action.link"
          :target="action.target"
          :rel="action.rel"
        />
      </div>
    </div>

    <div class="hud" aria-hidden="true">
      <div class="hud-inner">
        <p class="readout">
          <span class="on"><i class="dot" :class="{ held: status === 'still' }" />{{ status === 'still' ? 'STILL' : 'LIVE' }}</span>
          <template v-if="stats">
            <span class="wide">D2Q9 LBM</span>
            <span class="wide">{{ stats.nx }}×{{ stats.ny }}</span>
            <span>Re {{ fmtRe(stats.re) }}</span>
            <span v-if="stats.running" class="hot">{{ fmtInt(stats.mlups) }} MLUPS</span>
          </template>
        </p>
        <p v-if="status !== 'still'" class="hint">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 5c3-2 5 2 8 0s3-2 4-1M2 11c3-2 5 2 8 0s3-2 4-1" />
          </svg>
          {{ touch ? '横向滑动' : '移动鼠标' }}，搅动气流
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.FluidHero {
  --hero-pad-x: 24px;
  --hero-ink: #141417;
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: calc(100svh - var(--vp-nav-height));
  min-height: 600px;
  max-height: 960px;
  overflow: hidden;
  background-color: var(--vp-c-bg);
  /* Horizontal drags stir the flow; vertical ones still scroll the page. */
  touch-action: pan-y;
}

.dark .FluidHero {
  --hero-ink: #f5f5f7;
}

@media (min-width: 640px) {
  .FluidHero {
    --hero-pad-x: 48px;
  }
}

@media (min-width: 960px) {
  /* Run under the (transparent at the top) nav bar. */
  .FluidHero {
    --hero-pad-x: 64px;
    margin-top: calc(-1 * var(--vp-nav-height));
    padding-top: var(--vp-nav-height);
    height: 100svh;
    min-height: 680px;
    max-height: 1100px;
  }
}

.field {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  opacity: 0;
  transition: opacity 1.2s ease;
  /* Melt into the page below. */
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 76%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 76%, transparent 100%);
}

.live .field {
  opacity: 1;
}

.container {
  width: 100%;
  max-width: calc(var(--vp-layout-max-width) - 64px);
  margin: 0 auto;
  padding: 0 var(--hero-pad-x) 64px;
}

.heading {
  margin: 0;
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 24px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: var(--vp-c-text-2);
}

/* A halo of page colour lifts the copy off the streaks behind it. */
.eyebrow,
.text,
.tagline {
  text-shadow:
    0 0 14px var(--vp-c-bg),
    0 0 5px var(--vp-c-bg),
    0 0 2px var(--vp-c-bg);
}

.rule {
  width: 28px;
  height: 1px;
  background: currentColor;
}

.wordmark {
  display: block;
  width: min(100%, 560px);
  aspect-ratio: 894 / 151;
  background-color: var(--hero-ink);
  -webkit-mask: var(--wordmark) center / 100% 100% no-repeat;
  mask: var(--wordmark) center / 100% 100% no-repeat;
}

@media (min-width: 960px) {
  .wordmark {
    width: clamp(520px, 48vw, 800px);
  }
}

.text {
  margin: 44px 0 0;
  max-width: 720px;
  font-size: 28px;
  line-height: 1.25;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--vp-c-text-1);
}

.tagline {
  margin: 12px 0 0;
  max-width: 560px;
  font-size: 17px;
  line-height: 1.5;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--vp-c-text-2);
}

@media (min-width: 640px) {
  .text {
    font-size: 38px;
  }

  .tagline {
    font-size: 20px;
  }
}

/* Frontmatter may wrap a word in <span class="fulops"> to set it off. */
.tagline :deep(.fulops) {
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 36px;
}

@media (max-width: 639px) {
  .actions {
    margin-top: 28px;
  }

  .actions :deep(.VPButton) {
    padding: 0 18px;
    line-height: 40px;
    font-size: 14px;
  }
}

/* ---- instrument readout along the bottom (the dot: a camera's REC light) ---- */

.hud {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 1s ease 0.5s;
}

.live .hud {
  opacity: 1;
}

.hud-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 6px 24px;
  max-width: calc(var(--vp-layout-max-width) - 64px);
  margin: 0 auto;
  padding: 0 var(--hero-pad-x) 22px;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  line-height: 1.6;
  letter-spacing: 0.06em;
  color: var(--vp-c-text-3);
}

.readout,
.hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 0;
  margin: 0;
}

.readout span {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.readout span + span::before {
  content: '';
  width: 1px;
  height: 10px;
  margin: 0 12px;
  background: currentColor;
  opacity: 0.4;
}

.readout .on {
  gap: 8px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.readout .hot {
  color: var(--vp-c-text-2);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #e5484d;
  box-shadow: 0 0 0 3px rgba(229, 72, 77, 0.2);
  animation: blink 2.4s ease-in-out infinite;
}

.dot.held {
  background: var(--vp-c-text-3);
  box-shadow: none;
  animation: none;
}

.hint svg {
  width: 16px;
  height: 16px;
  margin-right: 8px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
}

@media (max-width: 639px) {
  .hint,
  .readout .wide {
    display: none;
  }
}

@keyframes blink {
  50% {
    opacity: 0.35;
  }
}

/* ---- entrance: the copy rises in; the wordmark is wiped in with the wind
   (clip-path, not a transform, so the obstacle the fluid measures never moves) ---- */

@media (prefers-reduced-motion: no-preference) {
  .eyebrow,
  .text,
  .tagline,
  .actions {
    animation: rise 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  }

  .wordmark {
    animation: wipe 1.1s cubic-bezier(0.65, 0, 0.25, 1) 0.05s both;
  }

  .text {
    animation-delay: 0.25s;
  }

  .tagline {
    animation-delay: 0.33s;
  }

  .actions {
    animation-delay: 0.41s;
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}

@keyframes wipe {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
</style>
