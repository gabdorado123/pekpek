const crypto = require("node:crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const { query, transaction } = require("../db");
const { createAccessToken, publicUser, requireAuth } = require("../auth");
const { deliverVerificationCode, hasSmtpConfig } = require("../email");
const { HttpError } = require("../errors");
const {
  displayName,
  requireCampus,
  requireRtuEmail,
  requireText
} = require("../validation");

const router = express.Router();
const CODE_TTL_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;

function hashCode(userId, code) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${userId}:${code}`)
    .digest("hex");
}

function secureEqual(left, right) {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function issueVerificationCode(user) {
  const code =
    process.env.NODE_ENV === "development" && process.env.DEV_VERIFICATION_CODE
      ? process.env.DEV_VERIFICATION_CODE
      : String(crypto.randomInt(0, 1000000)).padStart(6, "0");

  await transaction(async (connection) => {
    await connection.query(
      `UPDATE email_verification_codes
       SET consumed_at = UTC_TIMESTAMP()
       WHERE user_id = ? AND consumed_at IS NULL`,
      [user.id]
    );
    await connection.query(
      `INSERT INTO email_verification_codes (user_id, code_hash, expires_at)
       VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))`,
      [user.id, hashCode(user.id, code), CODE_TTL_MINUTES]
    );
  });

  const delivered = await deliverVerificationCode(user.email, code);
  return delivered ? null : code;
}

function authPayload(user) {
  const safeUser = publicUser(user);
  return {
    token: createAccessToken(user),
    user: {
      ...safeUser,
      fullName: displayName(user)
    }
  };
}

router.post("/register", async (req, res) => {
  const body = req.body || {};
  const firstName = requireText(body.firstName, "First name", 80);
  const middleName = requireText(body.middleName, "Middle name", 80, { optional: true });
  const lastName = requireText(body.lastName, "Last name", 80);
  const email = requireRtuEmail(body.email);
  const campus = requireCampus(body.campus);
  const department = requireText(body.department, "Department", 120);
  const course = requireText(body.course, "Course", 120);
  if (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128) {
    throw new HttpError(400, "Password must be between 8 and 128 characters.");
  }
  if (process.env.NODE_ENV === "production" && !hasSmtpConfig()) {
    throw new HttpError(503, "Email delivery is not configured.");
  }

  const passwordHash = await bcrypt.hash(body.password, 12);
  let user;
  try {
    const result = await query(
      `INSERT INTO users (first_name, middle_name, last_name, email, password_hash, campus, department, course)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [firstName, middleName, lastName, email, passwordHash, campus, department, course]
    );
    const rows = await query(
      `SELECT id, first_name, middle_name, last_name, email, campus,
              department, course,
              email_verified_at, registration_form_submitted_at, school_id_submitted_at
       FROM users WHERE id = ?`,
      [result.insertId]
    );
    user = rows[0];
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      throw new HttpError(409, "An account with this RTU email already exists.");
    }
    throw error;
  }

  const developmentCode = await issueVerificationCode(user);
  res.status(201).json({
    message: "Account created. Check your RTU email for the verification code.",
    user: publicUser(user),
    ...(developmentCode ? { development_code: developmentCode } : {})
  });
});

