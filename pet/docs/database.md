# 芯芯数据库（MySQL）

权威存储是 MySQL，库名 `xinxin_pet`，字符集 `utf8mb4`。不用 SQLite，不用 `save.json` 当正式存档。

初始化脚本：[init.sql](./init.sql)。本地默认用项目根目录 `docker-compose.yml` 起 `mysql:8.4`，映射 `127.0.0.1:3307`。

## 连接

环境变量：

| 变量 | 默认 |
|---|---|
| `MYSQL_HOST` | `127.0.0.1` |
| `MYSQL_PORT` | `3307` |
| `MYSQL_USER` | `xinxin` |
| `MYSQL_PASSWORD` | `xinxin_dev` |
| `MYSQL_DATABASE` | `xinxin_pet` |

密码只放本机环境和 compose，不提交生产密钥。

## 表

- `pets`：一只桌宠一行。属性 0–100，金币 `coins`，`born_at` / `last_care_at` / `last_login_at`。成长：`growth_xp` / `growth_level` / `feed_count` / `growth_xp_day` / `growth_xp_day_at`。形态由等级推导：奶猫 1–5、团子 6–12、小芯 13–20、成猫 21–30。
- `pet_bag`：`(pet_id, item_id)` 背包数量。
- `pet_furniture`：爬架 / 凳子 / 沙滩是否拥有。
- `shop_sku`：商店种子（食物、药品、家具、毛线球）。

索引：`pets(last_care_at)`、`pets(gender, name)`、`pet_bag(item_id)`、`shop_sku(kind)`。

加载时按 `last_care_at` 做衰减并 `UPDATE`，喂食/购买必须能在表里看到前后差值。
