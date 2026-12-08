require("dotenv").config();

const path = require("node:path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const apiRoutes = require("./routes");
const { query, pool } = require("./db");

const projectRoot = path.resolve(__dirname, "..");
const app = express();
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || "null,http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  "/api",
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new Error("Origin is not permitted by CORS."));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);
app.use(express.json({ limit: "1mb" }));

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many account requests. Try again later." }
});
app.use("/api/auth", authRateLimit);

app.get("/", (_req, res) => res.sendFile(path.join(projectRoot, "index.html")));
app.use("/assets", express.static(path.join(projectRoot, "assets")));
app.use("/pages", express.static(path.join(projectRoot, "pages")));
app.use("/scripts", express.static(path.join(projectRoot, "scripts")));
app.use("/styles", express.static(path.join(projectRoot, "styles")));

app.get("/api/health", async (_req, res) => {
  await query("SELECT 1 AS database_ready");
  res.json({ status: "ok", database: "connected" });
});
app.use("/api", apiRoutes);
app.use("/api", (_req, res) => res.status(404).json({ message: "API endpoint was not found." }));

app.use((error, _req, res, _next) => {
  if (error.name === "MulterError" && error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ message: "The uploaded file is too large." });
  }
  const status = Number(error.status) || 500;
  if (status >= 500) console.error("Request failed:", error);
  res.status(status).json({
    message: status >= 500 ? "The server could not complete the request." : error.message
  });
});

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("Set JWT_SECRET to a random value of at least 32 characters.");
  }
  await query("SELECT 1 AS database_ready");
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, () => {
    console.log(`CampusHiram listening on http://localhost:${port}`);
  });
  const shutdown = async () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (require.main === module) {
  start().catch((error) => {
    console.error("Could not start CampusHiram:", error.message);
    for (let cause = error.cause; cause; cause = cause.cause) {
      console.error("Caused by:", cause.message);
    }
    process.exitCode = 1;
  });
}

module.exports = { app, start };