router.post("/resend-verification", async (req, res) => {
  const email = requireRtuEmail(req.body?.email);
  const rows = await query(
    `SELECT id, first_name, middle_name, last_name, email, campus,
            department, course,
            email_verified_at, registration_form_submitted_at, school_id_submitted_at
     FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
  if (!rows.length) throw new HttpError(404, "No account was found for that email.");
  if (rows[0].email_verified_at) throw new HttpError(409, "This email is already verified.");
  if (process.env.NODE_ENV === "production" && !hasSmtpConfig()) {
    throw new HttpError(503, "Email delivery is not configured.");
  }
  const developmentCode = await issueVerificationCode(rows[0]);
  res.json({
    message: "A new verification code has been sent.",
    ...(developmentCode ? { development_code: developmentCode } : {})
  });
});

router.post("/verify-email-code", async (req, res) => {
  const email = requireRtuEmail(req.body?.email);
  const code = requireText(req.body?.code, "Verification code", 6);
  if (!/^\d{6}$/.test(code)) throw new HttpError(400, "Enter the 6-digit verification code.");

  const verification = await transaction(async (connection) => {
    const users = await connection.query(
      `SELECT id, first_name, middle_name, last_name, email, campus,
              department, course,
              email_verified_at, registration_form_submitted_at, school_id_submitted_at
       FROM users WHERE email = ? LIMIT 1 FOR UPDATE`,
      [email]
    );
    if (!users.length) throw new HttpError(404, "No account was found for that email.");
    if (users[0].email_verified_at) return { user: users[0] };

    const codes = await connection.query(
      `SELECT id, code_hash, expires_at, attempts, consumed_at
       FROM email_verification_codes
       WHERE user_id = ? AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [users[0].id]
    );
    if (!codes.length || codes[0].attempts >= MAX_CODE_ATTEMPTS) {
      return { error: "The verification code is invalid or expired. Request a new code." };
    }
    const expiresAt = Date.parse(`${String(codes[0].expires_at).replace(" ", "T")}Z`);
    if (expiresAt <= Date.now()) {
      await connection.query(
        "UPDATE email_verification_codes SET consumed_at = UTC_TIMESTAMP() WHERE id = ?",
        [codes[0].id]
      );
      return { error: "The verification code has expired. Request a new code." };
    }

    if (!secureEqual(codes[0].code_hash, hashCode(users[0].id, code))) {
      await connection.query(
        "UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = ?",
        [codes[0].id]
      );
      return { error: "The verification code is invalid or expired." };
    }

    await connection.query(
      `UPDATE email_verification_codes SET consumed_at = UTC_TIMESTAMP() WHERE id = ?`,
      [codes[0].id]
    );
    await connection.query(
      `UPDATE users SET email_verified_at = UTC_TIMESTAMP() WHERE id = ?`,
      [users[0].id]
    );
    users[0].email_verified_at = new Date();
    return { user: users[0] };
  });

  if (verification.error) throw new HttpError(400, verification.error);
  res.json({
    message: "RTU email verified.",
    ...authPayload(verification.user)
  });
});

router.post("/login", async (req, res) => {
  const email = requireRtuEmail(req.body?.email);
  const password = req.body?.password;
  if (typeof password !== "string" || !password) {
    throw new HttpError(400, "Email and password are required.");
  }

  const rows = await query(
    `SELECT id, first_name, middle_name, last_name, email, campus, password_hash,
            department, course,
            email_verified_at, registration_form_submitted_at, school_id_submitted_at
     FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
  const user = rows[0];
  const validPassword = user
    ? await bcrypt.compare(password, user.password_hash)
    : await bcrypt.compare(password, "$2a$12$invalidhashforconstanttimecomparison000000000000000000000");
  if (!user || !validPassword) throw new HttpError(401, "Invalid email or password.");
  if (!user.email_verified_at) {
    const developmentCode = await issueVerificationCode(user);
    return res.status(403).json({
      message: "Verify your RTU email before signing in.",
      code: "EMAIL_NOT_VERIFIED",
      email: user.email,
      user: publicUser(user),
      ...(developmentCode ? { development_code: developmentCode } : {})
    });
  }

  res.json({
    message: "Signed in.",
    ...authPayload(user)
  });
});

router.get("/me", requireAuth, async (req, res) => {
  const [stats] = await query(
    `SELECT
       COALESCE((
         SELECT AVG(r.rating) FROM reviews r
         JOIN items i ON i.id = r.item_id WHERE i.owner_id = ?
       ), 0) AS trust_score,
       (SELECT COUNT(*) FROM bookings b
        WHERE (b.borrower_id = ? OR b.lender_id = ?) AND b.status = 'completed') AS rentals_completed`,
    [req.user.id, req.user.id, req.user.id]
  );
  res.json({
    user: {
      ...publicUser(req.user),
      trust_score: Number(stats?.trust_score || 0).toFixed(1),
      rentals_completed: Number(stats?.rentals_completed || 0)
    }
  });
});

module.exports = router;
