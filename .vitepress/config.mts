import { defineConfig } from 'vitepress'
import { writeFeed } from './feed.ts'

/** Where the site is served; used for the feed and the sitemap. */
const SITE_URL = 'https://fdu.sc'

const BLOG = {
  title: 'FDUSC 博客',
}

// https://vitepress.dev/reference/site-config
export default defineConfig({
  lang: 'zh-CN',
  title: "Fudan Supercomputing Team",
  description: "FDUSC",
  cleanUrls: true,
  // The repo's readme, not a site page.
  srcExclude: ['README.md'],
  head: [
    // The F of the FDUSC wordmark, inked for the browser's light or dark
    // theme. favicon.ico is the same F in the dark ink only, at 16 / 32 /
    // 48 px, for browsers that can't use an SVG favicon.
    ['link', { rel: 'icon', href: '/favicon.ico', sizes: '32x32' }],
    ['link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'alternate', type: 'application/atom+xml', title: BLOG.title, href: '/feed.xml' }],
  ],
  sitemap: { hostname: SITE_URL },

  // Posts read as articles, not manual pages: no sidebar, and no
  // sidebar-order prev / next (PostFooter links by date instead).
  transformPageData(pageData) {
    if (pageData.relativePath.startsWith('posts/')) {
      pageData.frontmatter.sidebar ??= false
      pageData.frontmatter.prev = false
      pageData.frontmatter.next = false
    }
  },

  buildEnd: (config) => writeFeed(config, { siteUrl: SITE_URL, author: 'FDUSC', ...BLOG }),

  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    // Fudan seal × the homepage hero's FDUSC wordmark, both in the hero's ink
    // for each theme.
    logo: {
      light: '/fudan-seal-x-fdusc-wordmark.svg',
      dark: '/fudan-seal-x-fdusc-wordmark-dark.svg',
      alt: 'Fudan × FDUSC'
    },

    nav: [
      { text: '首页', link: '/' },
      { text: '博客', link: '/blog', activeMatch: '^/(blog|posts/)' },
      { text: '成员', link: '/members' },
      { text: '联系我们', link: '/contact-us' },
      { text: 'FOI', link: 'https://foi.fdu.sc/' },
      { text: 'Slides', link: 'https://slides.fdu.sc/' },
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/FDU-SC' }
    ],

    outline: { level: [2, 3], label: '本文目录' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    skipToContentLabel: '跳到正文',
    notFound: {
      title: '页面不存在',
      quote: '这个地址上没有页面，可能是链接写错了，或者文章已经移走。',
      linkText: '回到首页',
    },
  }
})
