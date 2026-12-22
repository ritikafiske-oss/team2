exports.up = async function (knex) {

  // Preserve the existing users table
  const exists = await knex.schema.hasTable("users");

  if (exists) {
    console.log("Users table already exists. Preserving existing data.");
    return;
  }

  // Create users table for a new database
  await knex.raw(`
    CREATE TABLE users (
      id INT NOT NULL AUTO_INCREMENT,
      username VARCHAR(50) NOT NULL,
      email VARCHAR(100) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

      PRIMARY KEY (id),
      UNIQUE KEY username (username),
      UNIQUE KEY email (email)

    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_general_ci
  `);

  console.log("Users table created successfully.");
};

exports.down = async function (knex) {

  throw new Error(
    "Baseline migration rollback is disabled to protect existing user data."
  );

};