exports.up = async function (knex) {

    const existing = await knex("user_feature_permissions")
        .whereIn("feature", ["notes", "bookmarks"])
        .first("id");

    if (existing) {
        throw new Error(
            "Unused feature permission records exist."
        );
    }

    await knex.raw(`
        ALTER TABLE user_feature_permissions
        MODIFY COLUMN feature
        ENUM('shortlinks', 'qr_codes') NOT NULL
    `);
};

exports.down = async function (knex) {

    await knex.raw(`
        ALTER TABLE user_feature_permissions
        MODIFY COLUMN feature
        ENUM(
            'notes',
            'bookmarks',
            'shortlinks',
            'qr_codes'
        ) NOT NULL
    `);
};