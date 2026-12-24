exports.up = async function (knex) {
    await knex.schema.alterTable("url_analytics", function (table) {

        table.enu("traffic_source", [
            "direct",
            "qr",
            "unknown"
        ])
        .notNullable()
        .defaultTo("unknown");

        table.index(
            ["url_id", "traffic_source"],
            "idx_url_analytics_url_source"
        );

    });
};

exports.down = async function (knex) {
    await knex.schema.alterTable("url_analytics", function (table) {

        table.dropIndex(
            ["url_id", "traffic_source"],
            "idx_url_analytics_url_source"
        );

        table.dropColumn("traffic_source");

    });
};