const connection = require("../config/database");

const db = connection.promise();

class User {

  // Create a new user
  static async create(username, email, passwordHash) {
    const [result] = await db.execute(
      "INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)",
      [username, email, passwordHash]
    );

    return result.insertId;
  }

  // Find user by email
  static async findByEmail(email) {
    const [rows] = await db.execute(
      "SELECT * FROM users WHERE email = ?",
      [email]
    );

    return rows[0];
  }

  // Find user by username
  static async findByUsername(username) {
    const [rows] = await db.execute(
      "SELECT * FROM users WHERE username = ?",
      [username]
    );

    return rows[0];
  }

  // Find user by ID with role
  static async findById(id) {
    const [rows] = await db.execute(
      "SELECT id, username, email, role, created_at FROM users WHERE id = ?",
      [id]
    );

    return rows[0];
  }
}

module.exports = User;