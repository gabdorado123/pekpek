const express = require("express");
const { query, transaction } = require("../db");
const { requireAuth, requireRegistrationForm, requireVerifiedEmail } = require("../auth");
const { HttpError } = require("../errors");
const { requireCampus, requirePositiveId, requireText } = require("../validation");
const { itemPhotoUpload, saveItemPhoto } = require("../uploads");

const router = express.Router();
const verified = [requireAuth, requireVerifiedEmail, requireRegistrationForm];

function mapItem(row) {
  const ownerName = [row.first_name, row.last_name ? `${row.last_name[0]}.` : ""]
    .filter(Boolean)
    .join(" ");
  const average = Number(row.average_rating || 0);
  const ratingCount = Number(row.rating_count || 0);
  return {
    id: Number(row.id),
    title: row.title,
    daily_price: Number(row.daily_price),
    owner_name: ownerName,
    owner_first_name: row.first_name,
    campus: row.campus,
    category: row.category,
    status: row.status,
    is_draft: Boolean(row.is_draft),
    description: row.description,
    descriptions: row.description.split(/\r?\n/).filter(Boolean),
    return_deadline: "Coordinate the return time with the lender.",
    image_url: row.image_url || "/assets/loq-charger.png",
    rating: ratingCount ? `${average.toFixed(1)}/5` : "No reviews",
    average_rating: average,
    rating_count: ratingCount
  };
}

const itemSelect = `
  SELECT i.*, u.first_name, u.last_name,
         COALESCE(r.average_rating, 0) AS average_rating,
         COALESCE(r.rating_count, 0) AS rating_count
  FROM items i
  JOIN users u ON u.id = i.owner_id
  LEFT JOIN (
    SELECT item_id, AVG(rating) AS average_rating, COUNT(*) AS rating_count
    FROM reviews GROUP BY item_id
  ) r ON r.item_id = i.id
`;

function parseItemFields(body, { creating = false } = {}) {
  const title = requireText(body.title, "Item title", 160);
  const category = requireText(body.category || "Uncategorized", "Category", 100);
  const campus = requireCampus(body.campus);
  const description = requireText(
    body.description || (body.is_draft === "true" ? "Draft listing." : ""),
    "Description",
    5000
  );
  const price = Number(body.daily_price ?? 0);
  if (!Number.isFinite(price) || price < 0 || price > 1000000) {
    throw new HttpError(400, "Enter a valid daily rental price.");
  }
  const isDraft = body.is_draft === true || body.is_draft === "true";
  if (!isDraft && price <= 0) throw new HttpError(400, "Published listings need a positive daily price.");
  if (!creating && body.status !== undefined && !["Available", "Paused"].includes(body.status)) {
    throw new HttpError(400, "Item status must be Available or Paused.");
  }
  return {
    title,
    dailyPrice: price,
    category,
    campus,
    description,
    isDraft,
    status: body.status === "Paused" || isDraft ? "Paused" : "Available"
  };
}

async function findItem(id, ownerId = null) {
  const rows = await query(
    `${itemSelect} WHERE i.id = ? ${ownerId ? "AND i.owner_id = ?" : ""} LIMIT 1`,
    ownerId ? [id, ownerId] : [id]
  );
  return rows[0] || null;
}

router.get("/items", async (req, res) => {
  const filters = ["i.status = 'Available'", "i.is_draft = 0"];
  const values = [];
  if (req.query.campus && req.query.campus !== "all") {
    filters.push("i.campus = ?");
    values.push(String(req.query.campus));
  }
  if (req.query.category && req.query.category !== "all") {
    filters.push("i.category = ?");
    values.push(String(req.query.category));
  }
  if (req.query.q) {
    filters.push("(i.title LIKE ? OR i.description LIKE ? OR i.category LIKE ?)");
    const search = `%${String(req.query.q).slice(0, 100)}%`;
    values.push(search, search, search);
  }
  const rows = await query(`${itemSelect} WHERE ${filters.join(" AND ")} ORDER BY i.created_at DESC`, values);
  res.json(rows.map(mapItem));
});

router.get("/items/:id", async (req, res) => {
  const id = requirePositiveId(req.params.id, "item ID");
  const row = await findItem(id);
  if (!row || row.is_draft) throw new HttpError(404, "Item was not found.");
  const reviews = await query(
    `SELECT r.rating, r.course, r.comment, r.created_at,
            u.first_name, u.last_name
     FROM reviews r JOIN users u ON u.id = r.reviewer_id
     WHERE r.item_id = ? ORDER BY r.created_at DESC`,
    [id]
  );
  const item = mapItem(row);
  item.reviews = reviews.map((review) => ({
    reviewer: [review.first_name, review.last_name ? `${review.last_name[0]}.` : ""]
      .filter(Boolean)
      .join(" "),
    course: review.course,
    rating: Number(review.rating),
    comment: review.comment,
    created_at: review.created_at
  }));
  res.json(item);
});

