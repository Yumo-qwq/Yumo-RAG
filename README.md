# Yumo-RAG

基于 **Qwen Text Embedding + DeepSeek Flash** 的本地知识库问答项目。读取本地 Markdown/TXT，用 Vue 页面进行多轮对话，并通过引用查看原文证据。

技术栈：Vue 3 · TypeScript · Vite · Express · SQLite。支持 Markdown、代码高亮与复制、SSE 流式回答、停止生成、重试和检索记录。

回答优先参考知识库，也允许用通用知识补充相关概念、示例和建议。资料引用只用于有原文支持的内容；背景补充与推断不会冒充文档结论。询问本机配置、具体版本等未知事实时，助手会说明缺少的信息并给出确认方法。

## 本地运行

需要 Node.js 20.19+（20.x）、22.12+（22.x）或 24.x。以下为 PowerShell 命令：

```powershell
npm ci
Copy-Item .env.example .env
```

编辑 `.env`：

```dotenv
CHAT_BASE_URL=https://api.deepseek.com
CHAT_API_KEY=你的DeepSeek密钥
CHAT_MODEL=deepseek-flash
CHAT_THINKING=false

EMBEDDING_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
EMBEDDING_API_KEY=你的百炼密钥
EMBEDDING_MODEL=qwen3.7-text-embedding
EMBEDDING_BATCH_SIZE=10
```

- `deepseek-flash` 是 DeepSeek 当前推荐的接口 ID。`deepseek-v4-flash` 为兼容别名，实际模型由供应商更新：[官方说明](https://api-docs.deepseek.com/quick_start/pricing/)。
- `CHAT_THINKING` 只对 DeepSeek 官方接口生效，默认关闭思考模式以用于笔记问答；设为 `true` 可开启。界面仅展示最终回答文本：[思考模式接口](https://api-docs.deepseek.com/guides/thinking_mode/)。
- Embedding 使用百炼北京地域。可以将默认 Base URL 替换为控制台提供的业务空间专属地址；Key 与地域需要一致。`qwen3.7-text-embedding` 单次最多 20 条输入；默认每批 10 条，也兼容 `text-embedding-v4`：[官方接口](https://help.aliyun.com/zh/model-studio/embedding-interfaces-compatible-with-openai/)。
- 聊天与向量服务各使用自己的密钥。代码使用 OpenAI 兼容 SDK，无需 OpenAI 账号。

将自己的 `.md`/`.txt` 放进 `knowledge/`。首次试用也可以复制公开示例：

```powershell
Copy-Item examples/notes.md knowledge/
npm run index
npm run dev
```

访问 **http://127.0.0.1:5173**，默认 API 端口为 3000。修改 `.env` 的 `PORT` 后，Vite 开发代理会读取同一个值。修改配置后重启开发服务。

修改资料后重跑 `npm run index`，然后点击页面“刷新”。更换 Embedding 模型或接口地址后必须重建索引。

## RAG 流程与代码

```text
入库：本地文件 → 分块 → Qwen Embedding → SQLite
问答：问题与历史 → 向量检索 Top-K → 参考资料 → DeepSeek → SSE → Markdown 与引用
```

| 文件                  | 职责                                 |
| --------------------- | ------------------------------------ |
| `server/config.ts`    | 模型、目录、端口与检索参数           |
| `server/chunk.ts`     | 文本分块及来源行号                   |
| `server/ingest.ts`    | 递归扫描、分批向量化、事务替换索引   |
| `server/db.ts`        | SQLite 片段、向量与索引元数据        |
| `server/retrieve.ts`  | 余弦相似度、多路查询合并与 Top-K     |
| `server/rag.ts`       | 检索查询、上下文与 trace 组装        |
| `server/provider.ts`  | 复用模型客户端、向量化与生成         |
| `server/stream.ts`    | SSE 事件、心跳、取消与错误处理       |
| `server/app.ts`       | HTTP 请求校验、API 路由与静态页面    |
| `server/errors.ts`    | 对外错误类型与上游错误脱敏           |
| `web/src/useChat.ts`  | 对话状态、最近四轮上下文、停止与重试 |
| `web/src/stream.ts`   | 浏览器 SSE 解析                      |
| `web/src/markdown.ts` | Markdown、高亮、引用按钮与 HTML 清洗 |
| `shared/types.ts`     | 前后端共用的接口类型                 |

追问同时检索当前问题和附带近期用户问题的查询；每个片段取各路较高的余弦分数，再去重排序。片段保存文件、章节和行号，引用展示的是入库时的原文快照。

## 命令

| 命令                | 用途                                          |
| ------------------- | --------------------------------------------- |
| `npm run dev`       | 同时启动前后端热更新                          |
| `npm run index`     | 全量建立知识索引                              |
| `npm run typecheck` | 后端与 Vue 类型检查                           |
| `npm test`          | 核心回归检查，无需真实密钥                    |
| `npm run build`     | 类型检查并编译前后端                          |
| `npm start`         | Node.js 提供构建后的页面和 API，默认端口 3000 |

CI 在推送与 PR 时运行核心测试和构建。临时浏览器/真实 API 联调脚本不作为项目依赖保留。

## 接口

- `GET /api/health`：存活状态。
- `GET /api/library`：索引资料、数量、时间与配置就绪状态。
- `POST /api/chat`：`{ "question": "问题", "history": [] }`，默认返回 `answer`、`evidence`、`trace`。历史只接受 user/assistant，最多 12 条，每条最多 6000 字符。
- 带 `Accept: text/event-stream` 时返回 `sources`、`delta`、`done` 或 `error` 事件。关闭连接会取消上游请求。

## 当前范围

- 单用户本地应用；文档、数据库与密钥留在本机。`knowledge/`（包括子目录）、`data/` 和 `.env` 被 Git 忽略；公开示例单独放在 `examples/`。
- 建立索引会向 Embedding API 发送文档文本；问答会向聊天 API 发送检索资料和近期会话。
- 按标题、空行与 700 字符上限切块；向量检索为全量扫描和排序，适用于小型资料集。
- 索引先完成全部向量化，再通过事务替换；失败保留旧索引。重跑会重新向量化全部片段。
- 会话存在页面内存，刷新会清空。失败或停止的回答不参与后续上下文。
- 引用是来源映射，相似度不是正确率；检索召回率、引用准确性，以及背景补充和不确定性表达仍需固定题集评测。
