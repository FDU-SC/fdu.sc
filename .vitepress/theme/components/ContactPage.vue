<script setup lang="ts">
import { useData } from 'vitepress'

const { frontmatter } = useData()
</script>

<template>
  <div class="ContactPage">
    <h1>{{ frontmatter.title }}</h1>
    <p class="lead">{{ frontmatter.description }}</p>

    <ul class="channels" aria-label="联系渠道">
      <li v-for="channel in frontmatter.channels" :key="channel.link">
        <h2>{{ channel.title }}</h2>
        <p>{{ channel.description }}</p>
        <a
          :href="channel.link"
          :target="channel.link.startsWith('https:') ? '_blank' : undefined"
          rel="noreferrer"
        >{{ channel.text }} <span aria-hidden="true">↗</span></a>
      </li>
    </ul>

    <h2>团队关注方向</h2>
    <ul class="focus">
      <li v-for="area in frontmatter.focus" :key="area">{{ area }}</li>
    </ul>
  </div>
</template>

<style scoped>
.ContactPage {
  max-width: 1040px;
  margin: 0 auto;
  padding: 48px 24px 128px;
}

h1 {
  font-size: 40px;
  line-height: 1.15;
  letter-spacing: -0.01em;
  font-weight: 700;
}

h2 {
  font-size: 20px;
  font-weight: 600;
}

p {
  color: var(--vp-c-text-2);
  line-height: 1.8;
  text-wrap: pretty;
}

.lead {
  max-width: 34em;
  margin-top: 18px;
  font-size: 17px;
}

.channels {
  margin: 48px 0 64px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.channels li {
  display: grid;
  gap: 8px;
  padding: 24px 0;
  border-top: 1px solid var(--vp-c-divider);
}

a {
  justify-self: start;
  color: var(--vp-c-brand-1);
  font-weight: 500;
}

a:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.focus {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;
}

.focus li {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--vp-c-bg-soft);
  font-size: 14px;
}

@media (min-width: 640px) {
  .ContactPage {
    padding: 80px 48px 160px;
  }

  h1 {
    font-size: 56px;
  }
}

@media (min-width: 768px) {
  .channels li {
    grid-template-columns: 8rem 1fr auto;
    align-items: baseline;
    gap: 24px;
    padding: 32px 0;
  }
}
</style>
