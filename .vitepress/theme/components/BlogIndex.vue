<script setup lang="ts">
// The blog index (blog.md): every post, grouped by year, filterable by tag.
// The tag lives in the URL (/blog?tag=CUDA) so a filtered list can be linked
// to. The server renders the full list; the filter applies once mounted, so
// hydration always matches.
import { computed, onMounted, ref, watch } from 'vue'
import { useData, useRoute, withBase } from 'vitepress'
import { data as posts } from '../posts.data'
import { yearOf } from '../blog'
import PostItem from './PostItem.vue'

const { frontmatter } = useData()
const route = useRoute()

const tags = computed(() => {
  const count = new Map<string, number>()
  for (const p of posts) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
})

const active = ref<string | null>(null)
const fromQuery = (q: string) => new URLSearchParams(q).get('tag')
onMounted(() => (active.value = fromQuery(route.query)))
watch(() => route.query, (q) => (active.value = fromQuery(q)))

function select(tag: string | null) {
  active.value = tag
  const url = new URL(location.href)
  if (tag) url.searchParams.set('tag', tag)
  else url.searchParams.delete('tag')
  history.replaceState(history.state, '', url)
}

const shown = computed(() => (active.value ? posts.filter((p) => p.tags.includes(active.value!)) : posts))

const years = computed(() => {
  const groups: { year: number; posts: typeof posts }[] = []
  for (const p of shown.value) {
    const y = yearOf(p.date)
    if (groups.at(-1)?.year !== y) groups.push({ year: y, posts: [] })
    groups.at(-1)!.posts.push(p)
  }
  return groups
})
</script>

<template>
  <div class="BlogIndex">
    <header class="head">
      <div class="head-text">
        <h1 class="title">{{ frontmatter.title }}</h1>
        <p v-if="frontmatter.description" class="lead">{{ frontmatter.description }}</p>
      </div>
      <a class="feed" :href="withBase('/feed.xml')" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 13.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1ZM2.5 7.5a6 6 0 0 1 6 6M2.5 2.5a11 11 0 0 1 11 11" />
        </svg>
        订阅 RSS
      </a>
    </header>

    <div v-if="tags.length" class="filter" role="group" aria-label="按标签筛选">
      <button type="button" :aria-pressed="!active" @click="select(null)">
        全部<span class="n">{{ posts.length }}</span>
      </button>
      <button v-for="[t, n] in tags" :key="t" type="button" :aria-pressed="active === t" @click="select(t)">
        {{ t }}<span class="n">{{ n }}</span>
      </button>
    </div>

    <section v-for="g in years" :key="g.year" class="year" :aria-labelledby="`y${g.year}`">
      <div class="year-label">
        <h2 :id="`y${g.year}`" class="year-num">{{ g.year }}</h2>
        <p class="year-count">{{ g.posts.length }} 篇</p>
      </div>
      <div class="year-posts">
        <PostItem v-for="p in g.posts" :key="p.url" :post="p" />
      </div>
    </section>

    <div v-if="!shown.length" class="empty">
      <template v-if="active">
        <p>没有标签为「{{ active }}」的文章。</p>
        <button type="button" class="empty-action" @click="select(null)">查看全部文章</button>
      </template>
      <p v-else>还没有文章</p>
    </div>
  </div>
</template>

<style scoped>
.BlogIndex {
  max-width: 1040px;
  margin: 0 auto;
  padding: 48px 24px 128px;
}

@media (min-width: 640px) {
  .BlogIndex {
    padding: 80px 48px 160px;
  }
}

/* ---- header ---- */

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px 48px;
}

.title {
  margin: 0;
  font-size: 40px;
  line-height: 1.15;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--vp-c-text-1);
}

@media (min-width: 640px) {
  .title {
    font-size: 56px;
  }
}

.lead {
  max-width: 34em;
  margin: 18px 0 0;
  text-wrap: pretty;
  font-size: 17px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.feed {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 4px;
  font-size: 14px;
  color: var(--vp-c-text-2);
  transition: color 0.2s;
}

.feed:hover {
  color: var(--vp-c-brand-1);
}

.feed svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
}

/* ---- tag filter ---- */

.filter {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 26px;
  margin: 48px 0 0;
  padding-bottom: 14px;
}

.filter button {
  padding: 6px 0;
  font-size: 14px;
  line-height: 20px;
  color: var(--vp-c-text-2);
  box-shadow: inset 0 -2px 0 transparent;
  transition:
    color 0.2s,
    box-shadow 0.25s;
}

.filter button:hover {
  color: var(--vp-c-text-1);
}

.filter button[aria-pressed='true'] {
  color: var(--vp-c-text-1);
  font-weight: 600;
  box-shadow: inset 0 -2px 0 var(--vp-c-brand-1);
}

.filter button:focus-visible,
.empty-action:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 3px;
  border-radius: 2px;
}

.filter .n {
  margin-left: 5px;
  font-size: 12px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

/* ---- years ---- */

.year {
  margin-top: 40px;
}

.filter + .year {
  margin-top: 24px;
}

.year-label {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 4px;
}

.year-num {
  margin: 0;
  font-size: 28px;
  line-height: 1.2;
  font-weight: 300;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  color: var(--vp-c-text-1);
}

.year-count {
  margin: 0;
  font-size: 13px;
  color: var(--vp-c-text-3);
}

/* On wide screens the year becomes a large figure in its own column, held in
   place while that year's posts scroll past. */
@media (min-width: 960px) {
  .year {
    display: grid;
    grid-template-columns: 10rem 1fr;
    gap: 40px;
    margin-top: 56px;
  }

  .filter + .year {
    margin-top: 32px;
  }

  .year-label {
    position: sticky;
    top: calc(var(--vp-nav-height) + 32px);
    align-self: start;
    flex-direction: column;
    gap: 10px;
    padding-top: 22px;
  }

  .year-num {
    font-size: 64px;
    line-height: 1;
    font-weight: 200;
    letter-spacing: -0.045em;
  }
}

/* ---- empty ---- */

.empty {
  margin-top: 24px;
  padding: 56px 0;
  border-top: 1px solid var(--vp-c-divider);
  font-size: 15px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.empty p {
  margin: 0;
}

.empty-action {
  margin-top: 12px;
  font-size: 14px;
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
