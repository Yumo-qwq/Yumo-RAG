# Yumo-RAG

一个从本地课程笔记出发的轻量 RAG 问答项目。读取 Markdown / TXT，通过模型 API 回答，并把引用、原文片段和检索记录放在同一个页面。

当前是可继续开发的本地 MVP：单用户、手动入库、SQLite 存储、余弦相似度检索。真实模型效果需配置供应商后验证。

## 快速开始

需要 Node.js **20.19+（20.x）或 22/24**；当前锁定的 SQLite 原生模块支持这些版本。项目以 Windows PowerShell 为开发环境，也可使用 Linux/macOS。

```powershell
npm ci
Copy-Item .env.example .env
```

填写 `.env` 中的 `CHAT_BASE_URL`、`CHAT_API_KEY`、`CHAT_MODEL`，以及对应的 `EMBEDDING_*`。接口必须兼容 OpenAI Chat Completions / Embeddings；聊天和向量模型可使用不同供应商。Base URL 按供应商文档填写完整前缀。

将个人笔记放进 `knowledge/`，或者直接用自写的 `knowledge/examples/` 示例：

```powershell
npm run index
npm run dev
```

访问 **http://127.0.0.1:5173**。后端监听 `127.0.0.1:3000`，开发代理在 Vite 配置中；如果修改后端端口，也要同步修改该代理。

修改资料后再次执行 `npm run index`，然后在页面点击“刷新”。首次运行没有配置 key 时，页面会展示准备步骤，API 不会伪造答案。

## 运行与检查

| 命令                | 用途                                                      |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | 同时启动 Vite 和 Express，支持代码热更新                  |
| `npm run index`     | 扫描本地目录，全量重建片段与向量索引                      |
| `npm run typecheck` | 后端与 Vue 类型检查                                       |
| `npm test`          | 分段、检索、事务持久化、API 集成测试                      |
| `npm run build`     | 类型检查并编译前后端                                      |
| `npm start`         | 用 Node.js 启动构建产物，同时提供 Web 页面；访问端口 3000 |

## 架构

```text
knowledge/**/*.md,*.txt
    → ingest.ts → chunk.ts → Embedding API → data/knowledge.db

Vue 页面 → POST /api/chat
    → 问题向量化 → retrieve.ts → Top-K 原文
    → Chat API → 答案 + evidence + trace → 点击引用查看原文
```

```text
web/                  Vue 三栏界面：资料 / 问答 / 证据
server/
  config.ts           环境配置，区分聊天与向量模型
  chunk.ts            段落/标题切分、来源行号
  ingest.ts           递归读取资料，分批向量化，原子替换索引
  db.ts               SQLite 片段和索引元数据
  provider.ts         OpenAI 兼容模型接口
  retrieve.ts         遍历余弦相似度与 Top-K
  app.ts              Express API 和静态资源
  index.ts            服务入口与关闭连接
shared/types.ts       前后端响应类型
tests/                无需真实密钥的确定性测试
```

### API

- `GET /api/health`：存活状态。
- `GET /api/library`：已索引资料、片段数量、索引时间与配置就绪状态。
- `POST /api/chat`：`{ "question": "TLB 未命中一定会缺页吗？" }`，返回 `answer`、`evidence[]` 和 `trace`。

`evidence` 包括来源文件、章节、行号、文本、相似度和引用编号。原文是**入库时的快照**。只有模型输出且能映射到返回片段的引用编号才会成为可点击按钮。编号映射不代表系统自动验证了该陈述正确。

## 当前边界

- 应用、原始文件、索引在本机。建立索引会将资料文本发送给 Embedding 服务；问答会将问题与检索片段发送给模型服务。
- `knowledge/` 下的个人文件、`.env` 和 `data/` 默认被 Git 忽略；只跟踪 `knowledge/examples/` 的公开示例。不要将个人资料放进 examples。
- 检索是 `O(Nd)` 的遍历实现，适合小规模低并发试验；需要用实际资料测量延迟。
- 当前按字符切分（上限 700），没有 tokenizer、重叠窗口、混合检索或重排。供应商 token 限额仍需确认。
- 索引通过 SQLite 事务整体替换；向量化失败不会删除旧索引。重跑会重新调用所有片段的 Embedding。
- 更换 Embedding URL 或模型名需要重建索引；同名模型在供应商侧更新无法自动识别。
- 当前单轮问答、完整 JSON 返回；页面对话保存在内存中，刷新会清空。流式输出、追问改写和持久历史留待后续。
- 提示词要求资料不足时说明缺少依据，实际拒答效果尚需评测；相似度分数不是答案正确率。

## 后续路线

第一阶段：用自己的笔记验证十道题，检查检索、引用、库外问题，再完善流式回答。

一月：建立带预期来源的评测集，根据失败案例对比关键词/向量混合检索与重排；记录效果、延迟、模型配置，完善 Nginx 部署与复现说明。
