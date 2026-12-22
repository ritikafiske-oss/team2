exports.up = async function (knex) {

  // Check whether the revoked_tokens table already exists
  const exists = await knex.schema.hasTable("revoked_tokens");

  if (exists) {
    console.log("Revoked tokens table already exists. Preserving existing data.");
    return;
  }

  // Create revoked_tokens table for a new database
  await knex.raw(`
    CREATE TABLE revoked_tokens (
      id INT NOT NULL AUTO_INCREMENT,
      token_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      revoked_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,

      PRIMARY KEY (id),

      UNIQUE KEY token_hash (token_hash),
      KEY idx_expires_at (expires_at)

    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_general_ci
  `);

  console.log("Revoked tokens table created successfully.");
};

exports.down = async function (knex) {

  throw new Error(
    "Baseline migration rollback is disabled to protect existing revoked tokens."
  );

};