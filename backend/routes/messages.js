const express = require("express");
const { query, transaction } = require("../db");
const { requireAuth, requireVerifiedEmail } = require("../auth");
const { HttpError } = require("../errors");
const { requirePositiveId, requireText } = require("../validation");

const router = express.Router();
const verified = [requireAuth, requireVerifiedEmail];

function timeLabel(value) {
  return new Date(value).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit"
  });
}

async function ensureBorrowerConversation(userId, itemId) {
  const items = await query(
    `SELECT id, owner_id FROM items
     WHERE id = ? AND is_draft = 0 LIMIT 1`,
    [itemId]
  );
  const item = items[0];
  if (!item) throw new HttpError(404, "Item was not found.");
  if (Number(item.owner_id) === Number(userId)) {
    throw new HttpError(400, "You cannot start a conversation with yourself.");
  }
  await query(
    `INSERT INTO conversations (borrower_id, lender_id, item_id)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE updated_at = UTC_TIMESTAMP()`,
    [userId, item.owner_id, item.id]
  );
}

async function listConversations(userId, role) {
  const ownerColumn = role === "lender" ? "c.lender_id" : "c.borrower_id";
  const peerJoin = role === "lender" ? "borrower" : "lender";
  const rows = await query(
    `SELECT c.id, c.item_id, c.updated_at, i.title AS item_title,
            peer.first_name AS peer_first_name, peer.last_name AS peer_last_name,
            (SELECT b.reference_id FROM bookings b
             WHERE b.item_id = c.item_id AND b.borrower_id = c.borrower_id
               AND b.lender_id = c.lender_id
             ORDER BY b.created_at DESC LIMIT 1) AS booking_ref
     FROM conversations c
     JOIN items i ON i.id = c.item_id
     JOIN users peer ON peer.id = c.${role === "lender" ? "borrower_id" : "lender_id"}
     WHERE ${ownerColumn} = ?
     ORDER BY c.updated_at DESC`,
    [userId]
  );
  if (!rows.length) return [];

  const ids = rows.map((row) => Number(row.id));
  const messages = await query(
    `SELECT m.id, m.conversation_id, m.sender_id, m.body, m.created_at,
            u.first_name, u.last_name
     FROM messages m JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id IN (${ids.map(() => "?").join(",")})
     ORDER BY m.created_at`,
    ids
  );
  const grouped = new Map(ids.map((id) => [id, []]));
  messages.forEach((message) => grouped.get(Number(message.conversation_id)).push(message));

  return rows.map((row) => {
    const threadMessages = grouped.get(Number(row.id)).map((message) => {
      const mine = Number(message.sender_id) === Number(userId);
      const senderLabel = mine
        ? "You"
        : `${message.first_name} ${message.last_name[0]}.`;
      return role === "lender"
        ? {
            sender_role: mine ? "lender" : "borrower",
            sender_label: senderLabel,
            text: message.body,
            timestamp: timeLabel(message.created_at)
          }
        : {
            sender: senderLabel,
            type: mine ? "outgoing" : "incoming",
            text: message.body,
            timestamp: timeLabel(message.created_at)
          };
    });
    const peerName = `${row.peer_first_name} ${row.peer_last_name[0]}.`;
    const lastMessage = threadMessages[threadMessages.length - 1];
    if (role === "lender") {
      return {
        id: Number(row.id),
        borrower_name: peerName,
        item_id: Number(row.item_id),
        item_title: row.item_title,
        booking_ref: row.booking_ref || "",
        meetup_time_label: "Campus meetup conversation",
        preview_text: lastMessage?.text || "Start a conversation...",
        messages: threadMessages
      };
    }
    return {
      id: Number(row.id),
      peer_name: peerName,
      role_label: "Lender",
      item_id: Number(row.item_id),
      item_title: row.item_title,
      booking_ref: row.booking_ref || "",
      context_label: "Campus meetup conversation",
      preview_text: lastMessage?.text || "Start a conversation...",
      messages: threadMessages
    };
  });
}

async function sendMessage(conversationId, senderId, role, text) {
  const body = requireText(text, "Message", 4000);
  return transaction(async (connection) => {
    const column = role === "lender" ? "lender_id" : "borrower_id";
    const rows = await connection.query(
      `SELECT id FROM conversations WHERE id = ? AND ${column} = ? LIMIT 1 FOR UPDATE`,
      [conversationId, senderId]
    );
    if (!rows.length) throw new HttpError(404, "Conversation was not found.");
    const result = await connection.query(
      `INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)`,
      [conversationId, senderId, body]
    );
    await connection.query(
      "UPDATE conversations SET updated_at = UTC_TIMESTAMP() WHERE id = ?",
      [conversationId]
    );
    return { id: Number(result.insertId), text: body };
  });
}

router.get("/messages", ...verified, async (req, res) => {
  if (req.query.item) {
    await ensureBorrowerConversation(
      req.user.id,
      requirePositiveId(req.query.item, "item ID")
    );
  }
  res.json(await listConversations(req.user.id, "borrower"));
});

router.post("/messages/:id", ...verified, async (req, res) => {
  const id = requirePositiveId(req.params.id, "conversation ID");
  res.status(201).json(await sendMessage(id, req.user.id, "borrower", req.body?.text));
});

router.get("/lender/conversations", ...verified, async (req, res) => {
  res.json(await listConversations(req.user.id, "lender"));
});

router.post("/lender/conversations/:id/messages", ...verified, async (req, res) => {
  const id = requirePositiveId(req.params.id, "conversation ID");
  res.status(201).json(await sendMessage(id, req.user.id, "lender", req.body?.text));
});

module.exports = router;
