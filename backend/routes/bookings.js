const crypto = require("node:crypto");
const express = require("express");
const { query, transaction } = require("../db");
const { requireAuth, requireRegistrationForm, requireVerifiedEmail } = require("../auth");
const { HttpError } = require("../errors");
const {
  requireDate,
  requirePositiveId,
  requireText,
  requireTime,
  shortName
} = require("../validation");

const router = express.Router();
const verified = [requireAuth, requireVerifiedEmail, requireRegistrationForm];

function displayDate(value, options = {}) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(date);
}

function formatTime(value) {
  const [hours, minutes] = String(value).slice(0, 5).split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function statusDetails(status, returnDate) {
  switch (status) {
    case "ready_for_pickup":
      return { tab_status: "to-pickup", status_label: "Confirmed · Awaiting pickup", lender_tab: "ready-for-pickup" };
    case "on_loan":
      return {
        tab_status: "to-return",
        status_label: `Borrowed · Return due ${displayDate(returnDate, { day: "numeric", month: "long" })}`,
        lender_tab: "on-loan"
      };
    case "completed":
      return { tab_status: "completed", status_label: "Completed · Returned on time", lender_tab: "completed" };
    case "closed":
      return { tab_status: "cancelled", status_label: "Closed · Issue recorded", lender_tab: "closed" };
    case "cancelled":
      return { tab_status: "cancelled", status_label: "Cancelled by borrower", lender_tab: "closed" };
    default:
      return { tab_status: "pending", status_label: "Pending · Awaiting owner approval", lender_tab: "requests" };
  }
}

function mapBorrowerBooking(row) {
  const status = statusDetails(row.status, row.return_date);
  return {
    reference_id: row.reference_id,
    item_id: Number(row.item_id),
    item_title: row.item_title,
    owner_name: shortName({ first_name: row.lender_first_name, last_name: row.lender_last_name }),
    owner_first_name: row.lender_first_name,
    borrower_name: shortName({ first_name: row.borrower_first_name, last_name: row.borrower_last_name }),
    pickup_date: String(row.pickup_date).slice(0, 10),
    pickup_time: String(row.pickup_time).slice(0, 5),
    return_date: String(row.return_date).slice(0, 10),
    return_time: String(row.return_time).slice(0, 5),
    date_range: `${displayDate(row.pickup_date, { day: "numeric" })}–${displayDate(row.return_date, { day: "numeric", month: "long", year: "numeric" })}`,
    pickup_time_display: formatTime(row.pickup_time),
    meetup_location: row.meetup_location,
    days: Number(row.days),
    daily_rate: Number(row.daily_price),
    total_amount: Number(row.total_amount),
    image_url: row.image_url || "/assets/loq-charger.png",
    reviewed: Boolean(row.review_id),
    cancel_reason: row.cancel_reason,
    ...status
  };
}

function mapLenderBooking(row) {
  const status = statusDetails(row.status, row.return_date);
  const issue = row.issue_id
    ? {
        type: row.issue_type,
        details: row.issue_details,
        reported_at: row.issue_created_at
      }
    : null;
  return {
    ...mapBorrowerBooking(row),
    borrower_name: shortName({ first_name: row.borrower_first_name, last_name: row.borrower_last_name }),
    borrower_first_name: row.borrower_first_name,
    lender_tab: status.lender_tab,
    status_label: status.status_label,
    return_date_full: displayDate(row.return_date, { day: "numeric", month: "long", year: "numeric" }),
    return_due_short: displayDate(row.return_date, { day: "numeric", month: "long" }),
    schedule_line: `${displayDate(row.pickup_date, { day: "numeric", month: "long", year: "numeric" })} · Pickup ${formatTime(row.pickup_time)}; return ${formatTime(row.return_time)}`,
    issue_record: issue
  };
}

const bookingSelect = `
  SELECT b.*, i.title AS item_title, i.daily_price, i.image_url,
         borrower.first_name AS borrower_first_name, borrower.last_name AS borrower_last_name,
         lender.first_name AS lender_first_name, lender.last_name AS lender_last_name,
         rv.id AS review_id, bi.id AS issue_id, bi.issue_type, bi.details AS issue_details,
         bi.created_at AS issue_created_at
  FROM bookings b
  JOIN items i ON i.id = b.item_id
  JOIN users borrower ON borrower.id = b.borrower_id
  JOIN users lender ON lender.id = b.lender_id
  LEFT JOIN reviews rv ON rv.booking_id = b.id AND rv.reviewer_id = b.borrower_id
  LEFT JOIN booking_issues bi ON bi.booking_id = b.id
`;

function referenceId() {
  return `CH-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

function toUtcMilliseconds(date, time) {
  const campusLocal = Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
  return campusLocal - 8 * 60 * 60 * 1000;
}

router.post("/bookings", ...verified, async (req, res) => {
  const itemId = requirePositiveId(req.body?.item_id, "item ID");
  const pickupDate = requireDate(req.body?.pickup_date, "Pickup date");
  const pickupTime = requireTime(req.body?.pickup_time, "Pickup time");
  const returnDate = requireDate(req.body?.return_date, "Return date");
  const returnTime = requireTime(req.body?.return_time, "Return time");
  const meetupLocation = requireText(req.body?.meetup_location, "Meetup location", 255);
  const start = toUtcMilliseconds(pickupDate, pickupTime);
  const end = toUtcMilliseconds(returnDate, returnTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new HttpError(400, "Return date and time must be later than pickup.");
  }
  if (start < Date.now()) throw new HttpError(400, "Pickup must be scheduled in the future.");
  const days = Math.max(1, Math.ceil((end - start) / 86400000));
  const reference = referenceId();

  const result = await transaction(async (connection) => {
    const items = await connection.query(
      `SELECT id, owner_id, daily_price, status, is_draft
       FROM items WHERE id = ? LIMIT 1 FOR UPDATE`,
      [itemId]
    );
    const item = items[0];
    if (!item || item.is_draft || item.status !== "Available") {
      throw new HttpError(404, "This item is not available for booking.");
    }
    if (Number(item.owner_id) === Number(req.user.id)) {
      throw new HttpError(400, "You cannot book your own listing.");
    }
    const conflicts = await connection.query(
      `SELECT id FROM bookings
       WHERE item_id = ?
         AND status IN ('pending', 'ready_for_pickup', 'on_loan')
         AND pickup_date <= ? AND return_date >= ?
       LIMIT 1 FOR UPDATE`,
      [itemId, returnDate, pickupDate]
    );
    if (conflicts.length) throw new HttpError(409, "This item is already requested for those dates.");

    const inserted = await connection.query(
      `INSERT INTO bookings
        (reference_id, item_id, borrower_id, lender_id, pickup_date, pickup_time,
         return_date, return_time, days, total_amount, meetup_location)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reference,
        itemId,
        req.user.id,
        item.owner_id,
        pickupDate,
        pickupTime,
        returnDate,
        returnTime,
        days,
        Number(item.daily_price) * days,
        meetupLocation
      ]
    );
    await connection.query(
      `INSERT INTO conversations (borrower_id, lender_id, item_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE updated_at = UTC_TIMESTAMP()`,
      [req.user.id, item.owner_id, itemId]
    );
    return { id: Number(inserted.insertId), reference_id: reference };
  });

  const rows = await query(`${bookingSelect} WHERE b.id = ? LIMIT 1`, [result.id]);
  res.status(201).json(mapBorrowerBooking(rows[0]));
});

