exports.up = async function (knex) {

  // Check whether the analytics table already exists
  const exists = await knex.schema.hasTable("url_analytics");

  if (exists) {
    console.log("Analytics table already exists. Preserving existing data.");
    return;
  }

  // Create analytics table for a new database
  await knex.raw(`
    CREATE TABLE url_analytics (
      id INT NOT NULL AUTO_INCREMENT,
      url_id INT NOT NULL,
      ip_address VARCHAR(45) DEFAULT NULL,
      user_agent TEXT DEFAULT NULL,
      referer VARCHAR(2048) DEFAULT NULL,
      country VARCHAR(100) DEFAULT NULL,
      city VARCHAR(100) DEFAULT NULL,
      device_type VARCHAR(50) DEFAULT NULL,
      browser VARCHAR(50) DEFAULT NULL,
      os VARCHAR(50) DEFAULT NULL,
      clicked_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,

      PRIMARY KEY (id),

      KEY idx_url_id (url_id),
      KEY idx_clicked_at (clicked_at),

      CONSTRAINT url_analytics_ibfk_1
        FOREIGN KEY (url_id)
        REFERENCES urls(id)
        ON DELETE CASCADE

    ) ENGINE=InnoDB
      DEFAULT CHARSET=utf8mb4
      COLLATE=utf8mb4_general_ci
  `);

  console.log("Analytics table created successfully.");
};

exports.down = async function (knex) {

  throw new Error(
    "Baseline migration rollback is disabled to protect existing analytics data."
  );

};