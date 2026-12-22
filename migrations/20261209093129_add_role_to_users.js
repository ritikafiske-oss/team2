exports.up = async function (knex) {
    await knex.schema.alterTable("users", (table) => {
        table
            .enu("role", ["superadmin", "user"])
            .notNullable()
            .defaultTo("user");
    });
};

exports.down = async function (knex) {
    await knex.schema.alterTable("users", (table) => {
        table.dropColumn("role");
    });
};