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
        closeLenderBookingModal();
      }
    });
  }

  // 2. Lending bookings loaded from the API
  let allLendingBookings = [];
  let activeTab = "requests";
  let activeInspectionBooking = null;

  // DOM References
  const lendingMainView = document.getElementById("lendingMainView");
  const returnCheckView = document.getElementById("returnCheckView");
  const reportIssueView = document.getElementById("reportIssueView");

  const lendingTabSubtitle = document.getElementById("lendingTabSubtitle");
  const lenderBookingsAlert = document.getElementById("lenderBookingsAlert");
  const lenderBookingsList = document.getElementById("lenderBookingsList");
  const lendingContextTitle = document.getElementById("lendingContextTitle");
  const lendingContextDesc = document.getElementById("lendingContextDesc");
  const tabButtons = document.querySelectorAll("#lendingBookingTabs .category-pill");

  const fallbackSvg =
    "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22185%22 height=%22145%22 viewBox=%220 0 185 145%22><rect width=%22185%22 height=%22145%22 fill=%22%23FFFFFF%22/><rect x=%2252%22 y=%2244%22 width=%2280%22 height=%2246%22 rx=%226%22 fill=%22%231E293B%22/><path d=%22M26 67 H52 M132 67 H158%22 stroke=%22%23334155%22 stroke-width=%226%22 stroke-linecap=%22round%22/></svg>";

  const tabMetaCopy = {
    requests: {
      subtitle: "Review the borrower, dates, and meetup before approving.",
      tipTitle: "Before you approve",
      tipDesc:
        "Confirm that the item is available for all requested days. The borrower can collect it only after your approval."
    },
    "ready-for-pickup": {
      subtitle: "Approved rentals that are ready for a campus handover.",
      tipTitle: "At the meetup",
      tipDesc:
        "Show that the item works, and agree on its condition before handing it over."
    },
    "on-loan": {
      subtitle: "Track items currently with a borrower and arrange their return.",
      tipTitle: "Return reminder",
      tipDesc:
        "Meet the borrower at the agreed campus location on the return date. Inspect the item and accessories together before marking the rental complete."
    },
    completed: {
      subtitle: "Completed rentals that have been inspected and returned on campus.",
      tipTitle: "Rental completed",
      tipDesc:
        "Your item is marked available again for other RTU students to borrow."
    },
    closed: {
      subtitle: "Declined, cancelled, or issue-flagged requests stay here for reference.",
      tipTitle: "This request is closed",
      tipDesc:
        "No pickup is scheduled. If an issue was recorded, coordinate directly with the borrower in Messages."
    }
  };

  function showLendingAlert(message, type) {
    lenderBookingsAlert.textContent = message;
    lenderBookingsAlert.className = `alert-box ${type}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearLendingAlert() {
    lenderBookingsAlert.className = "alert-box hidden";
  }

  function escapeHTML(value) {
    const element = document.createElement("div");
    element.textContent = String(value ?? "");
    return element.innerHTML;
  }

  function showLendingSubView(viewName) {
    lendingMainView.classList.add("hidden");
    returnCheckView.classList.add("hidden");
    reportIssueView.classList.add("hidden");

    if (viewName === "return-check") {
      returnCheckView.classList.remove("hidden");
    } else if (viewName === "report-issue") {
      reportIssueView.classList.remove("hidden");
    } else {
      lendingMainView.classList.remove("hidden");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getBadgeClass(lenderTab) {
    switch (lenderTab) {
      case "requests":
        return "badge-pending";
      case "ready-for-pickup":
        return "badge-confirmed";
      case "on-loan":
        return "badge-return";
      case "completed":
        return "badge-completed";
      case "closed":
        return "badge-cancelled";
      default:
        return "badge-pending";
    }
  }

  function updateTabCounts() {
    const tabs = ["requests", "ready-for-pickup", "on-loan", "completed", "closed"];
    tabs.forEach((t) => {
      const count = allLendingBookings.filter((b) => b.lender_tab === t).length;
      const el = document.getElementById(`lender-count-${t}`);
      if (el) el.textContent = count > 0 ? `(${count})` : "";
    });
  }

  // 3. Render Booking Cards (Only "View booking" button on the card)
  function renderLendingBookings() {
    updateTabCounts();

    const copy = tabMetaCopy[activeTab] || tabMetaCopy.requests;
    lendingTabSubtitle.textContent = copy.subtitle;
    lendingContextTitle.textContent = copy.tipTitle;
    lendingContextDesc.textContent = copy.tipDesc;

    const filtered = allLendingBookings.filter((b) => b.lender_tab === activeTab);

    if (filtered.length === 0) {
      const emptyTexts = {
        requests: "No incoming rental requests waiting for your reply.",
        "ready-for-pickup": "No approved rentals waiting for campus handover.",
        "on-loan": "None of your items are currently out on loan.",
        completed: "No completed rentals yet.",
        closed: "No declined or closed requests."
      };

      lenderBookingsList.innerHTML = `
        <div class="empty-state-card">
          ${emptyTexts[activeTab] || "No bookings in this tab."}
        </div>
      `;
      return;
    }

    lenderBookingsList.innerHTML = filtered
      .map((b) => {
        const issueNoteHTML = b.issue_record
          ? `<div class="issue-recorded-note">
               <strong>Issue recorded (${escapeHTML(b.issue_record.type)}):</strong> ${escapeHTML(b.issue_record.details)}
             </div>`
          : "";

        return `
          <article class="booking-card">
            <div class="booking-card-top">
              <span class="booking-ref">Booking #${escapeHTML(b.reference_id)}</span>
              <span class="status-badge ${getBadgeClass(b.lender_tab)}">${escapeHTML(b.status_label)}</span>
            </div>

            <div class="lending-booking-body">
              <div class="lending-item-thumb">
                <img
                  src="${escapeHTML(window.CampusHiramAPI.assetUrl(b.image_url))}"
                  alt="${escapeHTML(b.item_title)}"
                  onerror="this.onerror=null; this.src='${fallbackSvg}';"
                />
              </div>

              <div class="lending-item-info">
                <h2 class="lending-item-title">${escapeHTML(b.item_title)}</h2>
                <p class="lending-meta-line">Borrower: ${escapeHTML(b.borrower_name)} &middot; RTU account</p>
                <p class="lending-meta-line">${escapeHTML(b.schedule_line)}</p>
                <p class="lending-meta-line">${escapeHTML(b.meetup_location)}</p>
                <p class="lending-price-line">
                  &#8369;${Number(b.daily_rate).toFixed(2)} / day &times; ${Number(b.days)} ${b.days === 1 ? "day" : "days"} &middot; Total &#8369;${Number(b.total_amount).toFixed(2)}
                </p>
                ${issueNoteHTML}
              </div>

              <div class="lending-actions-stack">
                <button
                  type="button"
                  class="btn btn-primary btn-lending-action js-open-lender-booking"
                  data-ref="${escapeHTML(b.reference_id)}"
                >
                  View booking
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    document.querySelectorAll(".js-open-lender-booking").forEach((btn) => {
      btn.addEventListener("click", () => {
        const booking = allLendingBookings.find(
          (item) => item.reference_id === btn.dataset.ref
        );
        if (booking) openLenderBookingModal(booking);
      });
    });
  }

  // 4. Lender Booking Details & Actions Pop-Up Modal
  const lenderModalOverlay = document.getElementById("lenderBookingModalOverlay");
  const closeLenderModalBtn = document.getElementById("closeLenderModalBtn");

  function openLenderBookingModal(booking) {
    document.getElementById("lenderModalRefId").textContent = `Booking #${booking.reference_id}`;
    document.getElementById("lenderModalBookingTitle").textContent = booking.item_title;

    const badge = document.getElementById("lenderModalStatusBadge");
    badge.textContent = booking.status_label;
    badge.className = `status-badge ${getBadgeClass(booking.lender_tab)}`;

    const detailsBox = document.getElementById("lenderModalDetailsBox");
    detailsBox.innerHTML = `
      <div class="confirm-row">
        <span>Borrower</span>
        <strong>${escapeHTML(booking.borrower_name)} (RTU account)</strong>
      </div>
      <div class="confirm-row">
        <span>Schedule</span>
        <strong>${escapeHTML(booking.schedule_line)}</strong>
      </div>
      <div class="confirm-row">
        <span>Campus meetup</span>
        <strong>${escapeHTML(booking.meetup_location)}</strong>
      </div>
      ${
        booking.issue_record
          ? `<div class="confirm-row"><span>Recorded issue</span><strong>${escapeHTML(booking.issue_record.type)}</strong></div>`
          : ""
      }
      <div class="confirm-row">
        <span>Total payable on meetup</span>
        <strong>&#8369;${Number(booking.daily_rate).toFixed(2)} &times; ${Number(booking.days)} ${booking.days === 1 ? "day" : "days"} = &#8369;${Number(booking.total_amount).toFixed(2)}</strong>
      </div>
    `;

    const msgHref = escapeHTML(`pages/lender-messages.html?to=${encodeURIComponent(booking.borrower_name)}&item=${booking.item_id}`);
    const firstName = booking.borrower_first_name || booking.borrower_name.split(" ")[0];
    const modalActions = document.getElementById("lenderModalActions");

    let primaryActionsHTML = "";
    if (booking.lender_tab === "requests") {
      primaryActionsHTML = `
        <button type="button" id="modalApproveReqBtn" class="btn btn-primary">
          Approve request
        </button>
        <button type="button" id="modalDeclineReqBtn" class="btn btn-outline">
          Decline request
        </button>
      `;
    } else if (booking.lender_tab === "ready-for-pickup") {
      primaryActionsHTML = `
        <button type="button" id="modalConfirmHandoverBtn" class="btn btn-primary">
          Confirm handover
        </button>
      `;
    } else if (booking.lender_tab === "on-loan") {
      primaryActionsHTML = `
        <button type="button" id="modalCheckReturnBtn" class="btn btn-primary">
          Check returned item
        </button>
      `;
    } else {
      primaryActionsHTML = `
        <a href="pages/lender-items.html" class="btn btn-primary">
          Back to my items
        </a>
      `;
    }

    modalActions.innerHTML = `
      ${primaryActionsHTML}
      <button
        type="button"
        id="modalViewBorrowerIdBtn"
        class="btn btn-outline js-view-peer-profile"
        data-student="${escapeHTML(booking.borrower_name)}"
        data-viewer="lender"
      >
        View borrower ID
      </button>
      <a href="${msgHref}" class="btn btn-outline">
        Message ${firstName}
      </a>
    `;

    // Wire up modal buttons
    const approveBtn = document.getElementById("modalApproveReqBtn");
    if (approveBtn) {
      approveBtn.addEventListener("click", () => {
        closeLenderBookingModal();
        transitionBooking(
          booking.reference_id,
          "ready-for-pickup",
          `Booking #${booking.reference_id} approved! Moved to Ready for pickup.`
        );
      });
    }

    const declineBtn = document.getElementById("modalDeclineReqBtn");
    if (declineBtn) {
      declineBtn.addEventListener("click", () => {
        closeLenderBookingModal();
        transitionBooking(
          booking.reference_id,
          "closed",
          `Request #${booking.reference_id} has been declined and moved to Closed.`
        );
      });
    }

    const handoverBtn = document.getElementById("modalConfirmHandoverBtn");
    if (handoverBtn) {
      handoverBtn.addEventListener("click", () => {
        closeLenderBookingModal();
        transitionBooking(
          booking.reference_id,
          "on-loan",
          `Handover confirmed for #${booking.reference_id}! Rental is now On loan.`
        );
      });
    }

    const checkReturnBtn = document.getElementById("modalCheckReturnBtn");
    if (checkReturnBtn) {
      checkReturnBtn.addEventListener("click", () => {
        closeLenderBookingModal();
        openReturnCheckView(booking);
      });
    }

    const viewBorrowerIdBtn = document.getElementById("modalViewBorrowerIdBtn");
    if (viewBorrowerIdBtn) {
      viewBorrowerIdBtn.addEventListener("click", () => {
        closeLenderBookingModal();
      });
    }

    lenderModalOverlay.classList.remove("hidden");
  }

  function closeLenderBookingModal() {
    if (lenderModalOverlay) lenderModalOverlay.classList.add("hidden");
  }

  if (closeLenderModalBtn) {
    closeLenderModalBtn.addEventListener("click", closeLenderBookingModal);
  }

  if (lenderModalOverlay) {
    lenderModalOverlay.addEventListener("click", (e) => {
      if (e.target === lenderModalOverlay) closeLenderBookingModal();
    });
  }

  // 5. Booking State Transitions
  async function transitionBooking(refId, nextLenderTab, alertMsg) {
    const target = allLendingBookings.find((b) => b.reference_id === refId);
    if (!target) return;

    try {
      await window.CampusHiramAPI.request(
        `/lender/bookings/${encodeURIComponent(refId)}/status`,
        { method: "PATCH", body: { status: nextLenderTab } }
      );
      allLendingBookings = await window.CampusHiramAPI.request("/lender/bookings");
    } catch (error) {
      console.error("Booking transition error:", error);
      showLendingAlert(error.message || "Could not update booking status.", "error");
      return;
    }

    showLendingSubView("main");
    setActiveTab(nextLenderTab);
    showLendingAlert(alertMsg, "success");
  }

  // 6. Check Returned Item State Logic
  function openReturnCheckView(booking) {
    clearLendingAlert();
    activeInspectionBooking = booking;

    document.getElementById("returnCheckMeta").textContent =
      `Booking #${booking.reference_id} · ${booking.borrower_name} · ${booking.return_date_full || "24 April 2026"}`;
    document.getElementById("returnCheckItemTitle").textContent = booking.item_title;

    showLendingSubView("return-check");
  }

  document.getElementById("confirmGoodConditionBtn").addEventListener("click", () => {
    if (!activeInspectionBooking) return;
    const ref = activeInspectionBooking.reference_id;
    transitionBooking(
      ref,
      "completed",
      `Return verified for #${ref}! ${activeInspectionBooking.item_title} is marked Completed.`
    );
  });

  document.getElementById("openReportIssueBtn").addEventListener("click", () => {
    if (!activeInspectionBooking) return;
    openReportIssueView(activeInspectionBooking);
  });

  document.getElementById("backToOnLoanBtn").addEventListener("click", () => {
    clearLendingAlert();
    showLendingSubView("main");
    setActiveTab("on-loan");
  });

  // 7. Report A Return Issue State Logic
  const issueTypeSelect = document.getElementById("issueTypeSelect");
  const issueDetailsInput = document.getElementById("issueDetailsInput");
  const reportReturnIssueForm = document.getElementById("reportReturnIssueForm");

  function openReportIssueView(booking) {
    clearLendingAlert();
    activeInspectionBooking = booking;

    document.getElementById("reportIssueItemBorrower").textContent =
      `${booking.item_title} · Borrower: ${booking.borrower_name}`;
    issueTypeSelect.value = "Damaged item";
    issueDetailsInput.value = "";

    showLendingSubView("report-issue");
  }

  document.getElementById("backToReturnCheckBtn").addEventListener("click", () => {
    if (activeInspectionBooking) {
      openReturnCheckView(activeInspectionBooking);
    } else {
      showLendingSubView("main");
    }
  });

  reportReturnIssueForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeInspectionBooking) return;

    const issueType = issueTypeSelect.value;
    const details = issueDetailsInput.value.trim();

    if (!details) {
      showLendingAlert("Please describe what changed before recording the issue.", "error");
      return;
    }

    const ref = activeInspectionBooking.reference_id;
    try {
      await window.CampusHiramAPI.request(
        `/lender/bookings/${encodeURIComponent(ref)}/issue`,
        {
          method: "POST",
          body: { type: issueType, details }
        }
      );
      allLendingBookings = await window.CampusHiramAPI.request("/lender/bookings");
    } catch (error) {
      console.error("Report issue error:", error);
      showLendingAlert(error.message || "Could not record return issue.", "error");
      return;
    }
    showLendingSubView("main");
    setActiveTab("closed");
    showLendingAlert(
      `Return issue recorded for Booking #${ref}. Contact ${activeInspectionBooking.borrower_name} in Messages to resolve.`,
      "success"
    );
  });

  // 8. Tab Switching
  function setActiveTab(tabKey) {
    activeTab = tabKey;
    tabButtons.forEach((btn) => {
      const isMatch = btn.dataset.tab === tabKey;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });
    renderLendingBookings();
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      clearLendingAlert();
      setActiveTab(btn.dataset.tab);
    });
  });

  // 9. Initialize
  async function initLendingBookings() {
    try {
      allLendingBookings = await window.CampusHiramAPI.request("/lender/bookings");
    } catch (error) {
      console.error("Failed to fetch lending bookings:", error);
      showLendingAlert(error.message || "Could not load lending bookings.", "error");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const actionParam = params.get("action");
    const refParam = params.get("ref") || "RTU-PS-001";
    const initialTab = params.get("tab") || "requests";

    if (actionParam === "check-return") {
      const target = allLendingBookings.find((b) => b.reference_id === refParam) || allLendingBookings[0];
      if (target) {
        openReturnCheckView(target);
        return;
      }
    }

    if (actionParam === "report-issue") {
      const target = allLendingBookings.find((b) => b.reference_id === refParam) || allLendingBookings[0];
      if (target) {
        openReportIssueView(target);
        return;
      }
    }

    const validTabs = ["requests", "ready-for-pickup", "on-loan", "completed", "closed"];
    setActiveTab(validTabs.includes(initialTab) ? initialTab : "requests");
  }

  initLendingBookings();
});