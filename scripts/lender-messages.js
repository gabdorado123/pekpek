document.addEventListener("DOMContentLoaded", () => {
  // 1. Help Popover Toggle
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

  // 2. Conversations loaded from the API
  let conversations = [];

  // Check if navigated from another lender page with ?to=BorrowerName&item=ID
  const params = new URLSearchParams(window.location.search);
  const queryBorrower = params.get("to");
  const queryItemId = params.get("item");
  let activeConvId = null;

  // DOM Elements
  const conversationsList = document.getElementById("conversationsList");
  const chatBorrowerName = document.getElementById("chatBorrowerName");
  const chatItemContext = document.getElementById("chatItemContext");
  const chatMeetupTime = document.getElementById("chatMeetupTime");
  const viewBookingLink = document.getElementById("viewBookingLink");
  const chatMessagesStream = document.getElementById("chatMessagesStream");
  const chatComposerForm = document.getElementById("chatComposerForm");
  const messageInput = document.getElementById("messageInput");

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderSidebar() {
    if (!conversations.length) {
      conversationsList.innerHTML = `<div class="empty-state-card">No conversations yet.</div>`;
      return;
    }
    conversationsList.innerHTML = conversations
      .map((conv) => {
        const isActive = conv.id === activeConvId;
        return `
          <button
            type="button"
            class="conversation-card ${isActive ? "active" : ""}"
            data-id="${conv.id}"
          >
            <span class="conv-name">${escapeHTML(conv.borrower_name)}</span>
            <span class="conv-item">${escapeHTML(conv.item_title)}</span>
            <span class="conv-preview">${escapeHTML(conv.preview_text)}</span>
          </button>
        `;
      })
      .join("");

    document.querySelectorAll(".conversation-card").forEach((card) => {
      card.addEventListener("click", () => {
        activeConvId = card.dataset.id;
        renderSidebar();
        renderActiveThread();
      });
    });
  }

  function renderActiveThread() {
    const lenderChatHeader = document.getElementById("lenderChatHeader");
    const activeConv =
      conversations.find((c) => c.id === activeConvId) || conversations[0];
    if (!activeConv) {
      if (lenderChatHeader) lenderChatHeader.classList.add("hidden");
      if (chatComposerForm) chatComposerForm.classList.add("hidden");
      chatBorrowerName.textContent = "";
      chatItemContext.textContent = "";
      chatMeetupTime.textContent = "";
      chatMessagesStream.innerHTML = `<div class="empty-state-card">No conversations yet. Borrower messages will appear here.</div>`;
      return;
    }

    if (lenderChatHeader) lenderChatHeader.classList.remove("hidden");
    if (chatComposerForm) chatComposerForm.classList.remove("hidden");
    chatBorrowerName.textContent = activeConv.borrower_name;
    chatItemContext.textContent = `Borrower · ${activeConv.item_title}`;
    chatMeetupTime.textContent = activeConv.meetup_time_label;
    viewBookingLink.href = "pages/lender-bookings.html";

    if (activeConv.messages.length === 0) {
      chatMessagesStream.innerHTML = `
        <div class="empty-state-card">
          Send a message to ${escapeHTML(activeConv.borrower_name)} to confirm your campus meetup location and time.
        </div>
      `;
      return;
    }

    chatMessagesStream.innerHTML = activeConv.messages
      .map((msg) => {
        const isSentByLender = msg.sender_role === "lender";
        const bubbleClass = isSentByLender ? "sent" : "received";
        const senderTitle = isSentByLender ? "You" : activeConv.borrower_name;

        return `
          <div class="message-bubble ${bubbleClass}">
            <span class="bubble-sender">${escapeHTML(senderTitle)}</span>
            <p>${escapeHTML(msg.text)}</p>
          </div>
        `;
      })
      .join("");

    chatMessagesStream.scrollTop = chatMessagesStream.scrollHeight;
  }

  // 3. Send Message Handler (Syncs to both Lender & Borrower Chat Stores)
  chatComposerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rawText = messageInput.value.trim();
    if (!rawText) return;

    const activeConv = conversations.find((c) => c.id === activeConvId);
    if (!activeConv) return;

    const now = new Date();
    const formattedTime = now.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });

    const newMsg = {
      sender_role: "lender",
      sender_label: "You",
      text: rawText,
      timestamp: formattedTime
    };

    try {
      await window.CampusHiramAPI.request(
        `/lender/conversations/${activeConv.id}/messages`,
        {
        method: "POST",
          body: { text: rawText }
        }
      );
    } catch (error) {
      console.error("Message send error:", error);
      alert(error.message || "Failed to send message.");
      return;
      }

    activeConv.messages.push(newMsg);
    activeConv.preview_text = rawText;

    messageInput.value = "";
    renderSidebar();
    renderActiveThread();
  });

  // 4. Load conversations from the API
  async function initMessages() {
    try {
      conversations = await window.CampusHiramAPI.request("/lender/conversations");
      const target = queryBorrower
        ? conversations.find((conv) =>
            conv.borrower_name.toLowerCase() === queryBorrower.toLowerCase() &&
            (!queryItemId || Number(conv.item_id) === Number(queryItemId))
          )
        : null;
      activeConvId = (target || conversations[0])?.id || null;
    } catch (error) {
      console.error("Failed to fetch lender conversations:", error);
      const lenderChatHeader = document.getElementById("lenderChatHeader");
      if (lenderChatHeader) lenderChatHeader.classList.add("hidden");
      if (chatComposerForm) chatComposerForm.classList.add("hidden");
      conversationsList.innerHTML = `<div class="empty-state-card">No conversations yet.</div>`;
      chatMessagesStream.innerHTML =
        `<div class="empty-state-card" role="alert">${escapeHTML(error.message || "Could not load messages.")}</div>`;
      return;
    }

    renderSidebar();
    renderActiveThread();
  }

  initMessages();
});