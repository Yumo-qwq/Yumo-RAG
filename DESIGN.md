---
name: Yumo-RAG
description: 安静的本地笔记阅读与问答工作区
colors:
  primary: "#375b43"
  primary-hover: "#264832"
  background: "#f6f5f0"
  paper: "#fffefa"
  text: "#292f29"
  muted: "#62685f"
  line: "#dddeda"
  hover: "#e8ece3"
  field: "#f6f6f1"
  field-border: "#c8cec1"
  disabled-background: "#dce1d6"
  disabled-text: "#697461"
  citation-background: "#e5ecdf"
  citation-text: "#2f5238"
  error: "#9a3026"
  code-background: "#f7f8f4"
  code-toolbar: "#eff1eb"
  code-text: "#2d362f"
  code-keyword: "#7c3987"
  code-string: "#315c3c"
  code-number: "#925b24"
  code-comment: "#697363"
  code-title: "#285b86"
typography:
  display:
    fontFamily: "Noto Sans SC, sans-serif"
    fontSize: "clamp(23px, 2vw, 30px)"
    fontWeight: 600
    lineHeight: 1.65
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Noto Sans SC, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.65
  body:
    fontFamily: "Noto Sans SC, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.9
  label:
    fontFamily: "Noto Sans SC, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.65
  mono:
    fontFamily: "Consolas, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.65
rounded:
  citation: "3px"
  button: "8px"
  composer: "12px"
spacing:
  compact: "10px"
  item: "12px"
  content: "20px"
  section: "24px"
  panel: "30px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.button}"
    padding: "7px"
    height: "36px"
    width: "36px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.primary}"
    typography: "{typography.label}"
    padding: "5px"
  suggestion:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    padding: "13px 16px"
  input-composer:
    backgroundColor: "{colors.field}"
    textColor: "{colors.text}"
    rounded: "{rounded.composer}"
    padding: "13px 14px 13px 17px"
  citation:
    backgroundColor: "{colors.citation-background}"
    textColor: "{colors.citation-text}"
    rounded: "{rounded.citation}"
    padding: "0 5px"
---

# Design System: Yumo-RAG

## Overview

**Creative North Star: "安静的阅读桌面"**

保留已确认的暖白底、深绿强调色与细分隔线。信息密度优先服务笔记阅读，让用户顺着回答、引用与原文完成核对；保持清晰、简单，避免夸张效果。

**Key Characteristics:**
- 暖白阅读面与深绿操作提示。
- 扁平分栏、细线分隔与适度留白。
- 正文优先，引用与来源信息随时可查。

## Colors

前置 tokens 来自 `web/src/style.css`，颜色以源码值为准。

### Primary
- **深叶绿**（primary）：品牌、发送按钮、焦点和操作提示；悬停使用 primary-hover。
- **浅叶绿**（citation-background）：引用编号底色，配 citation-text，帮助辨认可点击的来源。

### Neutral
- **暖白桌面**（background）与**纸白阅读面**（paper）：分别承载外围资料区域与中央问答。
- **墨绿正文**（text）与**灰绿辅助字**（muted）：区分正文、说明和元数据。
- **浅灰分隔线**（line）：定义栏位、资料行与检索记录层次。
- field 与 field-border 定义输入区域；hover 用于轻量按钮反馈；disabled-background 与 disabled-text 表示不可用发送按钮。
- error 用于错误说明，不作为装饰色。代码使用 code-background / code-toolbar / code-text；语法色 code-keyword、code-string、code-number、code-comment、code-title 仅用于代码含义区分。

## Typography

**Display Font / Body Font:** Noto Sans SC，回退 sans-serif。
**Label/Mono Font:** Consolas，回退 monospace，用于代码、行号和测量信息。

Noto Sans SC 通过 Google Fonts 的远程 CSS 加载，使用 `display=swap`；无网络或字体服务不可用时，界面使用系统 sans-serif。当前实现没有本地字体文件。

### Hierarchy
- **Display**：欢迎标题使用 display token，移动端改为（23px）。
- **Headline**：问答区主标题使用 headline token，移动端（15px）；栏标题（15px，600）。
- **Title**：Markdown 三级标题与来源标题（17px，600）。
- **Body**：回答使用 body token；原文（13px，行高 1.9），说明（13px），输入（14px）。
- **Label**：辅助文字使用 label token；来源路径、检索说明与桌面输入提示（11px），移动输入提示（10px）。

