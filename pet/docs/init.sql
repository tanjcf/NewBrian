-- 芯芯 pet 项目 MySQL 初始化（可重复执行）
-- 库名 xinxin_pet，字符集 utf8mb4

CREATE DATABASE IF NOT EXISTS xinxin_pet
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE xinxin_pet;

CREATE TABLE IF NOT EXISTS pets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id VARCHAR(64) NULL,
  name VARCHAR(8) NOT NULL,
  gender ENUM('boy', 'girl') NOT NULL,
  hunger TINYINT UNSIGNED NOT NULL DEFAULT 78,
  hygiene TINYINT UNSIGNED NOT NULL DEFAULT 86,
  mood TINYINT UNSIGNED NOT NULL DEFAULT 74,
  energy TINYINT UNSIGNED NOT NULL DEFAULT 82,
  health TINYINT UNSIGNED NOT NULL DEFAULT 88,
  bond TINYINT UNSIGNED NOT NULL DEFAULT 12,
  coins INT UNSIGNED NOT NULL DEFAULT 24,
  born_at DATETIME(3) NOT NULL,
  last_care_at DATETIME(3) NOT NULL,
  last_login_at DATETIME(3) NOT NULL,
  home_x INT NOT NULL DEFAULT 0,
  pos_x INT NOT NULL DEFAULT 0,
  pos_y INT NOT NULL DEFAULT 0,
  growth_xp INT UNSIGNED NOT NULL DEFAULT 0,
  growth_level TINYINT UNSIGNED NOT NULL DEFAULT 1,
  feed_count INT UNSIGNED NOT NULL DEFAULT 0,
  growth_xp_day INT UNSIGNED NOT NULL DEFAULT 0,
  growth_xp_day_at DATE NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_pets_account (account_id),
  KEY idx_pets_last_care (last_care_at),
  KEY idx_pets_gender_name (gender, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_bag (
  pet_id BIGINT UNSIGNED NOT NULL,
  item_id VARCHAR(32) NOT NULL,
  item_count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (pet_id, item_id),
  KEY idx_bag_item (item_id),
  CONSTRAINT fk_bag_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_furniture (
  pet_id BIGINT UNSIGNED NOT NULL,
  furniture_key VARCHAR(32) NOT NULL,
  owned TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (pet_id, furniture_key),
  CONSTRAINT fk_furn_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shop_sku (
  id VARCHAR(32) NOT NULL,
  name VARCHAR(32) NOT NULL,
  price INT UNSIGNED NOT NULL,
  kind ENUM('food', 'med', 'furn', 'toy', 'equipment', 'clothing', 'game') NOT NULL,
  hunger TINYINT NOT NULL DEFAULT 0,
  mood TINYINT NOT NULL DEFAULT 0,
  energy TINYINT NOT NULL DEFAULT 0,
  health TINYINT NOT NULL DEFAULT 0,
  furniture_key VARCHAR(32) NULL,
  PRIMARY KEY (id),
  KEY idx_sku_kind (kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO shop_sku (id, name, price, kind, hunger, mood, energy, health, furniture_key) VALUES
  ('fish', '小鱼干', 8, 'food', 22, 4, 0, 0, NULL),
  ('can', '鱼罐头', 16, 'food', 40, 8, 0, 0, NULL),
  ('milk', '鲜奶', 10, 'food', 12, 8, 0, 4, NULL),
  ('snack', '点心', 6, 'food', 8, 14, 0, 0, NULL),
  ('cold', '感冒药', 20, 'med', 0, 0, 0, 30, NULL),
  ('vitamin', '维生素', 14, 'med', 0, 0, 8, 16, NULL),
  ('yarn', '毛线球', 0, 'toy', 0, 0, 0, 0, NULL),
  ('tree', '猫爬架', 60, 'furn', 0, 0, 0, 0, 'tree'),
  ('stool', '小凳子', 36, 'furn', 0, 0, 0, 0, 'stool'),
  ('beach', '阳光沙滩', 80, 'furn', 0, 0, 0, 0, 'beach')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  price = VALUES(price),
  kind = VALUES(kind),
  hunger = VALUES(hunger),
  mood = VALUES(mood),
  energy = VALUES(energy),
  health = VALUES(health),
  furniture_key = VALUES(furniture_key);

CREATE TABLE IF NOT EXISTS pet_xinhao_seq (
  next_n BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO pet_xinhao_seq (next_n)
SELECT 10000 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM pet_xinhao_seq);

CREATE TABLE IF NOT EXISTS pet_accounts (
  account_id VARCHAR(64) NOT NULL,
  pet_id BIGINT UNSIGNED NOT NULL,
  xinhao VARCHAR(8) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (account_id),
  UNIQUE KEY uk_accounts_pet (pet_id),
  UNIQUE KEY uk_accounts_xinhao (xinhao),
  CONSTRAINT fk_accounts_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_cloud (
  pet_id BIGINT UNSIGNED NOT NULL,
  growth_xp INT UNSIGNED NOT NULL DEFAULT 0,
  growth_level TINYINT UNSIGNED NOT NULL DEFAULT 1,
  coins INT UNSIGNED NOT NULL DEFAULT 24,
  occupancy VARCHAR(16) NOT NULL DEFAULT 'idle',
  occupancy_until DATETIME(3) NULL,
  last_heartbeat_at DATETIME(3) NULL,
  daily_xp INT UNSIGNED NOT NULL DEFAULT 0,
  daily_xp_at DATE NULL,
  care_flags JSON NULL,
  dead_at DATETIME(3) NULL,
  PRIMARY KEY (pet_id),
  CONSTRAINT fk_cloud_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_ledger (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  pet_id BIGINT UNSIGNED NOT NULL,
  delta INT NOT NULL,
  reason VARCHAR(32) NOT NULL,
  ref VARCHAR(64) NULL,
  balance_after INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ledger_pet (pet_id, created_at),
  CONSTRAINT fk_ledger_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_friends (
  account_id VARCHAR(64) NOT NULL,
  friend_account_id VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (account_id, friend_account_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_couples (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  a_pet_id BIGINT UNSIGNED NOT NULL,
  b_pet_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  bound_at DATETIME(3) NULL,
  unbound_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY idx_couples_a (a_pet_id),
  KEY idx_couples_b (b_pet_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_achievements (
  pet_id BIGINT UNSIGNED NOT NULL,
  achievement_id VARCHAR(32) NOT NULL,
  unlocked_at DATETIME(3) NOT NULL,
  PRIMARY KEY (pet_id, achievement_id),
  CONSTRAINT fk_ach_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_loadout (
  pet_id BIGINT UNSIGNED NOT NULL,
  slot VARCHAR(16) NOT NULL,
  item_id VARCHAR(32) NULL,
  PRIMARY KEY (pet_id, slot),
  CONSTRAINT fk_loadout_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_game_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  pet_id BIGINT UNSIGNED NOT NULL,
  game_id VARCHAR(32) NOT NULL,
  started_at DATETIME(3) NOT NULL,
  finished_at DATETIME(3) NULL,
  score INT UNSIGNED NOT NULL DEFAULT 0,
  payout INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_game_pet (pet_id),
  CONSTRAINT fk_game_pet FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_heartbeat_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  pet_id BIGINT UNSIGNED NOT NULL,
  at_time DATETIME(3) NOT NULL,
  accepted TINYINT(1) NOT NULL DEFAULT 0,
  reason VARCHAR(32) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_hb_pet (pet_id, at_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pet_heartbeat_nonce (
  pet_id BIGINT UNSIGNED NOT NULL,
  nonce VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (pet_id, nonce)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
