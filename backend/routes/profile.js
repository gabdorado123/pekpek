const express = require("express");
const { query } = require("../db");
const { requireAuth, requireVerifiedEmail, publicUser } = require("../auth");
const { HttpError } = require("../errors");
const { requireCampus, requireText } = require("../validation");
const {
  registrationFormUpload,
  schoolIdUpload,
  saveRegistrationForm,
  saveSchoolId
} = require("../uploads");

const router = express.Router();

async function handleVerificationUpload(req, res, { docType, saveFile, column }) {
  const saved = await saveFile(req.file);
  await query(
    `INSERT INTO registration_documents (user_id, document_type, storage_path, original_name, mime_type)
     VALUES (?, ?, ?, ?, ?)`,
    [req.user.id, docType, saved.storagePath, req.file.originalname.slice(0, 255), req.file.mimetype]
  );
  await query(
    `UPDATE users SET ${column} = UTC_TIMESTAMP() WHERE id = ?`,
    [req.user.id]
  );
  res.status(201).json({
    submitted: true,
    fileName: req.file.originalname,
    uploadedAt: new Date().toISOString()
  });
}

router.patch("/users/profile", requireAuth, async (req, res) => {
  const body = req.body || {};
  const firstName = requireText(body.firstName, "First name", 80);
  const middleName = requireText(body.middleName, "Middle name", 80, { optional: true });
  const lastName = requireText(body.lastName, "Last name", 80);
  const campus = requireCampus(body.campus);
  const department = requireText(body.department, "Department", 120);
  const course = requireText(body.course, "Course", 120);

  await query(
    `UPDATE users
     SET first_name = ?, middle_name = ?, last_name = ?, campus = ?, department = ?, course = ?
     WHERE id = ?`,
    [firstName, middleName, lastName, campus, department, course, req.user.id]
  );

  const rows = await query(
    `SELECT id, first_name, middle_name, last_name, email, campus,
            department, course,
            email_verified_at, registration_form_submitted_at, school_id_submitted_at
     FROM users WHERE id = ? LIMIT 1`,
    [req.user.id]
  );
  if (!rows.length) throw new HttpError(404, "Account was not found.");
  res.json({ user: publicUser(rows[0]) });
});

router.post(
  "/users/verification/registration-form",
  requireAuth,
  requireVerifiedEmail,
  registrationFormUpload.single("registration_form"),
  (req, res) => handleVerificationUpload(req, res, {
    docType: "registration_form",
    saveFile: saveRegistrationForm,
    column: "registration_form_submitted_at"
  })
);

router.post(
  "/users/verification/school-id",
  requireAuth,
  requireVerifiedEmail,
  schoolIdUpload.single("school_id"),
  (req, res) => handleVerificationUpload(req, res, {
    docType: "school_id",
    saveFile: saveSchoolId,
    column: "school_id_submitted_at"
  })
);

