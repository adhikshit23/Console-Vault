-- MySQL 8.0.16+. Select the target schema first. Times are Unix milliseconds.
SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS users (
 id CHAR(36) PRIMARY KEY,
 email VARCHAR(254) NOT NULL UNIQUE,
 name VARCHAR(80) NOT NULL,
 dob DATE NULL,
 password VARCHAR(255),
 google VARCHAR(255) UNIQUE,
 cart_revision INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS sessions (
 id CHAR(43) PRIMARY KEY,
 user_id CHAR(36) NOT NULL,
 expires BIGINT NOT NULL,
 INDEX (expires),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS links (
 id CHAR(43) PRIMARY KEY,
 email VARCHAR(254) NOT NULL,
 purpose ENUM('reset','verify') NOT NULL,
 name VARCHAR(80) NOT NULL,
 dob DATE NULL,
 expires BIGINT NOT NULL,
 INDEX (expires), INDEX (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS google_signups (
 id CHAR(43) PRIMARY KEY,
 google VARCHAR(255) NOT NULL,
 email VARCHAR(254) NOT NULL,
 name VARCHAR(80) NOT NULL,
 expires BIGINT NOT NULL,
 INDEX (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS limits (
 id CHAR(43) PRIMARY KEY,
 attempts INT UNSIGNED NOT NULL,
 expires BIGINT NOT NULL, INDEX (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS messages (
 id CHAR(36) PRIMARY KEY, created BIGINT NOT NULL,
 email VARCHAR(254) NOT NULL, name VARCHAR(80) NOT NULL, message TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS orders (
 id VARCHAR(48) PRIMARY KEY,
 user_id CHAR(36) NOT NULL,
 created BIGINT NOT NULL,
 total BIGINT UNSIGNED NOT NULL,
 method VARCHAR(24) NOT NULL, status VARCHAR(80) NOT NULL,
 INDEX (user_id,created),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS order_items (
 order_id VARCHAR(48) NOT NULL,
 product_id VARCHAR(32) NOT NULL, title VARCHAR(255) NOT NULL,
 price INT UNSIGNED NOT NULL, qty INT UNSIGNED NOT NULL CHECK(qty BETWEEN 1 AND 99),
 position_no INT UNSIGNED NOT NULL,
 PRIMARY KEY(order_id,product_id),
 FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS cart_items (
 user_id CHAR(36) NOT NULL, product_id VARCHAR(32) NOT NULL,
 bucket ENUM('cart','saved') NOT NULL, qty INT UNSIGNED NOT NULL CHECK(qty BETWEEN 1 AND 99),
 position_no INT UNSIGNED NOT NULL,
 PRIMARY KEY(user_id,product_id,bucket),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS cart_history (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id CHAR(36) NOT NULL,
 created BIGINT NOT NULL, action VARCHAR(32) NOT NULL,
 revision INT UNSIGNED NOT NULL, snapshot JSON NOT NULL,
 UNIQUE(user_id,revision),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS sale_listings (
 id CHAR(36) PRIMARY KEY,
 user_id CHAR(36) NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL,
 name VARCHAR(100) NOT NULL, category VARCHAR(50) NOT NULL,
 item_condition VARCHAR(32) NOT NULL, image VARCHAR(1500) NOT NULL, description TEXT NOT NULL,
 price INT UNSIGNED NOT NULL, status ENUM('Active','Sold','Deleted') NOT NULL,
 INDEX(user_id,updated),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS rental_listings (
 id CHAR(36) PRIMARY KEY,
 user_id CHAR(36) NOT NULL, created BIGINT NOT NULL, updated BIGINT NOT NULL,
 console_name VARCHAR(90) NOT NULL, console_type VARCHAR(32) NOT NULL, item_condition VARCHAR(32) NOT NULL,
 city VARCHAR(70) NOT NULL, hourly_rate INT UNSIGNED NOT NULL, min_hours SMALLINT UNSIGNED NOT NULL,
 included_controllers SMALLINT UNSIGNED NOT NULL, extra_controller_price INT UNSIGNED NOT NULL,
 deposit INT UNSIGNED NOT NULL, delivery VARCHAR(32) NOT NULL,
 owner_name VARCHAR(70) NOT NULL, notes VARCHAR(400) NOT NULL,
 status ENUM('Active','Deleted') NOT NULL,
 INDEX(user_id,updated),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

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

CREATE TABLE IF NOT EXISTS listing_history (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, user_id CHAR(36) NOT NULL,
 listing_id CHAR(36) NOT NULL, kind ENUM('sale','rental') NOT NULL, created BIGINT NOT NULL,
 action ENUM('created','updated','sold','deleted') NOT NULL, snapshot JSON NOT NULL,
 INDEX(user_id,id), INDEX(listing_id),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS rental_requests (
 id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, listing_id VARCHAR(48) NOT NULL,
 created BIGINT NOT NULL, console_name VARCHAR(90) NOT NULL, renter_date DATE NOT NULL,
 hours SMALLINT UNSIGNED NOT NULL CHECK(hours BETWEEN 1 AND 168),
 extra_controllers SMALLINT UNSIGNED NOT NULL, total BIGINT UNSIGNED NOT NULL,
 deposit INT UNSIGNED NOT NULL, status VARCHAR(32) NOT NULL DEFAULT 'Requested',
 INDEX(user_id,created), INDEX(listing_id),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;


-- Storefront inventory is independent of user-owned resale and rental listings.
CREATE TABLE IF NOT EXISTS categories (
 id VARCHAR(32) PRIMARY KEY,
 name VARCHAR(80) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS products (
 id VARCHAR(32) PRIMARY KEY,
 category_id VARCHAR(32) NOT NULL,
 title VARCHAR(255) NOT NULL, price INT UNSIGNED NOT NULL CHECK(price > 0),
 active BOOLEAN NOT NULL DEFAULT TRUE CHECK(active IN (0, 1)),
 INDEX(category_id,active,price),
 FOREIGN KEY(category_id) REFERENCES categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS inventory (
 product_id VARCHAR(32) PRIMARY KEY,
 available INT UNSIGNED NOT NULL, updated BIGINT NOT NULL,
 FOREIGN KEY(product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

-- Deleted accounts leave anonymous stock movements so balances remain traceable.
CREATE TABLE IF NOT EXISTS inventory_movements (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
 product_id VARCHAR(32) NOT NULL, order_id VARCHAR(48),
 created BIGINT NOT NULL, reason ENUM('opening','sale','adjustment') NOT NULL,
 delta INT NOT NULL CHECK(delta <> 0), balance INT UNSIGNED NOT NULL,
 INDEX(product_id,id), UNIQUE(order_id,product_id),
 FOREIGN KEY(product_id) REFERENCES inventory(product_id),
 FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS order_events (
 id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
 order_id VARCHAR(48) NOT NULL, created BIGINT NOT NULL,
 event ENUM('recorded','placed','simulated_payment','due_on_delivery') NOT NULL,
 INDEX(order_id,id),
 FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
