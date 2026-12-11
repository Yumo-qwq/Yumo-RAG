# Yumo-RAG

基于 **Qwen Text Embedding + DeepSeek Flash** 的本地知识库问答项目。读取本地 Markdown/TXT，用 Vue 页面进行多轮对话，并通过引用查看原文证据。

技术栈：Vue 3 · TypeScript · Vite · Express · SQLite。支持 Markdown、代码高亮与复制、SSE 流式回答、停止生成、重试和检索记录。

聊天和 Markdown 阅读器用 KaTeX 渲染公式。行内用 `$...$` 或 `\(...\)`，独立公式用 `$$...$$` 或 `\[...\]`。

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

`knowledge/` 下的每个一级目录是一份独立知识库。入库时递归扫描该目录及其子目录里的 `.md`/`.txt`。直接放在 `knowledge/` 下的文件归入「根目录」知识库。例如：

```text
knowledge/
├── 操作系统/
│   ├── 内存管理.md
│   └── 实验/
│       └── 调度.txt
├── Hexo/
│   └── 主题配置.md
└── notes.md
```

首次试用也可以复制公开示例：

```powershell
Copy-Item examples/notes.md knowledge/
npm run index
npm run dev
```

访问 **http://127.0.0.1:5173**，默认 API 端口为 3000。修改 `.env` 的 `PORT` 后，Vite 开发代理会读取同一个值。修改配置后重启开发服务。

修改资料后重跑 `npm run index`，然后点击页面“刷新”。更换 Embedding 模型或接口地址后必须重建索引。

在网页左侧选择知识库后，问答只从该库检索。各库的对话记录分别保存在页面内存。点击列表中的文件名可阅读全文，包括子目录里的文件。阅读器显示服务器上当前的 Markdown 或 TXT 原文；回答里的引用仍显示索引时保存的片段。部署到公网时，访客可以阅读已收录资料的全文。

## Nginx 部署

部署时先构建 Vue 静态资源，再启动一个生产版 Node.js 进程。Express 同时提供 `web/dist` 和 `/api`，Nginx 把来自同一入口的请求转发给它。这里使用 `127.0.0.1:8080` 作为访问入口，`127.0.0.1:3100` 作为 Node.js 内部地址。

在项目根目录运行以下 PowerShell 命令。已有可用的 SQLite 索引时，可以沿用。

```powershell
npm ci
npm run build
$env:PORT = '3100'
npm start
```

下载并解压 [Nginx for Windows](https://nginx.org/en/download.html)。例如，将发行包解压到 `work/nginx/`。在另一个 PowerShell 窗口中，从项目根目录运行这些命令，按实际版本和解压位置填写目录。

```powershell
$nginxDir = (Resolve-Path 'work/nginx/nginx-1.30.9').Path
$nginxExe = Join-Path $nginxDir 'nginx.exe'
$nginxPrefix = $nginxDir.Replace('\', '/') + '/'
$nginxConfig = (Resolve-Path 'deploy/nginx/nginx.windows.conf').Path.Replace('\', '/')
& $nginxExe -p $nginxPrefix -c $nginxConfig -t
if ($LASTEXITCODE -ne 0) { throw 'Nginx configuration check failed' }
& $nginxExe -p $nginxPrefix -c $nginxConfig -g 'daemon off;'
```

打开 `http://127.0.0.1:8080`。`http://127.0.0.1:8080/api/health` 应返回 `{"ok":true}`。`/api/chat` 单独关闭代理缓冲和压缩，保留逐段输出。停止时，在另一个窗口设置同一组 `$nginxExe`、`$nginxPrefix`、`$nginxConfig`，执行 `& $nginxExe -p $nginxPrefix -c $nginxConfig -s quit`，再用 Ctrl+C 结束 Node.js。

Linux 公网部署使用 [systemd 服务和 Nginx 配置](deploy/README.md)。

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
- `GET /api/library`：返回 `libraries`（按一级目录分组）、全量 `documents`、索引时间与配置状态。
- `GET /api/library/document?source=notes.md`：读取已索引资料的 UTF-8 原文，嵌套文件使用资料列表中的相对路径。
- `POST /api/chat`：`{ "question": "问题", "history": [], "libraryId": "操作系统" }`，默认返回 `answer`、`evidence`、`trace`。`libraryId` 对应一级目录名，空字符串选择「根目录」，省略则检索全部资料。历史只接受 user/assistant，最多 12 条，每条最多 6000 字符。
- 带 `Accept: text/event-stream` 时返回 `sources`、`delta`、`done` 或 `error` 事件。关闭连接会取消上游请求。

## 当前范围

- 单用户本地应用；文档、数据库与密钥留在本机。`knowledge/`（包括子目录）、`data/` 和 `.env` 被 Git 忽略；公开示例单独放在 `examples/`。
- 建立索引会向 Embedding API 发送文档文本；问答会向聊天 API 发送检索资料和近期会话。
- 按标题和 1,200 字符上限切块，同一章节的相邻短段落合并。向量检索在所选库内逐条计算相似度，再按分数排序。
- 索引先完成全部向量化，再通过事务替换；失败保留旧索引。重跑会重新向量化全部片段。
- 会话存在页面内存，刷新会清空。失败或停止的回答不参与后续上下文。
- 引用是来源映射，相似度不是正确率；检索召回率、引用准确性，以及背景补充和不确定性表达仍需固定题集评测。
