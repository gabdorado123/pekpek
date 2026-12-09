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

  // 2. Load overview data from the API
  async function loadLenderOverview() {
    try {
      const data = await window.CampusHiramAPI.request("/lender/overview");
      const count = Number(data.pending_requests || 0);
      document.getElementById("pendingRequestTitle").textContent =
        count ? `${count} ${count === 1 ? "request needs" : "requests need"} your reply` : "No pending requests";
      document.getElementById("pendingRequestDesc").textContent = count
        ? "Review your lending requests to confirm or decline them."
        : "New requests will appear here.";
      const reviewBtn = document.getElementById("reviewRequestBtn");
      if (reviewBtn) reviewBtn.classList.toggle("hidden", count === 0);

      const next = data.next_meetup;
      document.getElementById("meetupItemBorrower").textContent = next
        ? `${next.item_title} · ${next.borrower_name}`
        : "No upcoming meetups";
      document.getElementById("meetupSchedule").textContent = next
        ? `${next.pickup_date} · ${next.pickup_time}`
        : "";
      document.getElementById("meetupVenue").textContent = next
        ? next.meetup_location
        : "Confirmed pickups and returns will appear here.";
      document.getElementById("meetupNote").textContent = next
        ? "Coordinate exact campus meetup details in Messages."
        : "";
      const messageButton = document.getElementById("messageBorrowerBtn");
      if (messageButton) {
        if (next) {
          messageButton.classList.remove("hidden");
          messageButton.textContent = `Message ${next.borrower_name.split(" ")[0]}`;
          messageButton.href =
            `pages/lender-messages.html?to=${encodeURIComponent(next.borrower_name)}&item=${next.item_id}`;
        } else {
          messageButton.classList.add("hidden");
        }
      }

      const firstItem = data.first_item;
      document.getElementById("yourItemsHeadline").textContent = firstItem
        ? `${data.total_items} published ${Number(data.total_items) === 1 ? "item" : "items"} · ${firstItem.title}`
        : "No published items yet";
      document.getElementById("yourItemsMeta").textContent = firstItem
        ? `₱${Number(firstItem.daily_price).toFixed(2)} per day · ${firstItem.category}`
        : "Add an item to start lending.";
    } catch (error) {
      console.error("Error loading lender overview:", error);
      document.getElementById("pendingRequestDesc").textContent =
        error.message || "Could not load lender overview.";
    }
  }

  loadLenderOverview();
});