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

  let catalogItems = [];

  // DOM References
  const searchInput = document.getElementById("searchInput");
  const campusFilter = document.getElementById("campusFilter");
  const categoryPills = document.querySelectorAll("#categoryPills .category-pill");
  const itemsListEl = document.getElementById("itemsList");
  const resultsSummaryEl = document.getElementById("resultsSummary");

  let activeCategory = "all";

  const fallbackSvg =
    "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22220%22 height=%22160%22 viewBox=%220 0 220 160%22><rect width=%22220%22 height=%22160%22 fill=%22%23FFFFFF%22/><rect x=%2265%22 y=%2246%22 width=%2290%22 height=%2252%22 rx=%226%22 fill=%22%231E293B%22/><path d=%22M35 72 H65 M155 72 H185%22 stroke=%22%23334155%22 stroke-width=%226%22 stroke-linecap=%22round%22/></svg>";

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function renderCatalog() {
    const query = (searchInput?.value || "").trim().toLowerCase();
    const selectedCampus = campusFilter?.value || "all";

    const filtered = catalogItems.filter((item) => {
      const matchesCategory =
        activeCategory === "all" || item.category === activeCategory;
      const matchesCampus =
        selectedCampus === "all" || item.campus === selectedCampus;
      const matchesQuery =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        (item.owner_name || "").toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);

      return matchesCategory && matchesCampus && matchesQuery;
    });

    if (resultsSummaryEl) {
      resultsSummaryEl.textContent = `Showing ${filtered.length} available ${
        filtered.length === 1 ? "item" : "items"
      }`;
    }

    if (!itemsListEl) return;

    if (filtered.length === 0) {
      itemsListEl.innerHTML = `
        <div class="empty-state-card">
          No available items match your search or filters right now. Try switching campuses or clearing your search.
        </div>
      `;
      return;
    }

    itemsListEl.innerHTML = filtered
      .map(
        (item) => `
        <article class="listing-card">
          <div class="listing-image-wrap">
            <img
              src="${item.image_url}"
              alt="${escapeHTML(item.title)}"
              onerror="this.onerror=null; this.src='${fallbackSvg}';"
            />
          </div>

          <div class="listing-content">
            <div class="listing-top-row">
              <h2 class="listing-title">${escapeHTML(item.title)}</h2>
              <div class="listing-price">&#8369;${Number(item.daily_price).toFixed(0)} <span>/ day</span></div>
            </div>

            <p class="listing-meta">
              Owner: ${escapeHTML(item.owner_name)} (${escapeHTML(item.rating)}) &middot; ${escapeHTML(item.campus)} &middot; ${escapeHTML(item.category)}
            </p>

            <p class="listing-desc">${escapeHTML(item.description)}</p>

            <div class="listing-actions">
              <a href="pages/item-details.html?id=${item.id}" class="btn btn-primary btn-view-details">
                View details
              </a>
            </div>
          </div>
        </article>
      `
      )
      .join("");
  }

  if (searchInput) {
    searchInput.addEventListener("input", renderCatalog);
  }

  if (campusFilter) {
    campusFilter.addEventListener("change", renderCatalog);
  }

  categoryPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      categoryPills.forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      activeCategory = pill.dataset.category || "all";
      renderCatalog();
    });
  });

  // 3. Load listings from the API
  async function initExplore() {
    try {
      catalogItems = await window.CampusHiramAPI.request("/items");
    } catch (error) {
      console.error("Failed to load catalog items:", error);
      itemsListEl.innerHTML = `
        <div class="empty-state-card" role="alert">
          ${escapeHTML(error.message || "Could not load available items.")}
        </div>
      `;
      return;
    }
    renderCatalog();
  }

  initExplore();
});