router.post("/items/:id/reviews", ...verified, async (req, res) => {
  const itemId = requirePositiveId(req.params.id, "item ID");
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpError(400, "Rating must be a whole number from 1 to 5.");
  }
  const comment = requireText(req.body?.comment, "Review comment", 2000);
  const course = requireText(req.body?.course, "Course", 100, { optional: true });

  const review = await transaction(async (connection) => {
    const eligible = await connection.query(
      `SELECT b.id FROM bookings b
       LEFT JOIN reviews r ON r.booking_id = b.id AND r.reviewer_id = b.borrower_id
       WHERE b.item_id = ? AND b.borrower_id = ? AND b.status = 'completed'
         AND r.id IS NULL
       ORDER BY b.updated_at DESC LIMIT 1 FOR UPDATE`,
      [itemId, req.user.id]
    );
    if (!eligible.length) {
      throw new HttpError(403, "A completed booking is required before reviewing this item.");
    }
    const result = await connection.query(
      `INSERT INTO reviews (booking_id, item_id, reviewer_id, rating, course, comment)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [eligible[0].id, itemId, req.user.id, rating, course, comment]
    );
    return { id: Number(result.insertId), rating, course, comment };
  });
  res.status(201).json(review);
});

router.get("/lender/items", ...verified, async (req, res) => {
  const rows = await query(
    `${itemSelect} WHERE i.owner_id = ? ORDER BY i.created_at DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapItem));
});

router.get("/lender/items/:id", ...verified, async (req, res) => {
  const id = requirePositiveId(req.params.id, "item ID");
  const row = await findItem(id, req.user.id);
  if (!row) throw new HttpError(404, "Item was not found.");
  res.json(mapItem(row));
});

router.post(
  "/lender/items",
  ...verified,
  itemPhotoUpload.single("photo"),
  async (req, res) => {
    const fields = parseItemFields(req.body, { creating: true });
    const imageUrl = await saveItemPhoto(req.file);
    const result = await query(
      `INSERT INTO items
        (owner_id, title, daily_price, category, campus, description, image_url, status, is_draft)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        fields.title,
        fields.dailyPrice,
        fields.category,
        fields.campus,
        fields.description,
        imageUrl,
        fields.status,
        fields.isDraft
      ]
    );
    const row = await findItem(Number(result.insertId), req.user.id);
    res.status(201).json(mapItem(row));
  }
);

router.put(
  "/lender/items/:id",
  ...verified,
  itemPhotoUpload.single("photo"),
  async (req, res) => {
    const id = requirePositiveId(req.params.id, "item ID");
    const fields = parseItemFields(req.body);
    const existing = await findItem(id, req.user.id);
    if (!existing) throw new HttpError(404, "Item was not found.");
    const imageUrl = (await saveItemPhoto(req.file)) || existing.image_url;
    const status = fields.isDraft
      ? "Paused"
      : req.body.status === undefined
        ? existing.status
        : fields.status;
    await query(
      `UPDATE items
       SET title = ?, daily_price = ?, category = ?, campus = ?, description = ?,
           image_url = ?, status = ?, is_draft = ?
       WHERE id = ? AND owner_id = ?`,
      [
        fields.title,
        fields.dailyPrice,
        fields.category,
        fields.campus,
        fields.description,
        imageUrl,
        status,
        fields.isDraft,
        id,
        req.user.id
      ]
    );
    res.json(mapItem(await findItem(id, req.user.id)));
  }
);

router.patch("/lender/items/:id/status", ...verified, async (req, res) => {
  const id = requirePositiveId(req.params.id, "item ID");
  const status = req.body?.status;
  if (!["Available", "Paused"].includes(status)) {
    throw new HttpError(400, "Item status must be Available or Paused.");
  }
  const result = await query(
    `UPDATE items SET status = ? WHERE id = ? AND owner_id = ? AND is_draft = 0`,
    [status, id, req.user.id]
  );
  if (!result.affectedRows) throw new HttpError(404, "Published item was not found.");
  res.json(mapItem(await findItem(id, req.user.id)));
});

router.patch("/lender/items/:id/publish", ...verified, async (req, res) => {
  const id = requirePositiveId(req.params.id, "item ID");
  const existing = await findItem(id, req.user.id);
  if (!existing) throw new HttpError(404, "Draft listing was not found.");
  if (!existing.title || !existing.description || Number(existing.daily_price) <= 0) {
    throw new HttpError(400, "Edit this draft to complete its title, daily price, and description before publishing.");
  }
  await query(
    `UPDATE items SET is_draft = 0, status = 'Available' WHERE id = ? AND owner_id = ?`,
    [id, req.user.id]
  );
  res.json(mapItem(await findItem(id, req.user.id)));
});

router.delete("/lender/items/:id", ...verified, async (req, res) => {
  const id = requirePositiveId(req.params.id, "item ID");
  await transaction(async (connection) => {
    const items = await connection.query(
      "SELECT id FROM items WHERE id = ? AND owner_id = ? LIMIT 1 FOR UPDATE",
      [id, req.user.id]
    );
    if (!items.length) throw new HttpError(404, "Item was not found.");
    const bookings = await connection.query(
      "SELECT id FROM bookings WHERE item_id = ? LIMIT 1",
      [id]
    );
    if (bookings.length) {
      throw new HttpError(409, "Listings with booking history cannot be deleted; pause them instead.");
    }
    await connection.query("DELETE FROM items WHERE id = ? AND owner_id = ?", [id, req.user.id]);
  });
  res.status(204).end();
});

module.exports = router;
