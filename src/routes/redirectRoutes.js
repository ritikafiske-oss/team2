const express = require("express");

const {
  redirectToOriginalUrl
} = require("../controllers/redirectController");

const {
  redirectRateLimiter
} = require("../middleware/rateLimiter");

const router = express.Router();

// HEAD requests do not record clicks
router.head("/:shortCode", (req, res) => {

  res.set("Allow", "GET");

  return res.status(405).end();

});

// Public redirect with rate limiting
router.get(

  "/:shortCode",

  redirectRateLimiter,

  redirectToOriginalUrl

);

module.exports = router;