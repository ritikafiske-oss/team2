exports.up = async function (knex) {
    await knex.schema.createTable(
        "user_feature_permissions",
        (table) => {

            table.increments("id").primary();

            table.integer("user_id").notNullable();

            table.foreign("user_id")
                .references("id")
                .inTable("users")
                .onDelete("CASCADE");

            table.enu("feature", [
                "notes",
                "bookmarks",
                "shortlinks",
                "qr_codes"
            ]).notNullable();

            table.boolean("can_view")
                .notNullable()
                .defaultTo(false);

            table.boolean("can_create")
                .notNullable()
                .defaultTo(false);

            table.boolean("can_update")
                .notNullable()
                .defaultTo(false);

            table.boolean("can_delete")
                .notNullable()
                .defaultTo(false);

            table.unique(["user_id", "feature"]);

            table.timestamps(true, true);

            table.engine("InnoDB");
        }
    );
};

exports.down = async function (knex) {
    await knex.schema.dropTableIfExists(
        "user_feature_permissions"
    );
};