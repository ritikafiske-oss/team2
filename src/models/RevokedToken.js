const connection = require("../config/database");
const crypto = require("crypto");

const db = connection.promise();

class RevokedToken {
  // Generate SHA-256 hash of the JWT
  static hashToken(token) {
    return crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");
  }

  // Store revoked token in the database
  static async revoke(token, expiresAt) {
    const tokenHash = this.hashToken(token);

    await db.execute(
      `INSERT INTO revoked_tokens (token_hash, expires_at)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE token_hash = token_hash`,
      [tokenHash, expiresAt]
    );
  }

  // Check whether a token has been revoked
  static async isRevoked(token) {
    const tokenHash = this.hashToken(token);

    const [rows] = await db.execute(
      "SELECT id FROM revoked_tokens WHERE token_hash = ?",
      [tokenHash]
    );

    return rows.length > 0;
  }
}

module.exports = RevokedToken;