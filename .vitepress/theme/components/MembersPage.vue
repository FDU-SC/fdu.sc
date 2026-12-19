<script setup lang="ts">
// The members page (members.md): advisors, current members grouped by the
// year they entered, and alumni. Everything comes from the page frontmatter
// (`advisors`, `members`, `alumni`); a section is skipped when its list is
// missing or empty. Without a `photo`, the portrait shows the first
// character of the person's name (or `initial`) centred in the circle.
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'

interface Person {
  name: string
  en?: string
  initial?: string
  photo?: string
  github?: string
  homepage?: string
}

interface Advisor extends Person {
  title?: string
  affiliation?: string
  research?: string
}

interface Member extends Person {
  cohort: number | string
  role?: string
  major?: string
  focus?: string[]
  email?: string
  motto?: string
}

interface Alumnus {
  name: string
  cohort?: number | string
  now?: string
  homepage?: string
}

const { frontmatter } = useData()
const advisors = computed<Advisor[]>(() => frontmatter.value.advisors ?? [])
const members = computed<Member[]>(() => frontmatter.value.members ?? [])

// Newest cohorts first, unlabelled members last. Within each cohort,
// members with a role come first, preserving the order within each group.
const cohorts = computed(() => {
  const byYear = new Map<string, Member[]>()
  for (const m of members.value) {
    const y = String(m.cohort ?? '')
    if (!byYear.has(y)) byYear.set(y, [])
    byYear.get(y)!.push(m)
  }
  return [...byYear]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, list]) => ({ year, list: [...list.filter((m) => m.role), ...list.filter((m) => !m.role)] }))
})

// The most recent graduates first.
const alumni = computed<Alumnus[]>(() =>
  [...(frontmatter.value.alumni ?? [])].sort((a: Alumnus, b: Alumnus) => String(b.cohort ?? '').localeCompare(String(a.cohort ?? ''))),
)

const initialOf = (p: Person) => p.initial ?? [...p.name][0]
const href = (url: string) => (url.startsWith('/') ? withBase(url) : url)
const external = (url: string) => !url.startsWith('/')

const GITHUB =
  'M12 .297c-6.63 0-12 5.373-12 12c0 5.303 3.438 9.8 8.205 11.385c.6.113.82-.258.82-.577c0-.285-.01-1.04-.015-2.04c-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729c1.205.084 1.838 1.236 1.838 1.236c1.07 1.835 2.809 1.305 3.495.998c.108-.776.417-1.305.76-1.605c-2.665-.3-5.466-1.332-5.466-5.93c0-1.31.465-2.38 1.235-3.22c-.135-.303-.54-1.523.105-3.176c0 0 1.005-.322 3.3 1.23c.96-.267 1.98-.399 3-.405c1.02.006 2.04.138 3 .405c2.28-1.552 3.285-1.23 3.285-1.23c.645 1.653.24 2.873.12 3.176c.765.84 1.23 1.91 1.23 3.22c0 4.61-2.805 5.625-5.475 5.92c.42.36.81 1.096.81 2.22c0 1.606-.015 2.896-.015 3.286c0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12'
// a globe, for a personal homepage
const HOME = 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2c2.8 2.7 4.2 6 4.2 10s-1.4 7.3-4.2 10c-2.8-2.7-4.2-6-4.2-10s1.4-7.3 4.2-10'
</script>

