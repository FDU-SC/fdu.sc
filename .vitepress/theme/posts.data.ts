// Every post under posts/, newest first, collected at build time and shipped
// to the client as static JSON (https://vitepress.dev/guide/data-loading).
// Posts with `draft: true` are still built at their URL, but left out here,
// so they appear neither in the lists nor in the feed.
import { createContentLoader } from 'vitepress'

export interface Post {
  title: string
  url: string
  /** ISO 8601, UTC midnight of the frontmatter date. */
  date: string
  description?: string
  author?: string
  tags: string[]
  /** Estimated reading time in minutes. */
  minutes: number
}

declare const data: Post[]
export { data }

// Chinese reads by the character and English by the word; fenced code is
// skimmed rather than read, so it counts for a third.
const CJK = /[㐀-鿿豈-﫿]/g
function readingMinutes(src: string): number {
  const body = src.replace(/^---[\s\S]*?\n---\n/, '')
  const code = (body.match(/```[\s\S]*?```/g) ?? []).join('\n')
  const prose = body.replace(/```[\s\S]*?```/g, '')
  const weigh = (s: string) => (s.match(CJK)?.length ?? 0) / 400 + (s.replace(CJK, ' ').match(/[A-Za-z0-9_]+/g)?.length ?? 0) / 220
  return Math.max(1, Math.round(weigh(prose) + weigh(code) / 3))
}

export default createContentLoader('posts/*.md', {
  includeSrc: true,
  transform: (raw) =>
    raw
      .filter((p) => p.frontmatter.title && p.frontmatter.date && !p.frontmatter.draft)
      .map(({ url, frontmatter: fm, src }) => ({
        title: fm.title,
        url,
        date: new Date(fm.date).toISOString(),
        description: fm.description,
        author: fm.author,
        tags: fm.tags ?? [],
        minutes: readingMinutes(src ?? ''),
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)),
})
