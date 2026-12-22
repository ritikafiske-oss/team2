const express = require("express");

const {
    getUserPermissions,
    updateUserPermissions,
    revokeUserPermissions
} = require("../controllers/adminController");

const {
    createUser,
    getAllUsers,
    getUserById,
    updateUser,
    deleteUser
} = require("../controllers/userManagementController");

const {
    rotateApiKey,
    revokeApiKey
} = require("../controllers/apiKeyController");

const {
    requireSuperadmin
} = require("../middleware/authMiddleware");
const router = express.Router();

// All admin routes require a valid API key


// Only Superadmin can access admin routes
router.use(requireSuperadmin);

// ==============================
// USER MANAGEMENT
// ==============================

router.post("/users", createUser);

router.get("/users", getAllUsers);

router.get("/users/:userId", getUserById);

router.put("/users/:userId", updateUser);

router.delete("/users/:userId", deleteUser);

// ==============================
// FEATURE PERMISSION MANAGEMENT
// ==============================

router.get(
    "/users/:userId/permissions",
    getUserPermissions
);

router.put(
    "/users/:userId/permissions/:feature",
    updateUserPermissions
);

router.delete(
    "/users/:userId/permissions/:feature",
    revokeUserPermissions
);

// ==============================
// API KEY MANAGEMENT
// ==============================

router.post(
    "/users/:userId/api-key/rotate",
    rotateApiKey
);

router.patch(
    "/users/:userId/api-key/revoke",
    revokeApiKey
);

module.exports = router;