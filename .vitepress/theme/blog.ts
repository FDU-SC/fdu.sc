// Shared bits of the blog: date formats and links. Dates are read in UTC,
// the zone the frontmatter dates are parsed in, so the server-rendered page
// and the reader's browser always agree on the day.
import { withBase } from 'vitepress'

const parts = (iso: string) => {
  const d = new Date(iso)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }
}

export const yearOf = (iso: string) => parts(iso).y

/** 11 月 30 日 */
export const shortDate = (iso: string) => {
  const p = parts(iso)
  return `${p.m} 月 ${p.d} 日`
}

/** 2026 年 11 月 30 日 */
export const longDate = (iso: string) => `${parts(iso).y} 年 ${shortDate(iso)}`

/** The blog index filtered to one tag. */
export const tagHref = (tag: string) => withBase(`/blog?tag=${encodeURIComponent(tag)}`)

/** Same page, ignoring base, a trailing `.html` and a trailing `/index`. */
export const samePage = (a: string, b: string) => {
  const norm = (s: string) => s.replace(/(\.html)?$/, '').replace(/\/index$/, '/')
  return norm(a) === norm(b)
}
