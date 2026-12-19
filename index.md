---
# https://vitepress.dev/reference/default-theme-home-page
layout: home

# Live wind-tunnel hero, see .vitepress/theme/components/FluidHero.vue
fluidHero:
  name: "Fudan Supercomputing Team"
  text: "复旦大学 FDUSC 超算队"
  tagline: Unlocking the <span class="fulops">'Fulops'</span>
  actions:
    - theme: brand
      text: 阅读博客
      link: /blog
    - theme: alt
      text: 联系我们
      link: /contact-us

# Uncomment focus, tunnel or latest to enable the corresponding section.
#
# # Sections below the hero, see .vitepress/theme/components/HomeSections.vue
# # (icons: parallel, roofline, cluster, flow; `latest` lists the newest posts;
# # `timeline` is the list of awards and dates further down)
# focus:
#   kicker: What we do
#   title: 让每一个 FLOP 都物尽其用
#   lead: 从一行内核到一整台集群：我们写并行程序、剖析性能瓶颈，也把真实的科学计算负载跑到极限。
#   items:
#     - title: 并行计算
#       en: Parallel Computing
#       icon: parallel
#       details: MPI、OpenMP、CUDA……把一个大问题拆给成千上万个核心，让它们同时开工、彼此配合。
#     - title: 性能工程
#       en: Performance Engineering
#       icon: roofline
#       details: 从 Roofline 模型到缓存行：定位瓶颈、改写热点，让程序贴着硬件的上限运行。
#     - title: 集群与竞赛
#       en: Clusters & Competitions
#       icon: cluster
#       details: 在有限的功耗与时间里搭建、调优一台集群，并在上面跑通真实的科学计算应用。
#
# tunnel:
#   kicker: Live wind tunnel
#   title: 首屏不是视频，<br />是一台正在运行的风洞
#   details: 你看到的是在浏览器里实时求解的二维流场：D2Q9 格子玻尔兹曼方法（LBM）在你的 GPU 上一步步推进。上游的烟耙放出一排细烟线，随气流绕过 FDUSC 字标，在尾流里卷成涡街。用鼠标或手指划过它，就像把烟棒伸进风洞：既能搅动气流，也会留下一缕自己的烟。
#
# latest:
#   kicker: From the blog
#   title: 最近写了什么
#   count: 3
#   more: 查看全部文章
#

# See HomeTimeline.vue for event fields and date formats.
timeline:
  kicker: Milestones
  title: 团队成就
  events:
    - date: 2026-05
      tag: ASC26
      title: ASC 世界大学生超级计算机竞赛
      award: [First Prize, Application Innovation, Most Popular Team]
    - date: 2025-11
      title: 复旦大学 FDUSC 超算队正式成立

outro:
  title: Unlocking the <span class="fulops">'Fulops'</span>
  details: 欢迎在 GitHub 上关注我们的项目。
  actions:
    - theme: brand
      text: GitHub · FDU-SC
      link: https://github.com/FDU-SC
      target: _blank
      rel: noreferrer
  copyright: Copyright © 2026 FDUSC
---
