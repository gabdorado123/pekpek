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

  // 2. Notifications loaded from the API (supports both borrower & lender pages)
  let notifications = [];

  const lenderNotificationsList = document.getElementById("lenderNotificationsList");
  const borrowerNotificationsList = document.getElementById("notificationsList");
  const listContainer = lenderNotificationsList || borrowerNotificationsList;
  const isLenderView = Boolean(lenderNotificationsList);
  const apiBase = isLenderView ? "/lender/notifications" : "/notifications";
  const markAllReadBtn = document.getElementById("markAllReadBtn");

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderLenderNotifications() {
    if (!listContainer) return;
    if (notifications.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state-card">
          You have no notifications right now.
        </div>
      `;
      return;
    }

    listContainer.innerHTML = notifications
      .map((item) => {
        const isUnread = item.unread;
        return `
          <article class="notification-item-card ${isUnread ? "unread" : ""}">
            <div class="notification-top-row">
              <span class="notification-category">${escapeHTML(item.type_label)}</span>
              <span class="notification-time">${escapeHTML(item.time_ago)}</span>
            </div>

            <p class="notification-message">${escapeHTML(item.message)}</p>

            <div class="notification-actions">
              <a
                href="${escapeHTML(item.cta_href)}"
                class="btn btn-outline btn-notif-action js-lender-notif-link"
                data-id="${escapeHTML(item.id)}"
              >
                ${escapeHTML(item.cta_label)}
              </a>
            </div>
          </article>
        `;
      })
      .join("");

    document.querySelectorAll(".js-lender-notif-link").forEach((link) => {
      link.addEventListener("click", async (event) => {
        event.preventDefault();
        try {
          await window.CampusHiramAPI.request(
            `${apiBase}/${encodeURIComponent(link.dataset.id)}/read`,
            { method: "PATCH" }
          );
          window.location.href = link.href;
        } catch (error) {
          console.error("Failed to mark notification as read:", error);
          alert(error.message || "Could not mark notification as read.");
        }
      });
    });
  }

  if (markAllReadBtn) {
    markAllReadBtn.addEventListener("click", async () => {
      try {
        await window.CampusHiramAPI.request(`${apiBase}/read-all`, {
          method: "PATCH"
        });
        notifications = notifications.map((item) => ({ ...item, unread: false }));
        renderLenderNotifications();
      } catch (error) {
        console.error("Failed to mark lender notifications read:", error);
        alert(error.message || "Could not mark notifications as read.");
      }
    });
  }

  // 3. Load notifications from the API
  async function loadLenderNotifications() {
    if (!listContainer) return;
    try {
      notifications = await window.CampusHiramAPI.request(apiBase);
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
      notifications = [];
      listContainer.innerHTML = `<div class="empty-state-card" role="alert">${escapeHTML(error.message || "Could not load notifications.")}</div>`;
      return;
    }
    renderLenderNotifications();
  }

  loadLenderNotifications();
});