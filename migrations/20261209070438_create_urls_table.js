exports.up = async function (knex) {

  // Check whether the urls table already exists
  const exists = await knex.schema.hasTable("urls");

  if (exists) {
    console.log("URLs table already exists. Preserving existing data.");
    return;
  }

  // Create urls table for a new database
  await knex.raw(`
    CREATE TABLE urls (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT DEFAULT NULL,
      original_url VARCHAR(2048) NOT NULL,
      short_code VARCHAR(10) NOT NULL,
      custom_alias VARCHAR(50) DEFAULT NULL,
      title VARCHAR(200) DEFAULT NULL,
      description TEXT DEFAULT NULL,
      qr_code_path VARCHAR(255) DEFAULT NULL,
      click_count INT DEFAULT 0,
      is_active TINYINT(1) DEFAULT 1,
      expires_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

      PRIMARY KEY (id),

      UNIQUE KEY short_code (short_code),
      UNIQUE KEY custom_alias (custom_alias),

      KEY idx_short_code (short_code),
      KEY idx_user_id (user_id),
      KEY idx_custom_alias (custom_alias),

      CONSTRAINT urls_ibfk_1
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE SET NULL

    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_general_ci
  `);

  console.log("URLs table created successfully.");
};

exports.down = async function (knex) {

  throw new Error(
    "Baseline migration rollback is disabled to protect existing URL data."
  );

};