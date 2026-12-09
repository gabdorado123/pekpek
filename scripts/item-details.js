document.addEventListener("DOMContentLoaded", () => {
  const navUserBadge = document.getElementById("navUserBadge");
  let currentUserDisplay = "Account";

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
        if (navUserBadge) {
          navUserBadge.textContent = currentUserDisplay;
        }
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

  // 3. Read item ID from URL (?id=1) & populate item details
  const params = new URLSearchParams(window.location.search);
  const itemId = params.get("id") || "1";

  let currentItem = null;

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderReviewsSection(item) {
    const combinedReviews = item.reviews || [];
    const totalCount = Number(item.rating_count || 0);
    const weightedAvg = totalCount ? Number(item.average_rating).toFixed(1) : "—";

    document.getElementById("reviewsCountTitle").textContent =
      `Peer reviews (${combinedReviews.length})`;
    document.getElementById("reviewsScore").textContent = `${weightedAvg} / 5`;
    document.getElementById("lenderStats").textContent = totalCount
      ? `${weightedAvg} / 5 · ${totalCount} reviews · ${item.campus}`
      : `No reviews yet · ${item.campus}`;

    const reviewsList = document.getElementById("reviewsList");
    reviewsList.innerHTML = combinedReviews.length
      ? combinedReviews
          .map((rev) => {
            const courseText = rev.course ? ` &middot; ${escapeHTML(rev.course)}` : "";
            const ratingText = rev.rating ? `<span class="review-rating-tag">(${Number(rev.rating).toFixed(1)} / 5)</span>` : "";
            return `
              <div class="review-entry">
                <p class="reviewer-meta">${escapeHTML(rev.reviewer)}${courseText} ${ratingText}</p>
                <p class="review-quote">&ldquo;${escapeHTML(rev.comment)}&rdquo;</p>
              </div>
            `;
          })
          .join("")
      : `<div class="empty-state-card">No peer reviews yet.</div>`;
  }

  function renderItemDetails(item) {
    currentItem = item;
    document.title = `${item.title} | CampusHiram`;
    document.getElementById("itemMeta").textContent = `${item.category} · ${item.campus}`;
    document.getElementById("itemTitle").textContent = item.title;
    document.getElementById("itemPrice").innerHTML = `&#8369;${item.daily_price}`;
    document.getElementById("itemStatus").textContent = item.status;
    document.getElementById("itemReturnNote").textContent = item.return_deadline;
    document.getElementById("lenderName").textContent = `Lent by ${item.owner_name}`;

    const itemImage = document.getElementById("itemImage");
    itemImage.src = window.CampusHiramAPI.assetUrl(item.image_url);
    itemImage.alt = item.title;

    const descContainer = document.getElementById("itemDescriptionList");
    descContainer.innerHTML = item.descriptions
      .map((line) => `<p>${escapeHTML(line)}</p>`)
      .join("");

    renderReviewsSection(item);

    document.getElementById("bookNowBtn").href = `pages/book-item.html?id=${item.id}`;
    document.getElementById("messageLenderBtn").href =
      `pages/messages.html?to=${encodeURIComponent(item.owner_name)}&item=${item.id}`;
  }

  // 4. Handle Review Form Submission
  const reviewForm = document.getElementById("reviewForm");
  const reviewAlert = document.getElementById("reviewAlert");

  function showReviewAlert(message, type) {
    reviewAlert.textContent = message;
    reviewAlert.className = `alert-box ${type}`;
  }

  if (reviewForm) {
    reviewForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      reviewAlert.className = "alert-box hidden";

      const rating = Number(document.getElementById("reviewRating").value);
      const course = document.getElementById("reviewerCourse").value.trim().toUpperCase();
      const comment = document.getElementById("reviewComment").value.trim();

      if (!comment) {
        showReviewAlert("Please write a short comment before posting your review.", "error");
        return;
      }

      try {
        await window.CampusHiramAPI.request(`/items/${itemId}/reviews`, {
          method: "POST",
          body: { rating, course, comment }
        });
        await loadItemDetails();
      } catch (error) {
        console.error("Error submitting review:", error);
        showReviewAlert(error.message || "Could not submit review.", "error");
        return;
      }

      reviewForm.reset();
      showReviewAlert("Thank you! Your review has been posted.", "success");
    });
  }

  async function loadItemDetails() {
    try {
      const item = await window.CampusHiramAPI.request(`/items/${encodeURIComponent(itemId)}`);
      item.rentals_count = Number(item.rating_count || 0);
      item.rating = Number(item.average_rating || 0);
      renderItemDetails(item);
    } catch (error) {
      console.error("Failed to fetch item details:", error);
      document.getElementById("itemTitle").textContent = "Item unavailable";
      document.getElementById("itemDescriptionList").textContent =
        error.message || "This item could not be loaded.";
    }
  }

  loadItemDetails();

  const viewLenderVerifyBtn = document.getElementById("viewLenderVerifyBtn");
  if (viewLenderVerifyBtn) {
    viewLenderVerifyBtn.addEventListener("click", () => {
      const ownerName = currentItem ? currentItem.owner_name : "RTU Student";
      if (typeof window.openPeerVerificationModal === "function") {
        window.openPeerVerificationModal(ownerName, "borrower");
      }
    });
  }
});