<template>
  <div class="MembersPage">
    <header class="head">
      <h1 class="title">{{ frontmatter.title }}</h1>
      <p v-if="frontmatter.description" class="lead">{{ frontmatter.description }}</p>
    </header>

    <section v-if="advisors.length" class="section" aria-labelledby="advisors">
      <h2 id="advisors" class="section-title">指导老师</h2>
      <ul class="advisors">
        <li v-for="a in advisors" :key="a.name" class="advisor">
          <div class="portrait" aria-hidden="true">
            <img v-if="a.photo" :src="href(a.photo)" alt="" loading="lazy" />
            <span v-else class="glyph">{{ initialOf(a) }}</span>
          </div>
          <div class="info">
            <h3 class="name">
              <span>{{ a.name }}</span>
              <span v-if="a.title" class="role">{{ a.title }}</span>
              <span v-if="a.github || a.homepage" class="name-links">
                <a v-if="a.github" :href="`https://github.com/${a.github}`" target="_blank" rel="noreferrer" :aria-label="`${a.name} 的 GitHub`">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" :d="GITHUB" /></svg>
                </a>
                <a v-if="a.homepage" :href="href(a.homepage)" :target="external(a.homepage) ? '_blank' : undefined" rel="noreferrer" :aria-label="`${a.name} 的个人主页`">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path class="stroke" :d="HOME" /></svg>
                </a>
              </span>
            </h3>
            <p v-if="a.en" class="en">{{ a.en }}</p>
            <p v-if="a.affiliation" class="line">{{ a.affiliation }}</p>
            <p v-if="a.research" class="line muted">研究方向：{{ a.research }}</p>
          </div>
        </li>
      </ul>
    </section>

    <section v-if="members.length" class="section" aria-labelledby="members">
      <div class="section-head">
        <h2 id="members" class="section-title">现役队员</h2>
        <p class="section-count">{{ members.length }} 人</p>
      </div>
      <div v-for="c in cohorts" :key="c.year" class="cohort">
        <div class="cohort-label">
          <template v-if="c.year">
            <h3 class="cohort-year"><span class="num">{{ c.year }}</span><span class="unit">级</span></h3>
            <p class="cohort-count">{{ c.list.length }} 人</p>
          </template>
        </div>
        <ul class="grid">
          <li v-for="m in c.list" :key="m.name" class="member">
            <div class="portrait" aria-hidden="true">
              <img v-if="m.photo" :src="href(m.photo)" alt="" loading="lazy" />
              <span v-else class="glyph">{{ initialOf(m) }}</span>
            </div>
            <div class="info">
              <h4 class="name">
                <span>{{ m.name }}</span>
                <span v-if="m.role" class="role">{{ m.role }}</span>
                <span v-if="m.github || m.homepage" class="name-links">
                  <a v-if="m.github" :href="`https://github.com/${m.github}`" target="_blank" rel="noreferrer" :aria-label="`${m.name} 的 GitHub`">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" :d="GITHUB" /></svg>
                  </a>
                  <a v-if="m.homepage" :href="href(m.homepage)" :target="external(m.homepage) ? '_blank' : undefined" rel="noreferrer" :aria-label="`${m.name} 的个人主页`">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path class="stroke" :d="HOME" /></svg>
                  </a>
                </span>
              </h4>
              <p v-if="m.en" class="en">{{ m.en }}</p>
              <p v-if="m.major" class="line">{{ m.major }}</p>
              <p v-if="m.focus?.length" class="line muted">{{ m.focus.join('、') }}</p>
              <p v-if="m.email" class="line">
                <a class="email" :href="`mailto:${m.email}`">{{ m.email }}</a>
              </p>
              <p v-if="m.motto" class="line muted">{{ m.motto }}</p>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <section v-if="alumni.length" class="section" aria-labelledby="alumni">
      <div class="section-head">
        <h2 id="alumni" class="section-title">校友</h2>
        <p class="section-count">{{ alumni.length }} 人</p>
      </div>
      <ul class="alumni">
        <li v-for="a in alumni" :key="a.name" class="alumnus">
          <span class="alumnus-year">{{ a.cohort ? `${a.cohort} 级` : '' }}</span>
          <span class="alumnus-name">
            <a v-if="a.homepage" :href="href(a.homepage)" :target="external(a.homepage) ? '_blank' : undefined" rel="noreferrer">{{ a.name }}</a>
            <template v-else>{{ a.name }}</template>
          </span>
          <span v-if="a.now" class="alumnus-now">{{ a.now }}</span>
        </li>
      </ul>
    </section>

    <p v-if="!advisors.length && !members.length && !alumni.length" class="empty">还没有成员信息</p>
  </div>
</template>

<style scoped>
/* Same measure and header as the blog index, so the two read as siblings. */
.MembersPage {
  max-width: 1040px;
  margin: 0 auto;
  padding: 48px 24px 128px;
}

@media (min-width: 640px) {
  .MembersPage {
    padding: 80px 48px 160px;
  }
}

/* ---- header ---- */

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

/* ---- sections ---- */

.section {
  margin-top: 72px;
}

@media (min-width: 960px) {
  .section {
    margin-top: 96px;
  }
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.section-title {
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 24px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--vp-c-text-1);
}

.section-count {
  margin: 0;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

/* ---- portraits ---- */

/* A round avatar with a hairline ring. It is a container, so the glyph can
   be sized to it. */
.portrait {
  position: relative;
  overflow: hidden;
  aspect-ratio: 1;
  container-type: inline-size;
  border-radius: 50%;
  background: var(--vp-c-bg-soft);
}

/* drawn over the photo too, so a light picture keeps its edge */
.portrait::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px var(--vp-c-divider);
  pointer-events: none;
}

.portrait img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Fit the full em square inside the circular portrait. */
.glyph {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 55cqw;
  line-height: 1;
  font-weight: 600;
  color: var(--vp-c-text-1);
  user-select: none;
}

/* ---- people: shared text ---- */

