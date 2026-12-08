const { HttpError } = require("./errors");

const CAMPUSES = new Set(["Pasig Campus", "Boni Campus"]);

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function requireRtuEmail(value) {
  const email = normalizeEmail(value);
  if (!/^[a-z0-9._%+-]+@rtu\.edu\.ph$/.test(email)) {
    throw new HttpError(400, "Use a valid @rtu.edu.ph email address.");
  }
  return email;
}

function requireText(value, label, maxLength, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === "")) return null;
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${label} is required and must be at most ${maxLength} characters.`);
  }
  return value.trim();
}

function requireCampus(value) {
  if (!CAMPUSES.has(value)) {
    throw new HttpError(400, "Choose a valid RTU campus.");
  }
  return value;
}

function requirePositiveId(value, label = "ID") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new HttpError(400, `A valid ${label} is required.`);
  }
  return id;
}

function requireDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${label} must use YYYY-MM-DD format.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${label} is not a valid date.`);
  }
  return value;
}

function requireTime(value, label) {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) {
    throw new HttpError(400, `${label} must use HH:MM format.`);
  }
  return value.length === 5 ? `${value}:00` : value;
}

function displayName(user) {
  return [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(" ");
}

function shortName(user) {
  return `${user.first_name} ${user.last_name ? `${user.last_name[0]}.` : ""}`.trim();
}

module.exports = {
  CAMPUSES,
  displayName,
  normalizeEmail,
  requireCampus,
  requireDate,
  requirePositiveId,
  requireRtuEmail,
  requireText,
  requireTime,
  shortName
};
