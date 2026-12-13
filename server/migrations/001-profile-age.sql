-- Run once on existing ConsoleVault databases before deploying the updated API.
-- Leave existing profiles and pending verification links valid.
ALTER TABLE users ADD COLUMN age TINYINT UNSIGNED NULL CHECK (age BETWEEN 1 AND 125);
ALTER TABLE links ADD COLUMN age TINYINT UNSIGNED NULL CHECK (age BETWEEN 1 AND 125);
