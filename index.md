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
      text: GitHub
      link: https://github.com/FDU-SC
      target: _blank
      rel: noreferrer

# 01–04 暂时不上首页：focus（我们做什么）、tunnel（风洞数字）、latest（最近文章）、
# timeline（一路走来）。等有了实质内容，把下面整段取消注释（去掉每行开头的 "# "）即可恢复。
# 组件没有删，见 .vitepress/theme/components/HomeSections.vue，缺哪个键就不渲染哪一块。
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
# # 时间线：获奖与重要时间点。事件会按 date 自动排序、按年份分组，书写顺序无所谓。
# # 每个事件：
# #   date     必填。2026 / 2026-11 / 2026-11-05 均可，写到哪一级就显示到哪一级
# #   title    必填。发生了什么
# #   award    可选。奖项名称（如 一等奖）；写了就算“获奖”，圆点变实心并显示奖项
# #   tag      可选。日期旁的小标签，比如赛事简称
# #   details  可选。一两句说明，可以写 HTML
# #   link     可选。写了以后标题变成链接（站内如 /posts/roofline，或完整的 https://…）
# # `order: asc` 可以改成从早到晚排列（默认从新到旧）。
# # TODO: 以下事件全部是占位内容，请替换成真实经历。
# timeline:
#   kicker: Milestones
#   title: 一路走来
#   lead: 队伍走过的重要节点，和一路上拿到的奖项。
#   events:
#     - date: 2026-11
#       title: 【占位】示例竞赛 A 总决赛
#       award: 一等奖
#       tag: 示例竞赛 A
#       details: 占位说明：用一两句话写这次比赛的赛题、成绩，或者最值得记住的一个细节。
#     - date: 2026-05-20
#       title: 【占位】队伍的新集群上线
#       details: 占位说明：没有 award 字段的事件是普通的里程碑，圆点是空心的。日期写到“日”就会显示到日。
#     - date: 2025-11
#       title: 【占位】示例竞赛 B 国际赛
#       award: 最高 LINPACK 奖
#       tag: 示例竞赛 B
#       details: 占位说明：奖项名称可以是任意文字，比如名次、单项奖。
#     - date: 2025-08
#       title: 【占位】示例竞赛 C 全国总决赛
#       award: 二等奖
#       tag: 示例竞赛 C
#     - date: 2025-03
#       title: 【占位】春季招新与训练营
#       details: 占位说明：tag 和 details 都可以省略。
#     - date: 2024-10
#       title: 【占位】示例竞赛 A 初赛
#       award: 三等奖
#       tag: 示例竞赛 A
#       details: 占位说明：同一年里的事件会归到同一个年份下面。
#     - date: 2024-04
#       title: 【占位】第一次以 FDUSC 的名字参赛
#     - date: 2023
#       title: 【占位】队伍成立
#       details: 占位说明：只写年份时，不显示月份。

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
