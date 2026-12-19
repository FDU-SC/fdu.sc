<script setup>
// The team's timeline on the homepage: awards and other dates worth
// remembering, grouped by year along a spine. The events come from the
// `timeline.events` frontmatter (see index.md); each one is
//
//   date:    2026 | 2026-11 | 2026-11-05   (how much you write is how much is shown)
//   title:   what happened
//   award:   a single prize or a list of prizes (solid marker)
//   tag:     a short label next to the date, e.g. the competition's name
//   details: a sentence or two (HTML allowed)
//   link:    makes the title a link (a post, a news page...)
//
// Only `date` and `title` are required. Events are sorted by date here, so
// the order in the file does not matter.
import { computed } from 'vue'
import { withBase } from 'vitepress'

const props = defineProps({
  events: { type: Array, default: () => [] },
  // 'desc': newest first; 'asc': oldest first
  order: { type: String, default: 'desc' },
})

// YAML hands over a number for `2026`, a string for `2026-11`, and a date
// (an ISO string by the time it gets here) for `2026-11-05`.
const DATE = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/
const pad = (n) => String(n).padStart(2, '0')

function normalize(e) {
  const raw = e?.date instanceof Date ? e.date.toISOString() : String(e?.date ?? '').trim()
  const m = DATE.exec(raw)
  if (!m || !e.title) return null
  const [year, month, day] = m.slice(1).map((v) => (v ? +v : 0))
  const external = /^[a-z][a-z\d+.-]*:/i.test(e.link ?? '')
  return {
    ...e,
    awards: Array.isArray(e.award) ? e.award : e.award ? [e.award] : [],
    year,
    key: year * 10000 + month * 100 + day,
    when: month ? (day ? `${month} 月 ${day} 日` : `${month} 月`) : '',
    datetime: [year, month && pad(month), month && day && pad(day)].filter(Boolean).join('-'),
    href: e.link && (external ? e.link : withBase(e.link)),
    external,
  }
}

const years = computed(() => {
  const dir = props.order === 'asc' ? 1 : -1
  const list = props.events
    .map(normalize)
    .filter(Boolean)
    .sort((a, b) => dir * (a.key - b.key))
  const groups = []
  for (const e of list) {
    const last = groups[groups.length - 1]
    if (last?.year === e.year) last.events.push(e)
    else groups.push({ year: e.year, events: [e] })
  }
  return groups
})
</script>

<template>
  <div class="HomeTimeline">
    <span class="spine" aria-hidden="true"><span class="spine-fill" /></span>
    <ol class="years">
      <li v-for="g in years" :key="g.year" class="year">
        <h3 class="year-label reveal">{{ g.year }}</h3>
        <ol class="events">
          <li
            v-for="(e, i) in g.events"
            :key="`${e.key}-${e.title}`"
            class="event reveal"
            :class="{ award: e.awards.length > 0, 'no-meta': !e.when && !e.tag }"
            :style="{ '--delay': `${Math.min(i, 3) * 70}ms` }"
          >
            <span class="marker" aria-hidden="true" />
            <p v-if="e.when || e.tag" class="meta">
              <time v-if="e.when" :datetime="e.datetime">{{ e.when }}</time>
              <span v-if="e.tag" class="tag">{{ e.tag }}</span>
            </p>
            <div class="headline">
              <h4 class="event-title">
                <a v-if="e.href" :href="e.href" :target="e.external ? '_blank' : undefined" :rel="e.external ? 'noreferrer' : undefined">{{ e.title }}</a>
                <template v-else>{{ e.title }}</template>
              </h4>
              <p v-for="prize in e.awards" :key="prize" class="prize">{{ prize }}</p>
            </div>
            <p v-if="e.details" class="event-details" v-html="e.details" />
          </li>
        </ol>
      </li>
    </ol>
  </div>
</template>

<style scoped>
/* `--tl-x` is where the spine runs; the events hang off it to the right. On
   wide screens the years stand in a column to its left, as wide as the date
   column of the post list above, so the two blocks share their left edges. */
.HomeTimeline {
  --tl-x: 0px;
  --tl-indent: 24px;
  position: relative;
  margin-top: 48px;
}

@media (min-width: 768px) {
  .HomeTimeline {
    --tl-x: 10rem;
    margin-top: 64px;
  }
}

.years,
.events {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* ---- the spine ---- */

/* A hairline that trails off at the far end, like a streakline thinning
   out downstream. */
.spine {
  position: absolute;
  top: 8px;
  bottom: 0;
  left: var(--tl-x);
  width: 1px;
  background: var(--vp-c-divider);
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 120px), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 120px), transparent);
}

