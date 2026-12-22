// ==========================================
// CREATE REFRESH TOKENS TABLE
// ==========================================

exports.up = async function (knex) {

  await knex.schema.createTable("refresh_tokens", (table) => {

    // Primary key
    table.increments("id").primary();

    // Reference to users table
    table.integer("user_id").notNullable();

    table.foreign("user_id")
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");

    // SHA-256 hash of refresh token
    table.specificType("token_hash", "CHAR(64)")
      .notNullable()
      .unique();

    // Unique identifier for login session
    table.specificType("session_id", "CHAR(36)")
      .notNullable();

    // Token expiration date
    table.dateTime("expires_at")
      .notNullable();

    // Token creation date
    table.timestamp("created_at")
      .notNullable()
      .defaultTo(knex.fn.now());

    // Token revocation date
    table.dateTime("revoked_at")
      .nullable()
      .defaultTo(null);

    // Reference to replacement refresh token
    table.integer("replaced_by_token_id")
      .unsigned()
      .nullable()
      .defaultTo(null);

    table.foreign("replaced_by_token_id")
      .references("id")
      .inTable("refresh_tokens")
      .onDelete("SET NULL");

    // Indexes for faster queries
    table.index("user_id", "idx_refresh_user_id");

    table.index("session_id", "idx_refresh_session_id");

    table.index("expires_at", "idx_refresh_expires_at");

    // Database engine and character set
    table.engine("InnoDB");
    table.charset("utf8mb4");
    table.collate("utf8mb4_general_ci");

  });

  console.log("Refresh tokens table created successfully");

};

// ==========================================
// ROLLBACK MIGRATION
// ==========================================

exports.down = async function (knex) {

  await knex.schema.dropTableIfExists("refresh_tokens");

  console.log("Refresh tokens table removed successfully");

};