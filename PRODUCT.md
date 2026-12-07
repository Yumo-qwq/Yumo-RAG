# Yumo-RAG

<!-- impeccable:product-schema 1 -->

## Platform
web

## Stack
用户已确认 Vue 3、Vite、TypeScript、Express、SQLite；应用与资料本地运行，允许模型 API。

## Users
主要用户是学习计算机系统、操作系统的本科生，第一阶段用于四天内完成课程演示，总投入 8–12 小时。

## Product Purpose
读取本地 Markdown/TXT 笔记，以资料回答问题，并让用户核对引用与原文。

## Operating Context
用户手动管理 knowledge/ 目录，运行 npm run index 建立索引，再运行 npm run dev 从浏览器提问。

## Capabilities and Constraints
单用户本地应用；资料列表、多轮问答、流式输出、Markdown、代码复制、引用联动、检索记录。发送后立即显示问题，可停止生成、重试、新建对话。最近四轮已完成对话用于后续上下文。模型 API 会收到历史和资料片段。当前不要求上传和部署；一月再推进评测与开源体验。

## Brand Commitments
项目名 Yumo-RAG。已约定三栏：资料、问答、原文证据。清晰、简单、避免夸张效果。

## Open Decisions
模型供应商由用户在本地 .env 配置，聊天与向量可独立选择；已使用真实模型验证流式回答与连续追问，不在文档中保存密钥。