.name {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
  margin: 0;
  font-size: 17px;
  line-height: 1.4;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.role {
  font-size: 13px;
  font-weight: 500;
  color: var(--vp-c-text-2);
}

.en {
  margin: 2px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-3);
}

.line {
  margin: 10px 0 0;
  text-wrap: pretty;
  font-size: 14px;
  line-height: 1.7;
  color: var(--vp-c-text-1);
}

.line + .line {
  margin-top: 2px;
}

.line.muted {
  color: var(--vp-c-text-2);
}

/* GitHub and homepage, after the name and role. The hit area is larger than
   the icon, and pulled in so it doesn't push the line apart. */
.name-links {
  display: inline-flex;
  align-self: center;
  margin: -4px -6px;
}

.name-links a {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--vp-c-text-3);
  transition: color 0.2s;
}

.name-links a:hover {
  color: var(--vp-c-brand-1);
}

.name-links a:focus-visible,
.alumnus-name a:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 0;
}

.name-links svg {
  width: 16px;
  height: 16px;
}

.name-links .fill {
  fill: currentColor;
}

.name-links .stroke {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
}

/* ---- advisors ---- */

.advisors {
  display: grid;
  grid-template-columns: 1fr;
  gap: 32px 48px;
  margin: 24px 0 0;
  padding: 32px 0 0;
  list-style: none;
  border-top: 1px solid var(--vp-c-divider);
}

@media (min-width: 768px) {
  .advisors {
    grid-template-columns: repeat(2, 1fr);
  }
}

.advisor {
  display: grid;
  grid-template-columns: 112px 1fr;
  gap: 24px;
  align-items: start;
}

@media (min-width: 640px) {
  .advisor {
    grid-template-columns: 136px 1fr;
  }
}

.advisor .name {
  padding-top: 4px;
}

/* ---- current members, by year ---- */

.cohort {
  margin-top: 24px;
  padding-top: 28px;
  border-top: 1px solid var(--vp-c-divider);
}

.cohort-label {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 24px;
}

.cohort-year {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--vp-c-text-1);
}

.cohort-year .num {
  font-size: 28px;
  line-height: 1.2;
  font-weight: 300;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.cohort-year .unit {
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-2);
}

.cohort-count {
  margin: 0;
  font-size: 13px;
  color: var(--vp-c-text-3);
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 28px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.member {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
}

.member .portrait {
  align-self: start;
}

.member .info {
  overflow-wrap: anywhere;
}

@media (min-width: 768px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 36px 32px;
  }

  .member {
    grid-template-columns: 80px minmax(0, 1fr);
    gap: 20px;
  }
}

.email {
  color: var(--vp-c-brand-1);
}

.email:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* On wide screens the year becomes a large figure in its own column, held
   in place while that year's members scroll past, as on the blog index. */
@media (min-width: 960px) {
  .cohort {
    display: grid;
    grid-template-columns: 11rem 1fr;
    gap: 32px;
    margin-top: 32px;
    padding-top: 32px;
  }

  .cohort-label {
    position: sticky;
    top: calc(var(--vp-nav-height) + 32px);
    align-self: start;
    flex-direction: column;
    gap: 10px;
    margin: 0;
  }

  .cohort-year .num {
    font-size: 64px;
    line-height: 1;
    font-weight: 200;
    letter-spacing: -0.045em;
  }
}

/* ---- alumni ---- */

.alumni {
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--vp-c-divider);
}

.alumnus {
  display: grid;
  grid-template-columns: 5.5rem 1fr;
  gap: 2px 16px;
  padding: 16px 0;
  border-bottom: 1px solid var(--vp-c-divider);
  font-size: 15px;
  line-height: 1.6;
}

@media (min-width: 640px) {
  .alumnus {
    grid-template-columns: 10rem 12rem 1fr;
    gap: 32px;
  }
}

/* names line up with the portraits above */
@media (min-width: 960px) {
  .alumnus {
    grid-template-columns: 11rem 12rem 1fr;
  }
}

.alumnus-year {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-3);
}

.alumnus-name {
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.alumnus-name a {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: var(--vp-c-divider);
  text-underline-offset: 5px;
  transition:
    color 0.2s,
    text-decoration-color 0.2s;
}

.alumnus-name a:hover {
  color: var(--vp-c-brand-1);
  text-decoration-color: currentColor;
}

/* On phones, where they went drops under the name. */
.alumnus-now {
  grid-column: 2;
  color: var(--vp-c-text-2);
}

@media (min-width: 640px) {
  .alumnus-now {
    grid-column: auto;
  }
}

/* ---- empty ---- */

.empty {
  margin: 48px 0 0;
  padding: 56px 0;
  border-top: 1px solid var(--vp-c-divider);
  font-size: 15px;
  line-height: 1.8;
  color: var(--vp-c-text-2);
}
</style>
