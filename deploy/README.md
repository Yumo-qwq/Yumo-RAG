# Linux 云服务器部署

服务器入口为 `http://8.160.118.126/`。Nginx 监听 TCP 80，Node.js 监听 `127.0.0.1:3100`，提供构建后的页面和 `/api`。部署时将本目录的 IP 改为目标地址。以下命令假设服务器使用 Debian/Ubuntu、systemd，已安装 Nginx 和项目支持的 Node.js 版本。

将项目源码放到 `/opt/yumo-rag`。在该目录执行 `npm ci` 和 `npm run build`。建立运行账号与目录：

```sh
id yumo-rag >/dev/null 2>&1 || sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin yumo-rag
sudo install -d -o yumo-rag -g yumo-rag -m 0750 /var/lib/yumo-rag /var/lib/yumo-rag/knowledge
sudo install -o yumo-rag -g yumo-rag -m 0640 /opt/yumo-rag/examples/notes.md /var/lib/yumo-rag/knowledge/notes.md
```

首次部署，把 `.env.example` 复制成 `/etc/yumo-rag.env`，设置为 `root:yumo-rag` 所有、权限 `0640`。用编辑器设置 DeepSeek 和 Embedding 的模型地址、模型名及密钥。将 `PORT`、`DATA_DIR`、`KNOWLEDGE_DIR` 设为 `3100`、`/var/lib/yumo-rag`、`/var/lib/yumo-rag/knowledge`。此公网实例使用允许公开的资料。

```sh
cd /opt/yumo-rag
sudo -u yumo-rag env DOTENV_CONFIG_PATH=/etc/yumo-rag.env npm run index
sudo install -m 0644 deploy/systemd/yumo-rag.service /etc/systemd/system/yumo-rag.service
sudo systemctl daemon-reload
sudo systemctl enable --now yumo-rag
curl --fail http://127.0.0.1:3100/api/health
```

检查 `sudo nginx -T` 中当前处理 IP 首页的服务器块。如果同一个 IP 已经有精确的 `server_name`，先备份冲突的配置，再停用该 IP 的旧入口。确认没有冲突后安装站点配置。备份保存在 Nginx 加载目录之外。

```sh
sudo install -m 0644 deploy/nginx/yumo-rag.linux.conf /etc/nginx/conf.d/yumo-rag.conf
sudo nginx -t && sudo systemctl reload nginx
curl --fail -H 'Host: 8.160.118.126' http://127.0.0.1/api/health
curl --fail http://8.160.118.126/api/health
```

在另一台设备上打开 `http://8.160.118.126/`，检查资料列表和流式问答。公网需要允许 TCP 80。`/api/chat` 关闭代理缓冲，按来源 IP 限制请求速率。遇到 502 时，先用 `systemctl status yumo-rag` 和 `journalctl -u yumo-rag -n 60` 检查 Node.js 服务。