router.get("/lender/profile", requireAuth, requireVerifiedEmail, async (req, res) => {
  const rows = await query(
    `SELECT u.first_name, u.middle_name, u.last_name, u.campus,
            u.department, u.course,
            u.registration_form_submitted_at, u.school_id_submitted_at,
            COALESCE((
              SELECT AVG(r.rating) FROM reviews r
              JOIN items i ON i.id = r.item_id WHERE i.owner_id = u.id
            ), 0) AS trust_score,
            (SELECT COUNT(*) FROM bookings b
             WHERE b.lender_id = u.id AND b.status = 'completed') AS rentals_completed
     FROM users u WHERE u.id = ?`,
    [req.user.id]
  );
  const user = rows[0];
  if (!user) throw new HttpError(404, "Account was not found.");
  const reviews = await query(
    `SELECT r.rating, r.comment, r.course, r.created_at,
            i.title AS item_title, reviewer.first_name, reviewer.last_name
     FROM reviews r
     JOIN items i ON i.id = r.item_id
     JOIN users reviewer ON reviewer.id = r.reviewer_id
     WHERE i.owner_id = ?
     ORDER BY r.created_at DESC`,
    [req.user.id]
  );
  res.json({
    full_name: [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(" "),
    campus: user.campus,
    department: user.department || "",
    course: user.course || "",
    trust_score: Number(user.trust_score || 0).toFixed(1),
    rentals_completed: Number(user.rentals_completed || 0),
    registration_form_submitted: Boolean(user.registration_form_submitted_at),
    school_id_submitted: Boolean(user.school_id_submitted_at),
    reviews: reviews.map((review) => ({
      reviewer: `${review.first_name} ${review.last_name[0]}.`,
      item_title: review.item_title,
      rating: Number(review.rating),
      comment: review.comment,
      course: review.course,
      created_at: review.created_at
    }))
  });
});

router.get("/lender/overview", requireAuth, requireVerifiedEmail, async (req, res) => {
  const [counts] = await query(
    `SELECT
       (SELECT COUNT(*) FROM items WHERE owner_id = ? AND is_draft = 0) AS total_items,
       (SELECT COUNT(*) FROM bookings WHERE lender_id = ? AND status = 'pending') AS pending_requests,
       (SELECT COUNT(*) FROM bookings WHERE lender_id = ? AND status IN ('ready_for_pickup', 'on_loan')) AS active_rentals,
       (SELECT COUNT(*) FROM bookings WHERE lender_id = ? AND status = 'completed') AS rentals_completed`,
    [req.user.id, req.user.id, req.user.id, req.user.id]
  );
  const [next] = await query(
    `SELECT b.reference_id, b.item_id, b.pickup_date, b.pickup_time, b.meetup_location,
            i.title AS item_title, borrower.first_name, borrower.last_name
     FROM bookings b
     JOIN items i ON i.id = b.item_id
     JOIN users borrower ON borrower.id = b.borrower_id
     WHERE b.lender_id = ? AND b.status IN ('ready_for_pickup', 'on_loan')
     ORDER BY b.pickup_date, b.pickup_time LIMIT 1`,
    [req.user.id]
  );
  const [firstItem] = await query(
    `SELECT title, daily_price, category
     FROM items WHERE owner_id = ? AND is_draft = 0
     ORDER BY created_at DESC LIMIT 1`,
    [req.user.id]
  );
  res.json({
    ...counts,
    next_meetup: next
      ? {
          reference_id: next.reference_id,
          item_id: Number(next.item_id),
          item_title: next.item_title,
          borrower_name: `${next.first_name} ${next.last_name[0]}.`,
          pickup_date: next.pickup_date,
          pickup_time: next.pickup_time,
          meetup_location: next.meetup_location
        }
      : null,
    first_item: firstItem || null
  });
});

function timeAgo(value) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.floor(hours / 24)} day ago`;
}

async function buildLenderNotifications(userId) {
  const bookings = await query(
    `SELECT b.id, b.reference_id, b.status, b.created_at, b.return_date,
            b.return_time, i.title AS item_title, borrower.first_name, borrower.last_name
     FROM bookings b
     JOIN items i ON i.id = b.item_id
     JOIN users borrower ON borrower.id = b.borrower_id
     WHERE b.lender_id = ? AND b.status IN ('pending', 'on_loan')
     ORDER BY b.created_at DESC`,
    [userId]
  );
  const reviews = await query(
    `SELECT r.id, r.created_at, i.title AS item_title, reviewer.first_name, reviewer.last_name
     FROM reviews r
     JOIN items i ON i.id = r.item_id
     JOIN users reviewer ON reviewer.id = r.reviewer_id
     WHERE i.owner_id = ?
     ORDER BY r.created_at DESC`,
    [userId]
  );
  const notifications = bookings.map((booking) => {
    const borrower = `${booking.first_name} ${booking.last_name[0]}.`;
    const pending = booking.status === "pending";
    const key = `booking-${booking.id}-${booking.status}`;
    return {
      id: key,
      type_label: pending ? "New rental request" : "Return reminder",
      time_ago: timeAgo(booking.created_at),
      message: pending
        ? `${borrower} requested your ${booking.item_title}.`
        : `${booking.item_title} is due back on ${booking.return_date} at ${booking.return_time}.`,
      cta_label: pending ? "Review request" : "View on-loan items",
      cta_href: `pages/lender-bookings.html?tab=${pending ? "requests" : "on-loan"}`,
      created_at: booking.created_at
    };
  });
  reviews.forEach((review) => {
    notifications.push({
      id: `review-${review.id}`,
      type_label: "New review",
      time_ago: timeAgo(review.created_at),
      message: `${review.first_name} ${review.last_name[0]}. left feedback on ${review.item_title}.`,
      cta_label: "View reviews",
      cta_href: "pages/lender-profile.html",
      created_at: review.created_at
    });
  });
  notifications.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const reads = await query(
    "SELECT notification_key FROM notification_reads WHERE user_id = ?",
    [userId]
  );
  const readKeys = new Set(reads.map((row) => row.notification_key));
  return notifications.map(({ created_at, ...item }) => ({
    ...item,
    unread: !readKeys.has(item.id)
  }));
}

async function attachReadStatus(userId, notifications) {
  notifications.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const reads = await query(
    "SELECT notification_key FROM notification_reads WHERE user_id = ?",
    [userId]
  );
  const readKeys = new Set(reads.map((row) => row.notification_key));
  return notifications.map(({ created_at, ...item }) => ({
    ...item,
    unread: !readKeys.has(item.id)
  }));
}

async function buildBorrowerNotifications(userId) {
  const bookings = await query(
    `SELECT b.id, b.reference_id, b.status, b.updated_at, b.pickup_date,
            b.pickup_time, b.return_date, b.return_time, b.meetup_location,
            i.title AS item_title, lender.first_name, lender.last_name
     FROM bookings b
     JOIN items i ON i.id = b.item_id
     JOIN users lender ON lender.id = b.lender_id
     WHERE b.borrower_id = ? AND b.status IN ('ready_for_pickup', 'on_loan', 'closed')
     ORDER BY b.updated_at DESC`,
    [userId]
  );
  const notifications = bookings.map((booking) => {
    const lender = `${booking.first_name} ${booking.last_name[0]}.`;
    if (booking.status === "ready_for_pickup") {
      return {
        id: `borrower-${booking.id}-ready_for_pickup`,
        type_label: "Booking approved",
        time_ago: timeAgo(booking.updated_at),
        message: `${lender} approved your request for ${booking.item_title}. Pickup: ${booking.pickup_date} at ${booking.pickup_time} (${booking.meetup_location}).`,
        cta_label: "View pickup details",
        cta_href: "pages/bookings.html?tab=to-pickup",
        created_at: booking.updated_at
      };
    }
    if (booking.status === "on_loan") {
      return {
        id: `borrower-${booking.id}-on_loan`,
        type_label: "Return reminder",
        time_ago: timeAgo(booking.updated_at),
        message: `${booking.item_title} is due back to ${lender} on ${booking.return_date} at ${booking.return_time}.`,
        cta_label: "View active rental",
        cta_href: "pages/bookings.html?tab=to-return",
        created_at: booking.updated_at
      };
    }
    return {
      id: `borrower-${booking.id}-closed`,
      type_label: "Booking update",
      time_ago: timeAgo(booking.updated_at),
      message: `${lender} closed booking ${booking.reference_id} for ${booking.item_title}.`,
      cta_label: "View bookings",
      cta_href: "pages/bookings.html?tab=cancelled",
      created_at: booking.updated_at
    };
  });
  return attachReadStatus(userId, notifications);
}

async function markNotificationRead(userId, notificationId, builder) {
  const notifications = await builder(userId);
  if (!notifications.some((item) => item.id === notificationId)) {
    throw new HttpError(404, "Notification was not found.");
  }
  await query(
    `INSERT IGNORE INTO notification_reads (user_id, notification_key)
     VALUES (?, ?)`,
    [userId, notificationId]
  );
  return { marked_read: true };
}

async function markAllNotificationsRead(userId, builder) {
  const notifications = await builder(userId);
  if (notifications.length) {
    const values = notifications.map((item) => [userId, item.id]);
    await query(
      `INSERT IGNORE INTO notification_reads (user_id, notification_key)
       VALUES ${values.map(() => "(?, ?)").join(", ")}`,
      values.flat()
    );
  }
  return { marked_read: notifications.length };
}

router.get("/notifications", requireAuth, requireVerifiedEmail, async (req, res) => {
  res.json(await buildBorrowerNotifications(req.user.id));
});

router.patch("/notifications/:id/read", requireAuth, requireVerifiedEmail, async (req, res) => {
  const notificationId = requireText(req.params.id, "Notification ID", 100);
  res.json(await markNotificationRead(req.user.id, notificationId, buildBorrowerNotifications));
});

router.patch("/notifications/read-all", requireAuth, requireVerifiedEmail, async (req, res) => {
  res.json(await markAllNotificationsRead(req.user.id, buildBorrowerNotifications));
});

router.get("/lender/notifications", requireAuth, requireVerifiedEmail, async (req, res) => {
  res.json(await buildLenderNotifications(req.user.id));
});

router.patch("/lender/notifications/:id/read", requireAuth, requireVerifiedEmail, async (req, res) => {
  const notificationId = requireText(req.params.id, "Notification ID", 100);
  res.json(await markNotificationRead(req.user.id, notificationId, buildLenderNotifications));
});

router.patch("/lender/notifications/read-all", requireAuth, requireVerifiedEmail, async (req, res) => {
  res.json(await markAllNotificationsRead(req.user.id, buildLenderNotifications));
});

module.exports = router;
