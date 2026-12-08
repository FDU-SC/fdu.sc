// Atom feed of the blog, written to <outDir>/feed.xml at the end of each
// build. Each entry carries the post's full rendered HTML, with site-relative
// links made absolute so feed readers can follow them.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createContentLoader, type SiteConfig } from 'vitepress'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface FeedOptions {
  /** Origin the site is served from, without a trailing slash. */
  siteUrl: string
  title: string
  subtitle?: string
  author: string
}

export async function writeFeed(config: SiteConfig, opts: FeedOptions) {
  const site = opts.siteUrl + config.site.base.replace(/\/$/, '')
  const posts = (await createContentLoader('posts/*.md', { render: true }).load())
    .filter((p) => p.frontmatter.title && p.frontmatter.date && !p.frontmatter.draft)
    .map((p) => ({ ...p, date: new Date(p.frontmatter.date).toISOString() }))
    .sort((a, b) => b.date.localeCompare(a.date))

  const absolute = (html: string) => html.replace(/(href|src)="\/(?!\/)/g, `$1="${site}/`)

  const entries = posts.map((p) => {
    const fm = p.frontmatter
    const url = site + p.url
    return `  <entry>
    <title>${esc(fm.title)}</title>
    <link href="${esc(url)}"/>
    <id>${esc(url)}</id>
    <published>${p.date}</published>
    <updated>${fm.updated ? new Date(fm.updated).toISOString() : p.date}</updated>
    <author><name>${esc(fm.author ?? opts.author)}</name></author>
${(fm.tags ?? []).map((t: string) => `    <category term="${esc(t)}"/>\n`).join('')}${
      fm.description ? `    <summary>${esc(fm.description)}</summary>\n` : ''
    }    <content type="html">${esc(absolute(p.html ?? ''))}</content>
  </entry>`
  })

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="zh-CN">
  <title>${esc(opts.title)}</title>
${opts.subtitle ? `  <subtitle>${esc(opts.subtitle)}</subtitle>\n` : ''}  <link href="${site}/feed.xml" rel="self"/>
  <link href="${site}/blog"/>
  <id>${site}/blog</id>
  <updated>${posts[0]?.date ?? new Date(0).toISOString()}</updated>
  <author><name>${esc(opts.author)}</name></author>
  <icon>${site}/favicon.ico</icon>
${entries.join('\n')}
</feed>
`
  writeFileSync(join(config.outDir, 'feed.xml'), xml)
}
