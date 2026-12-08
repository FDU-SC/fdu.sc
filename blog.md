---
layout: page
title: 博客

# 博客列表页，由 .vitepress/theme/components/BlogIndex.vue 渲染；文章本身放在 posts/ 目录下。
#
# 写一篇文章：在 posts/ 下新建一个 Markdown 文件，文件名就是网址，
# 例如 posts/roofline.md 会发布在 /posts/roofline。文件开头写上这样一段 frontmatter：
#
#   ---
#   title: Roofline 模型入门
#   date: 2026-12-05
#   author: 张三
#   description: 一两句话的摘要，显示在文章列表里，也是 RSS 的摘要。
#   tags: [性能工程, CUDA]
#   ---
#
#   ## 第一个小标题
#
#   正文……
#
# 字段：
#   title        必填。文章标题，由页面顶部统一显示，正文里不要再写 # 标题
#   date         必填。发布日期，列表按它从新到旧排序
#   description  建议。摘要，显示在列表、RSS 和搜索引擎结果里
#   author       可选。作者；多人写在一起，如 张三、李四
#   tags         可选。标签，可在博客页按标签筛选
#   updated      可选。大幅修改后的日期，会写进 RSS
#   draft        可选。设为 true 时文章仍可通过链接访问，但不出现在列表和 RSS 中
#
# 正文从 ## 二级标题开始，二、三级标题会自动出现在右侧的目录里。
# 本地预览：npm install 之后运行 npm run docs:dev。推送到 main 分支后，网站会自动重新构建。
---

<BlogIndex />
