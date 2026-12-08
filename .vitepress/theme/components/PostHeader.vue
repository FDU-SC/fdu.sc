<script setup lang="ts">
// Above every post (the `doc-before` slot): the way back to the index, then
// the title, description, date, author, reading time and tags, all from the
// page frontmatter. Posts therefore start their Markdown at the first `##`,
// with no `# Title` of their own.
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as posts } from '../posts.data'
import { longDate, samePage, tagHref } from '../blog'

const { frontmatter: fm, page } = useData()
const isPost = computed(() => page.value.relativePath.startsWith('posts/'))
const here = computed(() => '/' + page.value.relativePath.replace(/\.md$/, ''))
const post = computed(() => posts.find((p) => samePage(p.url, here.value)))
const date = computed(() => (fm.value.date ? new Date(fm.value.date).toISOString() : null))
const tags = computed<string[]>(() => fm.value.tags ?? [])
</script>

<template>
  <header v-if="isPost" class="PostHeader">
    <a class="back" :href="withBase('/blog')">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
      全部文章
    </a>

    <p v-if="fm.draft" class="draft">草稿：不会出现在文章列表和 RSS 中</p>

    <h1 class="title">{{ fm.title }}</h1>
    <p v-if="fm.description" class="lead">{{ fm.description }}</p>

    <p class="meta">
      <time v-if="date" :datetime="date.slice(0, 10)">{{ longDate(date) }}</time>
      <span v-if="fm.author">{{ fm.author }}</span>
      <span v-if="post">约 {{ post.minutes }} 分钟读完</span>
    </p>

    <p v-if="tags.length" class="tags">
      <a v-for="t in tags" :key="t" :href="tagHref(t)">{{ t }}</a>
    </p>
  </header>
</template>

<style scoped>
.PostHeader {
  margin-bottom: 48px;
  padding-bottom: 32px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: -4px;
  font-size: 14px;
  color: var(--vp-c-text-2);
  transition: color 0.2s;
}

.back:hover {
  color: var(--vp-c-brand-1);
}

.back svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s;
}

.back:hover svg {
  transform: translateX(-2px);
}

.draft {
  display: inline-block;
  margin: 24px 0 0;
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 13px;
  color: var(--vp-c-warning-1);
  background: var(--vp-c-warning-soft);
}

.title {
  margin: 28px 0 0;
  font-size: 32px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.005em;
  color: var(--vp-c-text-1);
  text-wrap: balance;
}

@media (min-width: 768px) {
  .title {
    font-size: 40px;
    line-height: 1.25;
  }
}

.lead {
  margin: 18px 0 0;
  font-size: 17px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 0;
  margin: 24px 0 0;
  font-size: 14px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

/* a short hairline between items */
.meta > * + *::before {
  content: '';
  display: inline-block;
  width: 1px;
  height: 11px;
  margin: 0 14px;
  vertical-align: -1px;
  background: var(--vp-c-divider);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 20px;
}

.tags a {
  color: var(--vp-c-text-2);
  transition: color 0.2s;
}

.tags a::before {
  content: '#';
  margin-right: 1px;
  color: var(--vp-c-text-3);
}

.tags a:hover {
  color: var(--vp-c-brand-1);
}
</style>
