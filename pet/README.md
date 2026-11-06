# 芯芯（pet）

NewBrain 桌宠正式工程。`demos/` 只作试验，产品代码和设计以本目录为准。

```powershell
cd C:\workrpase\BRAIN\pet
docker compose up -d
pnpm install
pnpm server
```

- 设计文档：[doc/README.md](doc/README.md)
- 本地 API：`http://127.0.0.1:3780`（实现说明见 [docs/api.md](docs/api.md)）
- MySQL：`127.0.0.1:3307` / 库 `xinxin_pet`（见 [docs/database.md](docs/database.md)）
- 出图脚本在 `scripts/`，精灵在 `assets/`
- `pnpm start` 只是独立 Electron 出图台；正式养宠走 NewBrain 桌面
