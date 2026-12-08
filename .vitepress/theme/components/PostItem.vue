<script setup lang="ts">
// One post in a list: date in its own column, then title, description and
// tags. Used by the blog index and by the homepage's latest-posts block.
// The title is the link; its hit area is stretched over the whole row, and
// the tags sit above it so they stay clickable on their own.
import { withBase } from 'vitepress'
import type { Post } from '../posts.data'
import { longDate, shortDate, tagHref } from '../blog'

withDefaults(defineProps<{ post: Post; withYear?: boolean; headingLevel?: 2 | 3 }>(), {
  withYear: false,
  headingLevel: 3,
})
</script>

<template>
  <article class="PostItem" :class="{ 'with-year': withYear }">
    <time class="date" :datetime="post.date.slice(0, 10)">{{ withYear ? longDate(post.date) : shortDate(post.date) }}</time>
    <div class="body">
      <component :is="`h${headingLevel}`" class="title">
        <a :href="withBase(post.url)">{{ post.title }}</a>
      </component>
      <p v-if="post.description" class="desc">{{ post.description }}</p>
      <p class="foot">
        <a v-for="t in post.tags" :key="t" class="tag" :href="tagHref(t)">{{ t }}</a>
        <span class="minutes">约 {{ post.minutes }} 分钟</span>
      </p>
    </div>
  </article>
</template>

<style scoped>
.PostItem {
  position: relative;
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
  padding: 28px 0 30px;
  border-top: 1px solid var(--vp-c-divider);
}

@media (min-width: 640px) {
  .PostItem {
    grid-template-columns: 6.5rem 1fr;
    gap: 24px;
  }

  .PostItem.with-year {
    grid-template-columns: 10rem 1fr;
  }
}

.date {
  padding-top: 5px;
  font-size: 14px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
  white-space: nowrap;
}

.title {
  margin: 0;
  font-size: 20px;
  line-height: 1.5;
  font-weight: 600;
  letter-spacing: 0.005em;
  color: var(--vp-c-text-1);
}

.title a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: transparent;
  text-decoration-thickness: 1px;
  text-underline-offset: 6px;
  transition:
    color 0.2s,
    text-decoration-color 0.2s;
}

/* the whole row opens the post */
.title a::after {
  content: '';
  position: absolute;
  inset: 0;
}

.PostItem:hover .title a,
.title a:focus-visible {
  color: var(--vp-c-brand-1);
  text-decoration-color: currentColor;
}

.title a:focus-visible {
  outline: none;
}

.PostItem:has(.title a:focus-visible) {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 4px;
  border-radius: 2px;
}

.desc {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  max-width: 38em;
  margin: 8px 0 0;
  font-size: 15px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 16px;
  margin: 14px 0 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--vp-c-text-3);
}

.tag {
  position: relative;
  z-index: 1;
  color: var(--vp-c-text-2);
  transition: color 0.2s;
}

.tag::before {
  content: '#';
  margin-right: 1px;
  color: var(--vp-c-text-3);
}

.tag:hover {
  color: var(--vp-c-brand-1);
}
</style>
