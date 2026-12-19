---
layout: page
title: 成员

# 页面由 .vitepress/theme/components/MembersPage.vue 渲染，内容全部写在这里。
# 三个列表都可以省略，省略的部分不显示；三个都没有时，页面显示“还没有成员信息”。
#
# advisors 指导老师：
#   name         必填。姓名
#   title        可选。职称，显示在姓名旁边
#   en           可选。英文名或拼音
#   affiliation  可选。所在院系
#   research     可选。研究方向
#   photo / github / homepage / initial  同下
#
# members 现役队员。按入学年份从新到老分组；同一年级里，写了 role 的排在前面，其余按书写顺序：
#   name      必填。姓名
#   cohort    建议填。入学年份，如 2024；没写的人排在最后，不显示年级
#   role      可选。队长、副队长等，显示在姓名旁边
#   en        可选。英文名或拼音
#   major     可选。专业
#   focus     可选。方向，如 [MPI, 性能分析]
#   email     Optional public email address.
#   motto     Optional personal motto.
#   photo     可选。照片，放在 public/members/ 下，写成 /members/zhangsan.jpg；正方形最合适，会裁成圆形。
#             用 GitHub 头像就写 https://github.com/<用户名>.png?size=400
#   initial   可选。没有照片时显示的那个字，默认是姓名的第一个字
#   github    可选。GitHub 用户名，图标显示在姓名后面
#   homepage  可选。个人主页的完整网址
#
# alumni 校友，最近毕业的在前：
#   name      必填。姓名
#   cohort    可选。入学年份
#   now       可选。现在在哪里、做什么
#   homepage  可选。写了以后姓名变成链接
#
# 写法示例（去掉每行开头的 "# "）：
# members:
#   - name: 张三
#     en: Zhang San
#     cohort: 2024
#     role: 队长
#     major: 计算机科学与技术
#     focus: [MPI, 性能分析]
#     github: zhangsan
members:
  - name: 张文治
    en: AkiraSalvare
    cohort: 2024
    role: 队长
    focus: [算子, DevOps, 推理全栈]
    email: akira@fdu.sc
    motto: Nya~
    github: AkiraSalvare
    photo: https://github.com/AkiraSalvare.png?size=400
  - name: 朱程炀
    en: Zecyel
    cohort: 2023
    major: 计算机科学与技术（拔尖人才班）
    focus: [HPC, 性能分析, Slurm]
    github: Zecyel
    photo: https://github.com/Zecyel.png?size=400
  - name: 邹柠灿
    en: Zou Ning Can
    cohort: 2026
    major: 计算与智能创新学院--人工智能
    github: zouningcan
    photo: https://github.com/zouningcan.png?size=400
  - name: 俞舜云
    en: CloudingYu
    cohort: 2024
    major: 计算机科学与技术（拔尖人才试验班）
    github: cloudingyu
    photo: https://github.com/cloudingyu.png?size=400
  - name: 卢修齐
    en: 2h1p1ng
    cohort: 2024
    major: 信息安全
    github: zhi-ping
    photo: https://github.com/zhi-ping.png?size=400
  - name: 李睿洋
    cohort: 2024
    github: ryannyui
    photo: https://github.com/ryannyui.png?size=400
  - name: 于文阔
    cohort: 2024
    github: youwike233
    photo: https://avatars.githubusercontent.com/u/64507404?v=4&size=400
  - name: 吕茂锋
    cohort: 2024
    major: 计算机科学与技术
---

<MembersPage />