.spine-fill {
  position: absolute;
  inset: 0;
  background: var(--vp-c-text-2);
  transform-origin: top;
}

/* Where the browser can, the darker line is drawn as the page scrolls: its
   tip stays 70% of the way down the window. Elsewhere it is simply there. */
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .HomeTimeline {
      view-timeline: --home-timeline block;
      view-timeline-inset: 0% 30%;
    }

    .spine-fill {
      animation: spine-draw linear both;
      animation-timeline: --home-timeline;
      animation-range: entry-crossing 0% entry-crossing 100%;
    }
  }
}

@keyframes spine-draw {
  from {
    transform: scaleY(0);
  }
}

/* ---- years ---- */

.year + .year {
  margin-top: 48px;
}

.year-label {
  margin: 0 0 24px;
  padding-left: var(--tl-indent);
  font-family: var(--vp-font-family-mono);
  font-size: 26px;
  line-height: 32px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}

/* on narrow screens the year sits on the spine, joined to it by a tick */
@media (max-width: 767.98px) {
  .year-label {
    position: relative;
  }

  .year-label::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 0;
    width: 14px;
    height: 1px;
    background: var(--vp-c-text-3);
  }
}

@media (min-width: 768px) {
  .year {
    display: grid;
    grid-template-columns: var(--tl-x) minmax(0, 1fr);
    align-items: start;
  }

  .year + .year {
    margin-top: 72px;
  }

  /* the year stays in view while its events scroll past */
  .year-label {
    position: sticky;
    top: calc(var(--vp-nav-height) + 40px);
    margin: -7px 0 0;
    padding-left: 0;
    font-size: 34px;
    line-height: 40px;
  }
}

/* ---- events ---- */

.event {
  position: relative;
  padding-left: var(--tl-indent);
}

.event + .event {
  margin-top: 36px;
}

@media (min-width: 768px) {
  .event + .event {
    margin-top: 44px;
  }
}

/* A ring on the spine, level with the event's first line; solid for an award. */
.marker {
  position: absolute;
  top: 6px;
  left: -4px;
  width: 9px;
  height: 9px;
  border: 1px solid var(--vp-c-text-3);
  border-radius: 50%;
  background: var(--vp-c-bg);
}

.event.no-meta .marker {
  top: 11px;
}

.event.award .marker {
  border-color: var(--vp-c-text-1);
  background: var(--vp-c-text-1);
  box-shadow: 0 0 0 4px var(--vp-c-bg);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 12px;
  margin: 0 0 6px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 20px;
  letter-spacing: 0.08em;
  color: var(--vp-c-text-3);
}

.meta time {
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-2);
}

.meta .tag {
  text-transform: uppercase;
}

.meta time + .tag::before {
  content: '';
  display: inline-block;
  width: 12px;
  height: 1px;
  margin-right: 12px;
  vertical-align: middle;
  background: currentColor;
  opacity: 0.6;
}

/* the title, with the result right after it (below it when there is no room) */
.headline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}

.event-title {
  margin: 0;
  font-size: 18px;
  line-height: 1.5;
  font-weight: 600;
  letter-spacing: 0.005em;
  color: var(--vp-c-text-1);
}

@media (min-width: 640px) {
  .event-title {
    font-size: 20px;
  }
}

/* milestones step back a little, so the awards lead */
.event:not(.award) .event-title {
  font-weight: 500;
}

.event-title a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: transparent;
  text-decoration-thickness: 1px;
  text-underline-offset: 6px;
  transition:
    color 0.2s,
    text-decoration-color 0.2s;
}

.event-title a::after {
  content: '→';
  display: inline-block;
  margin-left: 8px;
  font-family: var(--vp-font-family-mono);
  font-weight: 400;
  color: var(--vp-c-text-3);
  transition:
    color 0.2s,
    transform 0.2s;
}

.event-title a:hover,
.event-title a:focus-visible {
  color: var(--vp-c-brand-1);
  text-decoration-color: currentColor;
}

.event-title a:hover::after,
.event-title a:focus-visible::after {
  color: inherit;
  transform: translateX(3px);
}

.prize {
  margin: 0;
  padding: 2px 12px;
  border: 1px solid color-mix(in srgb, var(--vp-c-text-1) 55%, transparent);
  border-radius: 999px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--vp-c-text-1);
  white-space: nowrap;
}

.event-details {
  max-width: 38em;
  margin: 8px 0 0;
  font-size: 15px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.event-details :deep(a) {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
