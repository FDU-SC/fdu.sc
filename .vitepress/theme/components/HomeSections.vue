<script setup>
// The homepage below the hero: what the team works on, the live numbers of
// the hero's wind tunnel, the latest blog posts, the team's timeline, and a
// closing call to action. Content comes from the page frontmatter (`focus`,
// `tunnel`, `latest`, `timeline`, `outro`); each block is skipped when its
// key is missing. `tunnel.notes` may override the status lines (keys:
// starting, live, still, off).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { VPButton } from 'vitepress/theme'
import { fluidStats as stats, fluidStatus as status, fmtInt, fmtRe } from './fluidStats.js'
import { data as posts } from '../posts.data'
import PostItem from './PostItem.vue'
import HomeTimeline from './HomeTimeline.vue'

const { frontmatter } = useData()
const focus = computed(() => frontmatter.value.focus)
const tunnel = computed(() => frontmatter.value.tunnel)
const outro = computed(() => frontmatter.value.outro)
const latest = computed(() => frontmatter.value.latest)
const latestPosts = computed(() => posts.slice(0, latest.value?.count ?? 3))
const timeline = computed(() => frontmatter.value.timeline)

// Line icons for the focus cards, drawn on a 32 x 32 grid.
const ICONS = {
  // a die of cores, all busy at once
  parallel:
    'M5 5h6v6H5zM13 5h6v6h-6zM21 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6zM21 13h6v6h-6zM5 21h6v6H5zM13 21h6v6h-6zM21 21h6v6h-6z',
  // roofline: the bandwidth slope meets the compute roof; a kernel pushed up to it
  roofline: 'M4 4v24h24M7 24l9-12h12M11 22v-3M15 22v-6M19 22v-8M23 22v-8',
  // a rack of nodes, status lights on
  cluster: 'M7 4h18v24H7zM7 10h18M7 16h18M7 22h18M11 7h.01M11 13h.01M11 19h.01M11 25h.01M17 7h4M17 13h4M17 19h4M17 25h4',
  // a vortex street
  flow: 'M3 10c4-4 8 4 12 0s8-4 14 0M3 22c4 4 8-4 12 0s8 4 14 0M3 16h26',
}

// Blocks rise in as they scroll into view. Only once mounted (`armed`), so
// the server-rendered page and readers without JS see everything at once.
// A block shows once its top passes 88% of the viewport height, including
// blocks a fast scroll jumped clean over.
const root = ref()
const armed = ref(false)
let pending = []
let raf = 0
const check = () => {
  raf = 0
  const line = innerHeight * 0.88
  pending = pending.filter((el) => {
    if (el.getBoundingClientRect().top > line) return true
    el.classList.add('shown')
    return false
  })
  if (!pending.length) stop()
}
const onScroll = () => {
  if (!raf) raf = requestAnimationFrame(check)
}
const stop = () => {
  removeEventListener('scroll', onScroll)
  removeEventListener('resize', onScroll)
}
onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  armed.value = true
  pending = [...root.value.querySelectorAll('.reveal')]
  addEventListener('scroll', onScroll, { passive: true })
  addEventListener('resize', onScroll, { passive: true })
  onScroll()
})
onBeforeUnmount(() => {
  stop()
  cancelAnimationFrame(raf)
})

const NOTES = {
  starting: '风洞启动中……',
  live: '以下数字来自你此刻的浏览器',
  still: '已按系统“减少动态效果”的设置停在一帧',
  off: '你的浏览器暂不支持 WebGL2，首屏显示为静态字标',
}
const note = computed(() => tunnel.value?.notes?.[status.value] ?? NOTES[status.value])

const metrics = computed(() => {
  const s = stats.value
  // Throughput only means something while the flow is stepping.
  const run = s?.running
  return [
    { label: '格点 Lattice', value: s ? `${s.nx}×${s.ny}` : '—', unit: s ? `cells · ${s.precision}` : 'cells' },
    { label: '吞吐 Throughput', value: run ? fmtInt(s.mlups) : '—', unit: 'MLUPS' },
    { label: '步进 Steps', value: run ? fmtInt(s.stepsPerSecond) : '—', unit: 'steps/s' },
    { label: '雷诺数 Reynolds', value: s ? fmtRe(s.re) : '—', unit: 'Re' },
  ]
})
</script>

