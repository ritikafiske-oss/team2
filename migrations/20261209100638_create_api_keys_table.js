exports.up = async function (knex) {
    await knex.schema.createTable("api_keys", (table) => {
        table.increments("id").primary();

        table.integer("user_id").notNullable().unique();

        table.foreign("user_id")
            .references("id")
            .inTable("users")
            .onDelete("CASCADE");

        table.string("key_hash", 64).notNullable().unique();

        table.string("key_prefix", 16).notNullable();

        table.boolean("is_active").notNullable().defaultTo(true);

        table.dateTime("expires_at").nullable();

        table.dateTime("last_used_at").nullable();

        table.dateTime("revoked_at").nullable();

        table.timestamp("created_at")
            .notNullable()
            .defaultTo(knex.fn.now());

        table.timestamp("updated_at")
            .notNullable()
            .defaultTo(knex.fn.now());

        table.engine("InnoDB");
    });
};

exports.down = async function (knex) {
    await knex.schema.dropTableIfExists("api_keys");
};