const jwt = require("jsonwebtoken");
const { query } = require("./db");
const { HttpError } = require("./errors");

function createAccessToken(user) {
  return jwt.sign({ sub: String(user.id) }, process.env.JWT_SECRET, {
    expiresIn: "12h",
    issuer: "campushiram"
  });
}

async function requireAuth(req, _res, next) {
  try {
    const header = req.get("authorization") || "";
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) throw new HttpError(401, "Sign in to continue.");

    let claims;
    try {
      claims = jwt.verify(match[1], process.env.JWT_SECRET, { issuer: "campushiram" });
    } catch {
      throw new HttpError(401, "Your session has expired. Please sign in again.");
    }

    const rows = await query(
      `SELECT id, first_name, middle_name, last_name, email, campus,
              department, course,
              email_verified_at, registration_form_submitted_at, school_id_submitted_at
       FROM users WHERE id = ? LIMIT 1`,
      [Number(claims.sub)]
    );
    if (!rows.length) throw new HttpError(401, "Account no longer exists.");
    req.user = rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

function requireVerifiedEmail(req, _res, next) {
  if (!req.user.email_verified_at) {
    return next(new HttpError(403, "Verify your RTU email before continuing."));
  }
  next();
}

function requireRegistrationForm(req, _res, next) {
  if (!req.user.registration_form_submitted_at || !req.user.school_id_submitted_at) {
    return next(new HttpError(403, "Upload your RTU School ID and current registration form before borrowing or lending."));
  }
  next();
}

function publicUser(user) {
  return {
    id: Number(user.id),
    first_name: user.first_name,
    middle_name: user.middle_name,
    last_name: user.last_name,
    full_name: [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(" "),
    email: user.email,
    campus: user.campus,
    department: user.department || "",
    course: user.course || "",
    email_verified: Boolean(user.email_verified_at),
    registration_form_submitted: Boolean(user.registration_form_submitted_at),
    school_id_submitted: Boolean(user.school_id_submitted_at)
  };
}

module.exports = {
  createAccessToken,
  publicUser,
  requireAuth,
  requireRegistrationForm,
  requireVerifiedEmail
};
