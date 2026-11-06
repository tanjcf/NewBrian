# 芯芯后端

pet 项目自己跑后端。NewBrain 只做桌面窗，通过 HTTP 调这里。

## 启动

```bash
cd pet
docker compose up -d
pnpm install
pnpm server
```

`pnpm server` 会执行 `docs/init.sql` 里的建表（跳过 CREATE DATABASE），然后在 `127.0.0.1:3780` 听请求。

确认：

```bash
curl http://127.0.0.1:3780/health
```

应返回 `"database":"mysql"`。孵化后再查 `pets` 表必须有行。

## 进程

- `server/index.js` 入口
- `server/http.js` 路由
- `server/store.js` 业务与 SQL
- `server/db.js` mysql2 连接池

桌面关掉后后端可以继续跑；NewBrain 启动时会连同一地址，读到的是 MySQL 里那只猫。
