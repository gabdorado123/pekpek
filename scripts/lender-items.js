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

  // 2. Lender listings loaded from the API
  let lenderItems = [];

  const publishedCountHeading = document.getElementById("publishedCountHeading");
  const lenderItemsList = document.getElementById("lenderItemsList");
  const draftsSection = document.getElementById("draftsSection");
  const draftsCountHeading = document.getElementById("draftsCountHeading");
  const lenderDraftsList = document.getElementById("lenderDraftsList");
  const lenderItemsAlert = document.getElementById("lenderItemsAlert");

  const fallbackSvg =
    "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22185%22 height=%22145%22 viewBox=%220 0 185 145%22><rect width=%22185%22 height=%22145%22 fill=%22%23FFFFFF%22/><rect x=%2252%22 y=%2244%22 width=%2280%22 height=%2246%22 rx=%226%22 fill=%22%231E293B%22/><path d=%22M26 67 H52 M132 67 H158%22 stroke=%22%23334155%22 stroke-width=%226%22 stroke-linecap=%22round%22/></svg>";

  function showItemsAlert(message, type) {
    lenderItemsAlert.textContent = message;
    lenderItemsAlert.className = `alert-box ${type}`;
  }

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = String(str ?? "");
    return div.innerHTML;
  }

  function buildItemCardHTML(item) {
    const isAvailable = item.status === "Available";
    const isDraft = Boolean(item.is_draft);
    const badgeClass = isDraft ? "badge-pending" : isAvailable ? "badge-confirmed" : "badge-pending";
    const badgeText = isDraft ? "Draft" : isAvailable ? "Available" : "Unavailable";
    const toggleLabelText = isAvailable ? "Available" : "Paused";

    return `
      <article class="lender-item-card" data-id="${Number(item.id)}">
        <div class="lender-item-thumb">
          <img
            src="${escapeHTML(window.CampusHiramAPI.assetUrl(item.image_url))}"
            alt="${escapeHTML(item.title)}"
            onerror="this.onerror=null; this.src='${fallbackSvg}';"
          />
        </div>

        <div class="lender-item-details">
          <h3 class="lender-item-title">${escapeHTML(item.title)}</h3>
          <p class="lender-item-price">&#8369;${Number(item.daily_price).toFixed(2)} <span>/ day</span></p>
          <p class="lender-item-meta">${escapeHTML(item.category)} &middot; ${escapeHTML(item.campus)}</p>
          <div class="lender-item-badge-row">
            <span class="status-badge ${badgeClass}">${badgeText}</span>
          </div>
        </div>

        <div class="lender-item-actions">
          ${isDraft ? `
            <button type="button" class="btn btn-primary btn-lender-card js-publish-draft" data-id="${Number(item.id)}">
              Publish listing
            </button>
            <a href="pages/lender-edit-item.html?id=${Number(item.id)}" class="btn btn-outline btn-lender-card">
              Edit draft
            </a>
          ` : `
            <a href="pages/lender-edit-item.html?id=${Number(item.id)}" class="btn btn-outline btn-lender-card">
              Edit item
            </a>

            <label class="availability-toggle-control" title="Toggle listing availability">
              <span class="availability-toggle-text ${isAvailable ? "" : "is-paused"}">
                ${toggleLabelText}
              </span>
              <span class="toggle-switch-wrap">
                <input
                  type="checkbox"
                  class="js-toggle-availability"
                  data-id="${Number(item.id)}"
                  aria-label="Toggle availability for ${escapeHTML(item.title)}"
                  ${isAvailable ? "checked" : ""}
                />
                <span class="toggle-slider"></span>
              </span>
            </label>
          `}

          <button type="button" class="btn-link-danger js-delete-item" data-id="${Number(item.id)}">
            ${isDraft ? "Delete draft" : "Delete listing"}
          </button>
        </div>
      </article>
    `;
  }

  function renderLenderItems() {
    const publishedItems = lenderItems.filter((item) => !item.is_draft);
    const draftItems = lenderItems.filter((item) => Boolean(item.is_draft));

    publishedCountHeading.textContent = `Published items (${publishedItems.length})`;

    if (publishedItems.length === 0) {
      lenderItemsList.innerHTML = `
        <div class="empty-state-card">
          You don&rsquo;t have any published items yet. Click <strong>Add new item</strong> above${draftItems.length ? " or publish one of your drafts below" : " to start lending"}.
        </div>
      `;
    } else {
      lenderItemsList.innerHTML = publishedItems.map(buildItemCardHTML).join("");
    }

    if (draftsSection && lenderDraftsList && draftsCountHeading) {
      if (draftItems.length > 0) {
        draftsSection.classList.remove("hidden");
        draftsCountHeading.textContent = `Drafts (${draftItems.length})`;
        lenderDraftsList.innerHTML = draftItems.map(buildItemCardHTML).join("");
      } else {
        draftsSection.classList.add("hidden");
        draftsCountHeading.textContent = "Drafts (0)";
        lenderDraftsList.innerHTML = "";
      }
    }

    // Attach toggle switch listeners
    document.querySelectorAll(".js-toggle-availability").forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        const itemId = Number(checkbox.dataset.id);
        setItemAvailability(itemId, checkbox.checked);
      });
    });

    // Attach publish draft listeners
    document.querySelectorAll(".js-publish-draft").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = Number(btn.dataset.id);
        publishDraftItem(itemId, btn);
      });
    });

    // Attach delete listing listeners
    document.querySelectorAll(".js-delete-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = Number(btn.dataset.id);
        const target = lenderItems.find((i) => Number(i.id) === itemId);
        if (!target) return;
        if (!window.confirm(`Delete "${target.title}" from your listings?`)) return;

        deleteLenderItem(itemId, target);
      });
    });
  }

  async function publishDraftItem(itemId, btn) {
    const target = lenderItems.find((i) => Number(i.id) === itemId);
    if (!target) return;

    btn.disabled = true;
    btn.textContent = "Publishing...";

    try {
      const updated = await window.CampusHiramAPI.request(
        `/lender/items/${itemId}/publish`,
        { method: "PATCH" }
      );
      lenderItems = lenderItems.map((item) =>
        Number(item.id) === itemId ? updated : item
      );
      renderLenderItems();
      showItemsAlert(`"${updated.title}" is now published and visible in campus search.`, "success");
    } catch (error) {
      console.error("Publish draft error:", error);
      showItemsAlert(error.message || "Could not publish draft.", "error");
      btn.disabled = false;
      btn.textContent = "Publish listing";
    }
  }

  async function setItemAvailability(itemId, makeAvailable) {
    const target = lenderItems.find((i) => Number(i.id) === itemId);
    if (!target) return;

    const nextStatus = makeAvailable ? "Available" : "Paused";

    try {
      const updated = await window.CampusHiramAPI.request(
        `/lender/items/${itemId}/status`,
        {
          method: "PATCH",
          body: { status: nextStatus }
        }
      );
      lenderItems = lenderItems.map((item) =>
        Number(item.id) === itemId ? updated : item
      );
    } catch (error) {
      console.error("Availability update error:", error);
      showItemsAlert(error.message || "Could not update availability.", "error");
      renderLenderItems();
      return;
    }
    renderLenderItems();

    showItemsAlert(
      nextStatus === "Available"
        ? `"${target.title}" is now Available in campus search.`
        : `"${target.title}" is now Paused and hidden from campus search.`,
      "success"
    );
  }

  async function deleteLenderItem(itemId, target) {
    try {
      await window.CampusHiramAPI.request(`/lender/items/${itemId}`, {
        method: "DELETE"
      });
      lenderItems = lenderItems.filter((item) => Number(item.id) !== itemId);
      renderLenderItems();
      showItemsAlert(`"${target.title}" was removed from your listings.`, "success");
    } catch (error) {
      console.error("Delete listing error:", error);
      showItemsAlert(error.message || "Could not delete listing.", "error");
    }
  }

  // 3. Load listings from the API
  async function initLenderItems() {
    try {
      lenderItems = await window.CampusHiramAPI.request("/lender/items");
    } catch (error) {
      console.error("Failed to fetch lender items:", error);
      showItemsAlert(error.message || "Could not load your listings.", "error");
    }
    renderLenderItems();
  }

  initLenderItems();
});