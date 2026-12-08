const express = require("express");
const authRoutes = require("./auth");
const itemRoutes = require("./items");
const bookingRoutes = require("./bookings");
const profileRoutes = require("./profile");
const messageRoutes = require("./messages");

const router = express.Router();
router.use("/auth", authRoutes);
router.use(itemRoutes);
router.use(bookingRoutes);
router.use(profileRoutes);
router.use(messageRoutes);

module.exports = router;
