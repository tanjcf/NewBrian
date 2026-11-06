# 芯芯 HTTP API

服务默认 `http://127.0.0.1:3780`（`PET_PORT`）。JSON 请求/响应。NewBrain 桌面只消费这些接口，不直连 MySQL。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | MySQL ping。`{ ok, database: "mysql" }` |
| GET | `/pet` | 当前宠物；没有则 `{ pet: null }` |
| POST | `/pet/hatch` | `{ gender, name }` 孵化并插入 `pets` |
| POST | `/pet/act` | `{ kind }`：`feed` `wash` `play` `sleep` `poke` `tickle` `wag` |
| POST | `/pet/talk` | `{ text }` 说话，心情/亲密度写入 |
| POST | `/pet/position` | `{ x, y, homeX }` 记住桌面位置 |
| GET | `/shop` | SKU 列表 |
| POST | `/shop/buy` | `{ id }` 扣金币，写入背包或家具 |
| POST | `/bag/use` | `{ id }` 消耗背包并改属性 |

错误：`{ error, message }`。缺宠物 `404 PET_NOT_FOUND`，硬币不够 `400 PET_NO_COINS`。

`act` / `bag/use` 成功时带 `pose`，桌面用来播动画。宠物对象带 `form`（形态）和 `level`（1–30）。喂食会加成长经验，当天最多 40 点；形态变化时带 `grew.line`。
