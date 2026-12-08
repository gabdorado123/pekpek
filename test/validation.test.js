const test = require("node:test");
const assert = require("node:assert/strict");
const {
  requireCampus,
  requireDate,
  requirePositiveId,
  requireRtuEmail,
  requireText,
  requireTime
} = require("../backend/validation");

test("RTU email validation normalizes addresses and rejects other domains", () => {
  assert.equal(requireRtuEmail("  STUDENT@RTU.EDU.PH "), "student@rtu.edu.ph");
  assert.throws(() => requireRtuEmail("student@example.com"), { status: 400 });
});

test("campus and positive ID validation reject invalid values", () => {
  assert.equal(requireCampus("Pasig Campus"), "Pasig Campus");
  assert.throws(() => requireCampus("Unknown Campus"), { status: 400 });
  assert.equal(requirePositiveId("42"), 42);
  assert.throws(() => requirePositiveId("0"), { status: 400 });
  assert.throws(() => requirePositiveId("1.5"), { status: 400 });
});

test("date and time validation rejects malformed or impossible schedules", () => {
  assert.equal(requireDate("2026-04-21", "Pickup date"), "2026-04-21");
  assert.throws(() => requireDate("2026-02-30", "Pickup date"), { status: 400 });
  assert.equal(requireTime("16:30", "Pickup time"), "16:30:00");
  assert.throws(() => requireTime("24:00", "Pickup time"), { status: 400 });
});

test("required text is trimmed and optional blank text becomes null", () => {
  assert.equal(requireText("  Calculator  ", "Title", 80), "Calculator");
  assert.equal(requireText("", "Course", 100, { optional: true }), null);
  assert.throws(() => requireText("x".repeat(81), "Title", 80), { status: 400 });
});