<template>
  <div ref="root" class="HomeSections" :class="{ armed }">
    <section v-if="focus" class="block focus">
      <header class="head reveal">
        <p class="kicker"><span class="idx" aria-hidden="true"></span>{{ focus.kicker }}</p>
        <h2 class="title" v-html="focus.title" />
        <p v-if="focus.lead" class="lead" v-html="focus.lead" />
      </header>
      <ul class="cards">
        <li
          v-for="(item, i) in focus.items"
          :key="item.title"
          class="reveal"
          :style="{ '--delay': `${i * 90}ms` }"
        >
          <article class="card">
            <svg class="icon" viewBox="0 0 32 32" aria-hidden="true">
              <path :d="ICONS[item.icon] ?? ICONS.parallel" />
            </svg>
            <p class="card-idx">{{ String(i + 1).padStart(2, '0') }}</p>
            <h3 class="card-title">{{ item.title }}</h3>
            <p v-if="item.en" class="card-en">{{ item.en }}</p>
            <p class="card-body" v-html="item.details" />
          </article>
        </li>
      </ul>
    </section>

    <section v-if="tunnel" class="block tunnel">
      <div class="tunnel-copy reveal">
        <p class="kicker"><span class="idx" aria-hidden="true"></span>{{ tunnel.kicker }}</p>
        <h2 class="title" v-html="tunnel.title" />
        <p class="lead" v-html="tunnel.details" />
        <p class="note">
          <span class="dot" :class="{ on: status === 'live' }" />
          {{ note }}
        </p>
      </div>
      <dl class="metrics reveal" style="--delay: 120ms">
        <div v-for="m in metrics" :key="m.label" class="metric">
          <dt>{{ m.label }}</dt>
          <dd>
            <span class="num">{{ m.value }}</span>
            <span class="unit">{{ m.unit }}</span>
          </dd>
        </div>
      </dl>
    </section>

    <section v-if="latest && latestPosts.length" class="block latest">
      <header class="latest-head reveal">
        <div>
          <p class="kicker"><span class="idx" aria-hidden="true"></span>{{ latest.kicker }}</p>
          <h2 class="title" v-html="latest.title" />
        </div>
        <a class="latest-more" :href="withBase('/blog')">{{ latest.more ?? '查看全部文章' }}</a>
      </header>
      <div class="latest-list reveal" style="--delay: 120ms">
        <PostItem v-for="p in latestPosts" :key="p.url" :post="p" with-year />
      </div>
    </section>

    <section v-if="timeline?.events?.length" class="block timeline">
      <header class="head reveal">
        <p class="kicker"><span class="idx" aria-hidden="true"></span>{{ timeline.kicker }}</p>
        <h2 class="title" v-html="timeline.title" />
        <p v-if="timeline.lead" class="lead" v-html="timeline.lead" />
      </header>
      <HomeTimeline :events="timeline.events" :order="timeline.order" />
    </section>

    <section v-if="outro" class="block outro reveal">
      <div class="outro-rule" aria-hidden="true" />
      <h2 class="outro-title" v-html="outro.title" />
      <p v-if="outro.details" class="outro-body" v-html="outro.details" />
      <div v-if="outro.actions?.length" class="outro-actions">
        <VPButton
          v-for="action in outro.actions"
          :key="action.link"
          tag="a"
          size="big"
          :theme="action.theme ?? 'brand'"
          :text="action.text"
          :href="action.link"
          :target="action.target"
          :rel="action.rel"
        />
      </div>
      <p v-if="outro.copyright" class="copyright" v-html="outro.copyright" />
    </section>
  </div>
</template>

<style scoped>
/* Black and white like the hero; the brand blue is kept for what you can
   click and for the one live figure. */
.HomeSections {
  --sec-pad-x: 24px;
  counter-reset: section;
}

@media (min-width: 640px) {
  .HomeSections {
    --sec-pad-x: 48px;
  }
}

@media (min-width: 960px) {
  .HomeSections {
    --sec-pad-x: 64px;
  }
}

.block {
  counter-increment: section;
  max-width: calc(var(--vp-layout-max-width) - 64px);
  margin: 0 auto;
  padding: 96px var(--sec-pad-x) 0;
}

@media (min-width: 960px) {
  .block {
    padding-top: 136px;
  }
}

/* ---- scroll reveal ---- */

/* `:deep`, so blocks inside child components (the timeline's events) rise
   in too. */
.armed :deep(.reveal) {
  opacity: 0;
  transform: translateY(28px);
  transition:
    opacity 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) var(--delay, 0ms),
    transform 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) var(--delay, 0ms);
}

.armed :deep(.reveal.shown) {
  opacity: 1;
  transform: none;
}

/* ---- shared section header ---- */

.kicker {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 0 0 18px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

.kicker .idx::before {
  content: counter(section, decimal-leading-zero);
  color: var(--vp-c-text-1);
}

.kicker .idx::after {
  content: '';
  display: inline-block;
  width: 28px;
  height: 1px;
  margin-left: 14px;
  vertical-align: middle;
  background: currentColor;
  opacity: 0.5;
}

.title {
  margin: 0;
  max-width: 820px;
  font-size: 30px;
  line-height: 1.25;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--vp-c-text-1);
}

