CREATE TABLE IF NOT EXISTS listing_photos (
 id CHAR(36) PRIMARY KEY,
 user_id CHAR(36) NOT NULL,
 listing_id CHAR(36) NOT NULL,
 slot TINYINT UNSIGNED NOT NULL CHECK(slot < 6),
 url VARCHAR(1500),
 jpeg MEDIUMBLOB,
 CHECK ((url IS NULL) <> (jpeg IS NULL)),
 INDEX(user_id,listing_id,slot),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
