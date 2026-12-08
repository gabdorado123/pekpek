document.addEventListener("DOMContentLoaded", () => {
  const navUserBadge = document.getElementById("navUserBadge");

  // 1. Load signed-in user badge if saved in localStorage
  const savedNewUser = localStorage.getItem("campushiram_new_user");
  if (savedNewUser) {
    try {
      const user = JSON.parse(savedNewUser);
      if (user.fullName && navUserBadge) {
        const parts = user.fullName.trim().split(" ");
        const firstName = parts[0];
        const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : "";
        navUserBadge.textContent = `${firstName}${lastInitial}`;
      }
    } catch (err) {
      console.error("Could not parse user profile:", err);
    }
  }

  // 2. Help Popover Toggle
  const helpBtn = document.getElementById("helpBtn");
  const helpPopover = document.getElementById("helpPopover");
  const closeHelpBtn = document.getElementById("closeHelpBtn");

  if (helpBtn && helpPopover) {
    helpBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isHidden = helpPopover.classList.toggle("hidden");
      helpBtn.setAttribute("aria-expanded", String(!isHidden));
    });

    if (closeHelpBtn) {
      closeHelpBtn.addEventListener("click", () => {
        helpPopover.classList.add("hidden");
        helpBtn.setAttribute("aria-expanded", "false");
      });
    }

    document.addEventListener("click", (e) => {
      if (!helpPopover.contains(e.target) && e.target !== helpBtn) {
        helpPopover.classList.add("hidden");
        helpBtn.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        helpPopover.classList.add("hidden");
        helpBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  // 3. Load conversations for the selected item
  const params = new URLSearchParams(window.location.search);
  const targetPeer = params.get("to");
  const targetItemId = params.get("item");
  let threads = [];
  let activeThreadId = null;

  // DOM References
  const conversationsList = document.getElementById("conversationsList");
  const chatHeader = document.getElementById("chatHeader");
  const chatPeerName = document.getElementById("chatPeerName");
  const chatPeerMeta = document.getElementById("chatPeerMeta");
  const chatViewBookingBtn = document.getElementById("chatViewBookingBtn");
  const chatMessagesArea = document.getElementById("chatMessagesArea");
  const chatInputForm = document.getElementById("chatInputForm");
  const chatMessageInput = document.getElementById("chatMessageInput");

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderConversationsSidebar() {
    if (!threads.length) {
      conversationsList.innerHTML = `<div class="empty-state-card">No conversations yet.</div>`;
      return;
    }
    conversationsList.innerHTML = threads
      .map((thread) => {
        const isActive = thread.id === activeThreadId;
        return `
          <button
            type="button"
            class="thread-item ${isActive ? "active" : ""}"
            data-thread-id="${thread.id}"
            aria-pressed="${isActive}"
          >
            <span class="thread-peer-name">${escapeHTML(thread.peer_name)}</span>
            <span class="thread-item-title">${escapeHTML(thread.item_title)}</span>
            <span class="thread-last-msg">${escapeHTML(thread.preview_text)}</span>
          </button>
        `;
      })
      .join("");

    document.querySelectorAll(".thread-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeThreadId = btn.dataset.threadId;
        renderConversationsSidebar();
        renderActiveChat();
      });
    });
  }

  function renderActiveChat() {
    const current = threads.find((t) => t.id === activeThreadId) || threads[0];
    if (!current) {
      if (chatHeader) chatHeader.classList.add("hidden");
      if (chatInputForm) chatInputForm.classList.add("hidden");
      chatPeerName.textContent = "";
      chatPeerMeta.textContent = "";
      chatMessagesArea.innerHTML = `<div class="empty-state-card">No conversations yet. Start a conversation from an item listing.</div>`;
      return;
    }

    if (chatHeader) chatHeader.classList.remove("hidden");
    if (chatInputForm) chatInputForm.classList.remove("hidden");
    chatPeerName.textContent = current.peer_name;
    chatPeerMeta.textContent = `${current.role_label} · ${current.item_title}`;
    chatViewBookingBtn.href = "pages/bookings.html";

    const messagesHTML = current.messages
      .map(
        (msg) => `
        <div class="msg-bubble-row ${msg.type === "outgoing" ? "outgoing" : "incoming"}">
          <div class="msg-bubble">
            <span class="msg-sender-label">${escapeHTML(msg.sender)}</span>
            <p>${escapeHTML(msg.text)}</p>
          </div>
        </div>
      `
      )
      .join("");

    chatMessagesArea.innerHTML = `
      <p class="chat-timestamp-label">${escapeHTML(current.context_label)}</p>
      ${messagesHTML}
    `;

    chatMessagesArea.scrollTop = chatMessagesArea.scrollHeight;
  }

  // 4. Send Message Handler
  chatInputForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = chatMessageInput.value.trim();
    if (!text) return;

    const current = threads.find((t) => t.id === activeThreadId);
    if (!current) return;

    const newMsg = {
      sender: "You",
      type: "outgoing",
      text
    };

    try {
      await window.CampusHiramAPI.request(`/messages/${current.id}`, {
        method: "POST",
        body: { text }
      });
    } catch (error) {
      console.error("Server error sending message:", error);
      alert(error.message || "Could not send message.");
      return;
    }

    current.messages.push(newMsg);
    current.preview_text = text;
    chatMessageInput.value = "";
    renderConversationsSidebar();
    renderActiveChat();
  });

  // 5. Load conversations from the API
  async function initMessages() {
    try {
      const query = targetItemId
        ? `?item=${encodeURIComponent(targetItemId)}`
        : "";
      threads = await window.CampusHiramAPI.request(`/messages${query}`);
      const target = targetPeer
        ? threads.find((thread) => thread.peer_name.toLowerCase() === targetPeer.toLowerCase())
        : null;
      activeThreadId = (target || threads[0])?.id || null;
    } catch (error) {
      console.error("Error fetching conversations:", error);
      if (chatHeader) chatHeader.classList.add("hidden");
      if (chatInputForm) chatInputForm.classList.add("hidden");
      conversationsList.innerHTML = `<div class="empty-state-card">No conversations yet.</div>`;
      chatMessagesArea.innerHTML =
        `<div class="empty-state-card" role="alert">${escapeHTML(error.message || "Could not load messages.")}</div>`;
      return;
    }

    renderConversationsSidebar();
    renderActiveChat();
  }

  initMessages();
});