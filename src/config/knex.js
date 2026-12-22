const knex = require("knex");

require("dotenv").config();

const knexConfig = require("../../knexfile");

const db = knex(knexConfig.development);

module.exports = db;