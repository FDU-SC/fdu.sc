<script setup lang="ts">
// Below every post (the `doc-after` slot): the next newer and next older
// post by date, in place of the default theme's sidebar-order prev / next.
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as posts } from '../posts.data'
import { samePage } from '../blog'

const { page } = useData()
const here = computed(() => '/' + page.value.relativePath.replace(/\.md$/, ''))
const i = computed(() =>
  page.value.relativePath.startsWith('posts/') ? posts.findIndex((p) => samePage(p.url, here.value)) : -1,
)
const newer = computed(() => (i.value > 0 ? posts[i.value - 1] : null))
const older = computed(() => (i.value >= 0 ? (posts[i.value + 1] ?? null) : null))
</script>

<template>
  <nav v-if="newer || older" class="PostFooter" aria-label="更多文章">
    <a v-if="newer" class="link newer" :href="withBase(newer.url)">
      <span class="label">较新的一篇</span>
      <span class="name">{{ newer.title }}</span>
    </a>
    <span v-else />
    <a v-if="older" class="link older" :href="withBase(older.url)">
      <span class="label">较早的一篇</span>
      <span class="name">{{ older.title }}</span>
    </a>
  </nav>
</template>

<style scoped>
.PostFooter {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
  margin-top: 64px;
  padding-top: 32px;
  border-top: 1px solid var(--vp-c-divider);
}

@media (min-width: 640px) {
  .PostFooter {
    grid-template-columns: 1fr 1fr;
    gap: 32px;
  }

  .older {
    text-align: right;
  }
}

.link {
  display: block;
  padding: 4px 0;
}

.link:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 4px;
  border-radius: 2px;
}

.label {
  display: block;
  font-size: 13px;
  line-height: 20px;
  color: var(--vp-c-text-3);
}

.name {
  display: block;
  margin-top: 6px;
  font-size: 16px;
  line-height: 1.6;
  font-weight: 600;
  color: var(--vp-c-text-1);
  transition: color 0.2s;
}

.link:hover .name {
  color: var(--vp-c-brand-1);
}
</style>