router.get("/bookings/my", ...verified, async (req, res) => {
  const rows = await query(
    `${bookingSelect}
     WHERE b.borrower_id = ?
     ORDER BY b.created_at DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapBorrowerBooking));
});

router.patch("/bookings/:reference/cancel", ...verified, async (req, res) => {
  const reason = requireText(req.body?.reason, "Cancellation reason", 255);
  const result = await query(
    `UPDATE bookings
     SET status = 'cancelled', cancel_reason = ?
     WHERE reference_id = ? AND borrower_id = ?
       AND status IN ('pending', 'ready_for_pickup')`,
    [reason, req.params.reference, req.user.id]
  );
  if (!result.affectedRows) throw new HttpError(409, "This booking can no longer be cancelled.");
  res.json({ reference_id: req.params.reference, status: "cancelled" });
});

router.get("/lender/bookings", ...verified, async (req, res) => {
  const rows = await query(
    `${bookingSelect}
     WHERE b.lender_id = ?
     ORDER BY b.created_at DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapLenderBooking));
});

router.patch("/lender/bookings/:reference/status", ...verified, async (req, res) => {
  const nextStatus = {
    "ready-for-pickup": "ready_for_pickup",
    "on-loan": "on_loan",
    completed: "completed",
    closed: "closed"
  }[req.body?.status];
  if (!nextStatus) throw new HttpError(400, "Choose a valid booking status.");

  const updated = await transaction(async (connection) => {
    const rows = await connection.query(
      `SELECT b.id, b.reference_id, b.item_id, b.borrower_id, b.lender_id,
              b.pickup_date, b.pickup_time, b.meetup_location, b.status,
              i.title AS item_title
       FROM bookings b
       JOIN items i ON i.id = b.item_id
       WHERE b.reference_id = ? AND b.lender_id = ? LIMIT 1 FOR UPDATE`,
      [req.params.reference, req.user.id]
    );
    const booking = rows[0];
    if (!booking) throw new HttpError(404, "Booking was not found.");
    const allowed = {
      pending: ["ready_for_pickup", "closed"],
      ready_for_pickup: ["on_loan", "closed"],
      on_loan: ["completed", "closed"]
    };
    if (!(allowed[booking.status] || []).includes(nextStatus)) {
      throw new HttpError(409, "This booking cannot make that status transition.");
    }
    await connection.query("UPDATE bookings SET status = ? WHERE id = ?", [nextStatus, booking.id]);

    if (nextStatus === "ready_for_pickup") {
      await connection.query(
        `INSERT INTO conversations (borrower_id, lender_id, item_id)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE updated_at = UTC_TIMESTAMP()`,
        [booking.borrower_id, booking.lender_id, booking.item_id]
      );
      const convs = await connection.query(
        `SELECT id FROM conversations
         WHERE borrower_id = ? AND lender_id = ? AND item_id = ? LIMIT 1`,
        [booking.borrower_id, booking.lender_id, booking.item_id]
      );
      if (convs.length) {
        const autoMessage = `Booking approved (${booking.reference_id}) for ${booking.item_title}. Pickup is scheduled on ${booking.pickup_date} at ${booking.pickup_time} (${booking.meetup_location}).`;
        await connection.query(
          `INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)`,
          [convs[0].id, req.user.id, autoMessage]
        );
      }
    }

    return Number(booking.id);
  });
  const rows = await query(`${bookingSelect} WHERE b.id = ? LIMIT 1`, [updated]);
  res.json(mapLenderBooking(rows[0]));
});

router.post("/lender/bookings/:reference/issue", ...verified, async (req, res) => {
  const issueType = requireText(req.body?.type, "Issue type", 80);
  const details = requireText(req.body?.details, "Issue details", 2000);
  const issue = await transaction(async (connection) => {
    const rows = await connection.query(
      `SELECT id, status FROM bookings
       WHERE reference_id = ? AND lender_id = ? LIMIT 1 FOR UPDATE`,
      [req.params.reference, req.user.id]
    );
    const booking = rows[0];
    if (!booking) throw new HttpError(404, "Booking was not found.");
    if (booking.status !== "on_loan") {
      throw new HttpError(409, "Return issues can only be reported while an item is on loan.");
    }
    const inserted = await connection.query(
      `INSERT INTO booking_issues (booking_id, reported_by, issue_type, details)
       VALUES (?, ?, ?, ?)`,
      [booking.id, req.user.id, issueType, details]
    );
    await connection.query("UPDATE bookings SET status = 'closed' WHERE id = ?", [booking.id]);
    return Number(inserted.insertId);
  });
  res.status(201).json({ id: issue, reference_id: req.params.reference, type: issueType, details });
});

module.exports = router;
