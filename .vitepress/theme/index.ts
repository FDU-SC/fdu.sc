import { h } from 'vue'
import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import FluidHero from './components/FluidHero.vue'
import HomeSections from './components/HomeSections.vue'
import BlogIndex from './components/BlogIndex.vue'
import MembersPage from './components/MembersPage.vue'
import PostHeader from './components/PostHeader.vue'
import PostFooter from './components/PostFooter.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      // Pages with `fluidHero` frontmatter get the live wind tunnel instead of the default hero.
      'home-hero-before': () => h(FluidHero),
      // `focus`, `tunnel`, `latest` and `outro` frontmatter: the homepage sections below it.
      'home-features-after': () => h(HomeSections),
      // Pages under posts/: title, date and tags above, newer / older post below.
      'doc-before': () => h(PostHeader),
      'doc-after': () => h(PostFooter),
    }),
  enhanceApp({ app }) {
    // Used as <BlogIndex /> in blog.md and <MembersPage /> in members.md.
    app.component('BlogIndex', BlogIndex)
    app.component('MembersPage', MembersPage)
  },
} satisfies Theme
