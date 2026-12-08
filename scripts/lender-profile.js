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

  // 2. Sync Lender Identity & Shared Verification Status from localStorage
  try {
    const lenderProfile = JSON.parse(
      localStorage.getItem("campushiram_lender_profile") || "null"
    );
    if (lenderProfile && lenderProfile.fullName) {
      const nameEl = document.getElementById("lenderFullName");
      const campusEl = document.getElementById("lenderCampus");
      const navBadgeEl = document.getElementById("navLenderBadge");
      if (nameEl) nameEl.textContent = lenderProfile.fullName;
      if (campusEl && lenderProfile.campus) campusEl.textContent = lenderProfile.campus;
      if (navBadgeEl) {
        const parts = lenderProfile.fullName.trim().split(" ");
        const first = parts[0];
        const lastInit = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : "";
        navBadgeEl.textContent = `${first}${lastInit}`;
      }
    }

    const savedReg = JSON.parse(
      localStorage.getItem("campushiram_reg_form_status") || "null"
    );
    if (savedReg && savedReg.submitted && savedReg.fileName) {
      document.getElementById("lenderRegStatusText").textContent =
        `Submitted (${savedReg.fileName})`;
    }
  } catch (err) {
    console.error("Failed to read shared verification status:", err);
  }

  // 3. Received Reviews Drawer
  const toggleReviewsBtn = document.getElementById("toggleReviewsBtn");
  const receivedReviewsDrawer = document.getElementById("receivedReviewsDrawer");
  const receivedReviewsList = document.getElementById("receivedReviewsList");
  let receivedReviews = [];

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderReceivedReviews() {
    receivedReviewsList.innerHTML = receivedReviews
      .map(
        (rev) => `
        <div class="received-review-card">
          <div class="received-review-top">
            <div>
              <strong>${escapeHTML(rev.reviewer)}</strong>
              <span class="review-item-tag">&middot; ${escapeHTML(rev.item_title)}</span>
            </div>
            <span class="review-rating-pill">${rev.rating} / 5</span>
          </div>
          <p class="received-review-comment">${escapeHTML(rev.comment)}</p>
        </div>
      `
      )
      .join("");
  }

  if (toggleReviewsBtn && receivedReviewsDrawer) {
    toggleReviewsBtn.addEventListener("click", () => {
      const isHidden = receivedReviewsDrawer.classList.toggle("hidden");
      toggleReviewsBtn.textContent = isHidden
        ? "View received reviews"
        : "Hide received reviews";
      if (!isHidden) {
        renderReceivedReviews();
      }
    });
  }

  // 4. Log Out Handler
  const lenderLogoutBtn = document.getElementById("lenderLogoutBtn");
  if (lenderLogoutBtn) {
    lenderLogoutBtn.addEventListener("click", () => {
      window.CampusHiramAPI.clearSession();
      window.location.href = "pages/login.html";
    });
  }

  // 5. Load lender data from the API
  async function loadLenderProfile() {
    try {
      const data = await window.CampusHiramAPI.request("/lender/profile");
      document.getElementById("lenderFullName").textContent = data.full_name;
      const roleLabelEl = document.getElementById("lenderRoleLabel");
      if (roleLabelEl) {
        const academic = [data.course, data.department].filter(Boolean).join(" · ");
        roleLabelEl.textContent = academic || "RTU student";
      }
      document.getElementById("lenderCampus").textContent = data.campus;
      document.getElementById("lenderTrustScore").textContent = `${data.trust_score} / 5`;
      document.getElementById("lenderRentalsCount").textContent = data.rentals_completed;
      const registrationSubmitted = Boolean(data.registration_form_submitted);
      const registrationStatus = registrationSubmitted ? "Submitted" : "Not submitted";
      document.getElementById("lenderRegStatusText").textContent = registrationStatus;
      const registrationBadge = document.getElementById("lenderRegBadge");
      registrationBadge.textContent = registrationStatus;
      registrationBadge.className = registrationSubmitted
        ? "status-badge badge-confirmed"
        : "status-badge badge-pending";
      document.getElementById("lenderRegDesc").textContent = registrationSubmitted
        ? "Your registration form has been received; it has not been manually reviewed."
        : "No registration form submission is on record.";
      receivedReviews = data.reviews || [];
      const navBadgeEl = document.getElementById("navLenderBadge");
      if (navBadgeEl && data.full_name) {
        const parts = data.full_name.trim().split(/\s+/);
        navBadgeEl.textContent = `${parts[0]}${parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : ""}`;
      }
      if (receivedReviewsDrawer && !receivedReviewsDrawer.classList.contains("hidden")) {
        renderReceivedReviews();
      }
    } catch (error) {
      console.error("Failed to fetch lender profile:", error);
    }
  }

  loadLenderProfile();
});