## Layout

现有工作区为资料、问答、原文证据三栏。桌面列宽（220px / minmax(0, 1fr) / 310px），总宽上限（1800px）；顶部栏高（66px）。宽度至少（1600px）时侧栏增至（250px / 350px）。应用占满视口，各栏独立滚动，问答宽度上限（760px），输入区域固定在聊天栏底部。

宽度不超过（1100px）时保留资料与问答两列（200px / minmax(0, 1fr)），证据改为右侧模态抽屉（min(420px, 92vw)）。宽度不超过（640px）时资料与问答纵向排列，资料栏高上限（110px），问答仍独立滚动，顶部栏高（58px）；资料横向滚动，隐藏索引页脚与片段统计。常用内边距（20–30px），靠细线与留白组织内容。

## Elevation & Depth

没有阴影。通过外围暖白、中央纸白、输入框浅色填充和单像素分隔线区分层次，保持阅读面平整。

## Shapes

栏位与资料列表保持直角轮廓；输入框使用 composer 圆角，发送按钮使用 button 圆角，引用使用 citation 小圆角。图标为细描边的内联 SVG，状态点为小圆点。不要把每个文本区都包成浮起的卡片。

## Components

### Buttons

发送按钮使用实心强调色与白色向上箭头，生成时替换为方形停止图标；禁用状态使用灰绿底色。刷新为无边框文字按钮，示例问题为细边框矩形按钮。按钮背景过渡为（0.15s ease）；键盘焦点采用强调色描边（2px）与外偏移（4px）。

### Inputs / Fields

输入框为浅色面、细边框，单行 textarea 随内容增长至（160px）后内部滚动，最多（2000）字符。聚焦整个输入区域时显示强调色描边（2px，偏移 2px）。生成时仍可编辑下一条问题，停止按钮中断生成并保留已有内容。Enter 发送、Shift + Enter 换行，中文输入法合成事件不触发发送。

### Navigation

顶部保留书本图标、Yumo RAG 品牌链接与本地知识库状态。品牌字号桌面（22px）、移动（20px）；移动端隐藏标语。

### Messages & Markdown

用户问题为右对齐浅绿气泡（圆角 14px 14px 3px 14px）；助手消息为开放阅读面，带 Yumo 标识。回答通过 SSE 按检索、生成、完成状态增量显示；停止保留部分内容，末轮可重试或重新生成，回答和代码均有复制反馈。新对话需二次确认清空；上下文取最近四轮已完成对话。用户上滚后暂停跟随，并提供“回到最新消息”。

回答与来源通过 markdown-it 解析（关闭原始 HTML），再以 DOMPurify 清洗，支持标题、列表、表格、链接与代码；链接新窗口打开并设置 noopener noreferrer。围栏代码经 highlight.js 已知语言高亮，未知语言转义显示，带语言标签和复制按钮；代码、表格可横向滚动。正文（14px，行高 1.9），代码（12px，行高 1.8），移动代码（11px）。

### Citation & Evidence

只有正文文本中属于本轮 evidence 的编号才转为引用按钮；代码、URL 与 Markdown 链接保持原样，避免把数组下标变成引用。引用点击展示来源、行号与索引快照；检索记录默认折叠，分数标为余弦相似度。窄屏证据抽屉具有 dialog / aria-modal，打开时其余区域 inert、焦点进入并限制在抽屉内，支持 Escape、遮罩及关闭按钮，关闭后焦点返回触发处。

## Do's and Don'ts

### Do:
- **Do** 延续暖白阅读面、深绿强调色与细分隔线。
- **Do** 保留正文、引用、来源与辅助元数据的视觉层级。
- **Do** 让焦点、错误、加载与禁用状态清晰可见。
- **Do** 在减少动态效果偏好下关闭过渡，并使用系统字体回退。

### Don't:
- **Don't** 加入夸张效果或给阅读区域增加装饰性阴影。
- **Don't** 把检索相似度展示为回答正确率。
- **Don't** 用渲染成功或截图检查推断真实模型 API 的回答质量。
