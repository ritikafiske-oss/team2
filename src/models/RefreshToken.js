const db = require("../config/knex");
const crypto = require("crypto");

class RefreshToken {

  // 1. HASH REFRESH TOKEN

  static hashToken(token) {
    return crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");
  }

  // 2. CREATE REFRESH TOKEN

  static async create({
    userId,
    token,
    sessionId,
    expiresAt
  }) {

    const [id] = await db("refresh_tokens").insert({
      user_id: userId,
      token_hash: this.hashToken(token),
      session_id: sessionId,
      expires_at: expiresAt
    });

    return id;
  }

  // 3. FIND REFRESH TOKEN

  static async findByToken(token) {

    return db("refresh_tokens")
      .where("token_hash", this.hashToken(token))
      .first();
  }

  // 4. CHECK ACTIVE SESSION

  static async isSessionActive(sessionId, userId) {

    const session = await db("refresh_tokens")
      .where({
        session_id: sessionId,
        user_id: userId
      })
      .whereNull("revoked_at")
      .where("expires_at", ">", db.fn.now())
      .first("id");

    return Boolean(session);
  }

  // 5. TRANSACTIONAL TOKEN ROTATION

 static async rotate({
    oldToken,
    newToken,
    expiresAt,
    expectedUserId
}){

    const oldTokenHash = this.hashToken(oldToken);
    const newTokenHash = this.hashToken(newToken);

    return db.transaction(async (trx) => {

      // Find the token's owner
      const tokenRecord = await trx("refresh_tokens")
        .where("token_hash", oldTokenHash)
        .first();

      if (!tokenRecord) {
        return {
          success: false,
          reason: "INVALID_TOKEN"
        };
      }

      // Serialize session changes for this user
      const user = await trx("users")
        .where("id", tokenRecord.user_id)
        .forUpdate()
        .first("id");

      if (!user) {
        return {
          success: false,
          reason: "INVALID_TOKEN"
        };
      }

      // Read and lock the current token
const existingToken = await trx("refresh_tokens")
  .where("token_hash", oldTokenHash)
  .forUpdate()
  .first();

// Verify API key and refresh token ownership
if (
  existingToken &&
  (
    !Number.isSafeInteger(Number(expectedUserId)) ||
    Number(expectedUserId) <= 0 ||
    Number(existingToken.user_id) !== Number(expectedUserId)
  )
) {
  return {
    success: false,
    reason: "AUTH_IDENTITY_MISMATCH"
  };
}

      if (!existingToken) {
        return {
          success: false,
          reason: "INVALID_TOKEN"
        };
      }

      // Detect reuse of a previously rotated token
      if (existingToken.revoked_at) {

        if (existingToken.replaced_by_token_id) {

          await trx("refresh_tokens")
            .where({
              session_id: existingToken.session_id,
              user_id: existingToken.user_id
            })
            .whereNull("revoked_at")
            .update({
              revoked_at: trx.fn.now()
            });

          return {
            success: false,
            reason: "TOKEN_REUSE_DETECTED",
            userId: existingToken.user_id
          };
        }

        return {
          success: false,
          reason: "TOKEN_REVOKED"
        };
      }

      // Check expiration
      if (
        new Date(existingToken.expires_at).getTime()
        <= Date.now()
      ) {
        return {
          success: false,
          reason: "TOKEN_EXPIRED"
        };
      }

      // Create replacement token
      const [newTokenId] = await trx("refresh_tokens")
        .insert({
          user_id: existingToken.user_id,
          token_hash: newTokenHash,
          session_id: existingToken.session_id,
          expires_at: expiresAt
        });

      // Revoke the previous token
      await trx("refresh_tokens")
        .where("id", existingToken.id)
        .update({
          revoked_at: trx.fn.now(),
          replaced_by_token_id: newTokenId
        });

      return {
        success: true,
        userId: existingToken.user_id,
        sessionId: existingToken.session_id
      };

    });
  }

  // 6. REVOKE PARTICULAR SESSION

  static async revokeSession(sessionId, userId) {

    return db.transaction(async (trx) => {

      await trx("users")
        .where("id", userId)
        .forUpdate()
        .first("id");

      return trx("refresh_tokens")
        .where({
          session_id: sessionId,
          user_id: userId
        })
        .whereNull("revoked_at")
        .update({
          revoked_at: trx.fn.now()
        });

    });
  }

  // 7. REVOKE ALL USER SESSIONS

  static async revokeAllByUser(userId) {

    return db.transaction(async (trx) => {

      await trx("users")
        .where("id", userId)
        .forUpdate()
        .first("id");

      return trx("refresh_tokens")
        .where("user_id", userId)
        .whereNull("revoked_at")
        .update({
          revoked_at: trx.fn.now()
        });

    });
  }

}

module.exports = RefreshToken;