@media (min-width: 640px) {
  .title {
    font-size: 40px;
  }
}

.lead {
  margin: 20px 0 0;
  max-width: 640px;
  font-size: 16px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

/* ---- 01 focus cards ---- */

.cards {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
  margin: 48px 0 0;
  padding: 0;
  list-style: none;
}

@media (min-width: 768px) {
  .cards {
    grid-template-columns: repeat(3, 1fr);
    gap: 20px;
  }
}

.cards > li {
  display: flex;
}

.card {
  flex: 1;
  position: relative;
  overflow: hidden;
  padding: 28px 28px 32px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  transition:
    border-color 0.3s,
    transform 0.3s,
    box-shadow 0.3s;
}

/* a streak along the top edge that runs the width of the card on hover */
.card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 28px;
  width: 44px;
  height: 2px;
  background: var(--vp-c-text-1);
  transition: width 0.5s cubic-bezier(0.2, 0.7, 0.2, 1);
}

/* soft light from the corner, shown on hover */
.card::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--vp-c-text-1) 6%, transparent), transparent 60%);
  opacity: 0;
  transition: opacity 0.4s;
  pointer-events: none;
}

.card:hover {
  border-color: color-mix(in srgb, var(--vp-c-text-1) 28%, var(--vp-c-divider));
  transform: translateY(-3px);
}

.card:hover::before {
  width: calc(100% - 56px);
}

.card:hover::after {
  opacity: 1;
}

.icon {
  display: block;
  width: 32px;
  height: 32px;
  fill: none;
  stroke: var(--vp-c-text-1);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.card-idx {
  position: absolute;
  top: 26px;
  right: 28px;
  margin: 0;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.1em;
  color: var(--vp-c-text-3);
}

.card-title {
  margin: 28px 0 0;
  font-size: 20px;
  line-height: 1.4;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.card-en {
  margin: 4px 0 0;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

.card-body {
  margin: 16px 0 0;
  font-size: 14px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

/* ---- 02 live tunnel ---- */

.tunnel {
  display: grid;
  grid-template-columns: 1fr;
  gap: 48px;
  align-items: end;
}

@media (min-width: 960px) {
  .tunnel {
    grid-template-columns: 1.05fr 1fr;
    gap: 72px;
  }
}

.note {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 28px 0 0;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--vp-c-text-3);
}

.note .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--vp-c-text-3);
}

/* the hero's REC light */
.note .dot.on {
  background: #e5484d;
  box-shadow: 0 0 0 3px rgba(229, 72, 77, 0.2);
}

.metrics {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  margin: 0;
  border-top: 1px solid var(--vp-c-divider);
  border-left: 1px solid var(--vp-c-divider);
}

.metric {
  padding: 22px 22px 24px;
  border-right: 1px solid var(--vp-c-divider);
  border-bottom: 1px solid var(--vp-c-divider);
}

.metric dt {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--vp-c-text-3);
}

.metric dd {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin: 14px 0 0;
}

.metric .num {
  font-family: var(--vp-font-family-mono);
  font-size: 26px;
  line-height: 1.1;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}

@media (min-width: 640px) {
  .metric .num {
    font-size: 34px;
  }
}

.metric .unit {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

/* throughput, the figure that is live */
.metric:nth-child(2) .num {
  color: var(--vp-c-brand-1);
}

/* ---- 03 latest posts ---- */

.latest-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px 48px;
  margin-bottom: 40px;
}

.latest-more {
  padding-bottom: 6px;
  font-size: 15px;
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-decoration-color: transparent;
  text-underline-offset: 5px;
  transition: text-decoration-color 0.2s;
}

.latest-more:hover {
  text-decoration-color: currentColor;
}

.latest-list {
  border-bottom: 1px solid var(--vp-c-divider);
}

/* ---- outro ---- */

.outro {
  text-align: center;
}

/* a single streakline coming down to the title */
.outro-rule {
  width: 1px;
  height: 64px;
  margin: 0 auto 36px;
  background: linear-gradient(to bottom, transparent, var(--vp-c-text-3));
}

.outro-title {
  margin: 0 auto;
  max-width: 900px;
  font-size: 36px;
  line-height: 1.15;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}

@media (min-width: 640px) {
  .outro-title {
    font-size: 56px;
  }
}

@media (min-width: 960px) {
  .outro-title {
    font-size: 72px;
  }
}

/* the word fades out downward, like smoke */
.outro-title :deep(.fulops) {
  background: linear-gradient(to bottom, var(--vp-c-text-1) 35%, var(--vp-c-text-3));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.outro-body {
  margin: 24px auto 0;
  max-width: 560px;
  font-size: 16px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.outro-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 36px;
}

.copyright {
  margin: 96px 0 0;
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--vp-c-text-3);
}
</style>
