document.addEventListener("DOMContentLoaded", () => {
  const navUserBadge = document.getElementById("navUserBadge");
  let currentUserDisplay = "Gabriel D.";

  // 1. Load signed-in user badge if saved in localStorage
  const savedNewUser = localStorage.getItem("campushiram_new_user");
  if (savedNewUser) {
    try {
      const user = JSON.parse(savedNewUser);
      if (user.fullName) {
        const parts = user.fullName.trim().split(" ");
        const firstName = parts[0];
        const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : "";
        currentUserDisplay = `${firstName}${lastInitial}`;
        if (navUserBadge) navUserBadge.textContent = currentUserDisplay;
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
        closeBookingModal();
      }
    });
  }

  // 3. Bookings loaded from the API
  let allBookings = [];
  let activeTab = "to-pickup";
  let selectedBookingForAction = null;
  let selectedRating = 5;

  // DOM References
  const bookingsAlert = document.getElementById("bookingsAlert");
  const bookingsMainView = document.getElementById("bookingsMainView");
  const cancelBookingView = document.getElementById("cancelBookingView");
  const reviewBookingView = document.getElementById("reviewBookingView");

  const bookingsList = document.getElementById("bookingsList");
  const meetupTipBanner = document.getElementById("meetupTipBanner");
  const tabButtons = document.querySelectorAll("#bookingTabs .category-pill");

  const fallbackSvg =
    "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22180%22 height=%22140%22 viewBox=%220 0 180 140%22><rect width=%22180%22 height=%22140%22 fill=%22%23FFFFFF%22/><rect x=%2250%22 y=%2242%22 width=%2280%22 height=%2246%22 rx=%226%22 fill=%22%231E293B%22/><path d=%22M25 65 H50 M130 65 H155%22 stroke=%22%23334155%22 stroke-width=%226%22 stroke-linecap=%22round%22/></svg>";

  function showBookingsAlert(message, type) {
    bookingsAlert.textContent = message;
    bookingsAlert.className = `alert-box ${type}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearBookingsAlert() {
    bookingsAlert.className = "alert-box hidden";
  }

  function escapeHTML(value) {
    const element = document.createElement("div");
    element.textContent = String(value ?? "");
    return element.innerHTML;
  }

  function showView(viewName) {
    bookingsMainView.classList.add("hidden");
    cancelBookingView.classList.add("hidden");
    reviewBookingView.classList.add("hidden");

    if (viewName === "cancel") {
      cancelBookingView.classList.remove("hidden");
    } else if (viewName === "review") {
      reviewBookingView.classList.remove("hidden");
    } else {
      bookingsMainView.classList.remove("hidden");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setActiveTab(status) {
    activeTab = status;
    tabButtons.forEach((t) => {
      const isMatch = t.dataset.status === status;
      t.classList.toggle("active", isMatch);
      t.setAttribute("aria-selected", String(isMatch));
    });

    // Show meetup tips only on active pre-return tabs
    if (meetupTipBanner) {
      const showTips = status === "pending" || status === "to-pickup" || status === "to-return";
      meetupTipBanner.classList.toggle("hidden", !showTips);
    }

    renderBookings();
  }

  function getBadgeClass(tabStatus) {
    switch (tabStatus) {
      case "pending":
        return "badge-pending";
      case "to-pickup":
        return "badge-confirmed";
      case "to-return":
        return "badge-return";
      case "completed":
        return "badge-completed";
      case "cancelled":
        return "badge-cancelled";
      default:
        return "badge-confirmed";
    }
  }

  function updateTabCounts() {
    const statuses = ["pending", "to-pickup", "to-return", "completed", "cancelled"];
    statuses.forEach((st) => {
      const count = allBookings.filter((b) => b.tab_status === st).length;
      const span = document.getElementById(`count-${st}`);
      if (span) {
        span.textContent = count > 0 ? `(${count})` : "";
      }
    });
  }

  function renderBookings() {
    updateTabCounts();

    const filtered = allBookings.filter((b) => b.tab_status === activeTab);

    if (filtered.length === 0) {
      const emptyMessages = {
        pending: "You have no pending booking requests waiting for owner approval.",
        "to-pickup": "You have no confirmed items scheduled for campus pickup right now.",
        "to-return": "You have no active borrowed items due for return.",
        completed: "You haven't completed any rentals yet.",
        cancelled: "You have no cancelled bookings."
      };

      bookingsList.innerHTML = `
        <div class="empty-state-card">
          ${emptyMessages[activeTab] || "No bookings in this category."}
        </div>
      `;
      return;
    }

    bookingsList.innerHTML = filtered
      .map((b) => {
        let secondaryActionHTML = "";

        if (b.tab_status === "pending" || b.tab_status === "to-pickup") {
          secondaryActionHTML = `
            <button type="button" class="btn btn-outline btn-view-item js-cancel-booking" data-ref="${escapeHTML(b.reference_id)}">
              Cancel booking
            </button>
          `;
        } else if (b.tab_status === "completed") {
          secondaryActionHTML = b.reviewed
            ? `<span class="reviewed-tag">&#10003; Review submitted</span>`
            : `<button type="button" class="btn btn-outline btn-view-item js-review-booking" data-ref="${escapeHTML(b.reference_id)}">
                 Leave a review
               </button>`;
        } else if (b.tab_status === "cancelled") {
          secondaryActionHTML = `
            <button
              type="button"
              class="btn btn-outline btn-view-item js-view-peer-profile"
              data-student="${escapeHTML(b.owner_name)}"
              data-viewer="borrower"
            >
              View lender ID
            </button>
          `;
        }

        const reasonNoteHTML =
          b.tab_status === "cancelled" && b.cancel_reason
            ? `<p class="booking-meta-line">Reason: <strong>${escapeHTML(b.cancel_reason)}</strong></p>`
            : "";

        return `
          <article class="booking-card">
            <div class="booking-card-top">
              <span class="booking-ref">Booking #${escapeHTML(b.reference_id)}</span>
              <span class="status-badge ${getBadgeClass(b.tab_status)}">${escapeHTML(b.status_label)}</span>
            </div>

            <div class="booking-card-body">
              <div class="booking-item-thumb">
                <img
                  src="${escapeHTML(window.CampusHiramAPI.assetUrl(b.image_url))}"
                  alt="${escapeHTML(b.item_title)}"
                  onerror="this.onerror=null; this.src='${fallbackSvg}';"
                />
              </div>

              <div class="booking-item-info">
                <h2 class="booking-item-title">${escapeHTML(b.item_title)}</h2>
                <p class="booking-meta-line">Lender: ${escapeHTML(b.owner_name)}</p>
                <p class="booking-meta-line">${escapeHTML(b.date_range)}</p>
                <p class="booking-meta-line">${escapeHTML(b.meetup_location)}</p>
                ${reasonNoteHTML}
                <p class="booking-summary-line">
                  Pickup at ${escapeHTML(b.pickup_time_display)} &middot; Total &#8369;${Number(b.total_amount).toFixed(2)}
                </p>
              </div>

              <div class="booking-card-action">
                <div class="booking-card-actions-group">
                  <button type="button" class="btn btn-primary btn-view-item js-view-booking" data-ref="${escapeHTML(b.reference_id)}">
                    View booking
                  </button>
                  ${secondaryActionHTML}
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    // Attach card button handlers
    document.querySelectorAll(".js-view-booking").forEach((btn) => {
      btn.addEventListener("click", () => {
        const booking = allBookings.find((item) => item.reference_id === btn.dataset.ref);
        if (booking) openBookingModal(booking);
      });
    });

    document.querySelectorAll(".js-cancel-booking").forEach((btn) => {
      btn.addEventListener("click", () => {
        const booking = allBookings.find((item) => item.reference_id === btn.dataset.ref);
        if (booking) openCancelBookingView(booking);
      });
    });

    document.querySelectorAll(".js-review-booking").forEach((btn) => {
      btn.addEventListener("click", () => {
        const booking = allBookings.find((item) => item.reference_id === btn.dataset.ref);
        if (booking) openReviewBookingView(booking);
      });
    });
  }

  // 4. Tab Switching
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      clearBookingsAlert();
      setActiveTab(btn.dataset.status);
    });
  });

  // =====================================
  // 5. CANCEL THIS BOOKING STATE LOGIC
  // =====================================
  const cancelReasonSelect = document.getElementById("cancelReasonSelect");
  const customCancelReasonGroup = document.getElementById("customCancelReasonGroup");
  const customCancelReasonInput = document.getElementById("customCancelReason");
  const cancelBookingForm = document.getElementById("cancelBookingForm");

  function openCancelBookingView(booking) {
    clearBookingsAlert();
    closeBookingModal();
    selectedBookingForAction = booking;

    const ownerFirst = booking.owner_first_name || booking.owner_name.split(" ")[0];
    document.getElementById("cancelSubtitleText").textContent =
      `You’re about to cancel ${booking.item_title}. ${ownerFirst} will be notified and these dates will become available again.`;
    document.getElementById("cancelRefNumber").textContent = booking.reference_id;
    document.getElementById("cancelDatesText").textContent = booking.date_range;

    cancelReasonSelect.value = "Schedule conflict";
    customCancelReasonGroup.classList.add("hidden");
    customCancelReasonInput.value = "";

    showView("cancel");
  }

  cancelReasonSelect.addEventListener("change", () => {
    const isOther = cancelReasonSelect.value === "Other";
    customCancelReasonGroup.classList.toggle("hidden", !isOther);
    if (isOther) customCancelReasonInput.focus();
  });

  document.getElementById("backFromCancelBtn").addEventListener("click", () => {
    showView("main");
  });

  document.getElementById("keepBookingBtn").addEventListener("click", () => {
    showView("main");
  });

  cancelBookingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedBookingForAction) return;

    const reason =
      cancelReasonSelect.value === "Other"
        ? customCancelReasonInput.value.trim() || "Cancelled by borrower"
        : cancelReasonSelect.value;

    const refId = selectedBookingForAction.reference_id;

    try {
      await window.CampusHiramAPI.request(
        `/bookings/${encodeURIComponent(refId)}/cancel`,
        {
          method: "PATCH",
          body: { reason }
        }
      );
      allBookings = await window.CampusHiramAPI.request("/bookings/my");
    } catch (error) {
      console.error("Cancel error:", error);
      showBookingsAlert(error.message || "Unable to cancel booking.", "error");
      return;
    }

    showView("main");
    setActiveTab("cancelled");
    showBookingsAlert(
      `Booking #${refId} has been cancelled. ${selectedBookingForAction.owner_name} has been notified.`,
      "success"
    );
  });

  // =====================================
  // 6. COMPLETED RENTAL REVIEW STATE LOGIC
  // =====================================
  const ratingButtons = document.querySelectorAll("#ratingBoxesRow .rating-box-btn");
  const ratingCaptionText = document.getElementById("ratingCaptionText");
  const completedReviewForm = document.getElementById("completedReviewForm");
  const rentalFeedbackInput = document.getElementById("rentalFeedbackInput");

  const ratingLabels = {
    1: "1 out of 5 · Poor",
    2: "2 out of 5 · Fair",
    3: "3 out of 5 · Good",
    4: "4 out of 5 · Very Good",
    5: "5 out of 5 · Excellent"
  };

  function updateRatingSelection(value) {
    selectedRating = Number(value);
    ratingButtons.forEach((btn) => {
      const isSelected = Number(btn.dataset.rating) === selectedRating;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });
    ratingCaptionText.textContent = ratingLabels[selectedRating] || "5 out of 5 · Excellent";
  }

  ratingButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      updateRatingSelection(btn.dataset.rating);
    });
  });

  function openReviewBookingView(booking) {
    clearBookingsAlert();
    closeBookingModal();
    selectedBookingForAction = booking;

    document.getElementById("reviewItemLenderText").textContent =
      `${booking.item_title} · Lender: ${booking.owner_name}`;
    updateRatingSelection(5);
    rentalFeedbackInput.value = "";

    showView("review");
  }

  document.getElementById("backFromReviewBtn").addEventListener("click", () => {
    showView("main");
    setActiveTab("completed");
  });

  document.getElementById("cancelReviewBtn").addEventListener("click", () => {
    showView("main");
    setActiveTab("completed");
  });

  completedReviewForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedBookingForAction) return;

    const feedback = rentalFeedbackInput.value.trim();
    if (!feedback) {
      showBookingsAlert("Please write your feedback before submitting your review.", "error");
      return;
    }

    const itemId = selectedBookingForAction.item_id;

    try {
      await window.CampusHiramAPI.request(`/items/${itemId}/reviews`, {
        method: "POST",
        body: { rating: selectedRating, course: null, comment: feedback }
      });
      allBookings = await window.CampusHiramAPI.request("/bookings/my");
    } catch (error) {
      console.error("Review submit error:", error);
      showBookingsAlert(error.message || "Could not submit review.", "error");
      return;
    }

    showView("main");
    setActiveTab("completed");
    showBookingsAlert(
      `Thank you! Your ${selectedRating}-star review for ${selectedBookingForAction.item_title} has been submitted.`,
      "success"
    );
  });

  // =====================================
  // 7. View Booking Modal Logic
  // =====================================
  const modalOverlay = document.getElementById("bookingModalOverlay");
  const closeModalBtn = document.getElementById("closeModalBtn");

  function openBookingModal(booking) {
    document.getElementById("modalRefId").textContent = `Booking #${booking.reference_id}`;
    document.getElementById("modalBookingTitle").textContent = booking.item_title;

    const badge = document.getElementById("modalStatusBadge");
    badge.textContent = booking.status_label;
    badge.className = `status-badge ${getBadgeClass(booking.tab_status)}`;

    const detailsBox = document.getElementById("modalDetailsBox");
    detailsBox.innerHTML = `
      <div class="confirm-row">
        <span>Lender</span>
        <strong>${escapeHTML(booking.owner_name)}</strong>
      </div>
      <div class="confirm-row">
        <span>Rental period</span>
        <strong>${escapeHTML(booking.date_range)}</strong>
      </div>
      <div class="confirm-row">
        <span>Pickup time</span>
        <strong>${escapeHTML(booking.pickup_time_display)}</strong>
      </div>
      <div class="confirm-row">
        <span>Campus meetup</span>
        <strong>${escapeHTML(booking.meetup_location)}</strong>
      </div>
      ${
        booking.cancel_reason
          ? `<div class="confirm-row"><span>Cancellation reason</span><strong>${escapeHTML(booking.cancel_reason)}</strong></div>`
          : ""
      }
      <div class="confirm-row">
        <span>Total payable on meetup</span>
        <strong>&#8369;${Number(booking.total_amount).toFixed(2)}</strong>
      </div>
    `;

    const modalActions = document.getElementById("modalActions");
    const msgHref = escapeHTML(`pages/messages.html?to=${encodeURIComponent(booking.owner_name)}&item=${booking.item_id}`);

    let actionHTML = `
      <a href="${msgHref}" class="btn btn-primary">Message lender</a>
      <button
        type="button"
        id="modalViewLenderIdBtn"
        class="btn btn-outline js-view-peer-profile"
        data-student="${escapeHTML(booking.owner_name)}"
        data-viewer="borrower"
      >
        View lender ID
      </button>
    `;

    if (booking.tab_status === "pending" || booking.tab_status === "to-pickup") {
      actionHTML += `<button type="button" id="modalCancelBookingBtn" class="btn btn-danger-outline">Cancel booking</button>`;
    } else if (booking.tab_status === "completed" && !booking.reviewed) {
      actionHTML += `<button type="button" id="modalReviewBookingBtn" class="btn btn-outline">Leave a review</button>`;
    }

    modalActions.innerHTML = actionHTML;

    const modalViewLenderIdBtn = document.getElementById("modalViewLenderIdBtn");
    if (modalViewLenderIdBtn) {
      modalViewLenderIdBtn.addEventListener("click", () => {
        closeBookingModal();
      });
    }

    const modalCancelBtn = document.getElementById("modalCancelBookingBtn");
    if (modalCancelBtn) {
      modalCancelBtn.addEventListener("click", () => {
        openCancelBookingView(booking);
      });
    }

    const modalReviewBtn = document.getElementById("modalReviewBookingBtn");
    if (modalReviewBtn) {
      modalReviewBtn.addEventListener("click", () => {
        openReviewBookingView(booking);
      });
    }

    modalOverlay.classList.remove("hidden");
  }

  function closeBookingModal() {
    if (modalOverlay) modalOverlay.classList.add("hidden");
  }

  if (closeModalBtn) {
    closeModalBtn.addEventListener("click", closeBookingModal);
  }

  if (modalOverlay) {
    modalOverlay.addEventListener("click", (e) => {
      if (e.target === modalOverlay) closeBookingModal();
    });
  }

  // 8. Initialize View (Supports optional ?tab=completed or ?action=cancel&ref=RTU-PS-001)
  async function initBookingsPage() {
    try {
      allBookings = await window.CampusHiramAPI.request("/bookings/my");
    } catch (error) {
      console.error("Failed to fetch bookings:", error);
      showBookingsAlert(error.message || "Could not load bookings.", "error");
      renderBookings();
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const actionParam = params.get("action");
    const refParam = params.get("ref");
    const tabParam = params.get("tab");

    if (actionParam === "cancel" && refParam) {
      const target = allBookings.find((b) => b.reference_id === refParam) || allBookings[0];
      if (target) {
        openCancelBookingView(target);
        return;
      }
    }

    if (actionParam === "review" && refParam) {
      const target =
        allBookings.find((b) => b.reference_id === refParam) ||
        allBookings.find((b) => b.tab_status === "completed");
      if (target) {
        openReviewBookingView(target);
        return;
      }
    }

    setActiveTab(tabParam || "to-pickup");
  }

  initBookingsPage();
});