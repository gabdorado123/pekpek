// nav-drawer.js — Left-side categorized burger navigation drawer for CampusHiram
document.addEventListener("DOMContentLoaded", () => {
  const navContainer = document.querySelector(".navbar .nav-container");
  const brandEl = navContainer?.querySelector(".brand");
  if (!navContainer || !brandEl) return;

  const currentFile =
    window.location.pathname.split("/").pop().toLowerCase() || "explore.html";
  const isLenderPage = currentFile.startsWith("lender-");

  // 1. Clean up top bar (remove horizontal center links & redundant Lender view button)
  const oldCenterLinks = navContainer.querySelector(".app-nav-links");
  if (oldCenterLinks) oldCenterLinks.remove();

  navContainer.querySelectorAll(".btn-role-switch").forEach((el) => {
    if (el.getAttribute("href") === "pages/lender-overview.html") {
      el.remove();
    }
  });

  // 2. Wrap brand + burger button together on the left side
  const leftGroup = document.createElement("div");
  leftGroup.className = "nav-left-group";

  const burgerBtn = document.createElement("button");
  burgerBtn.type = "button";
  burgerBtn.id = "campusBurgerBtn";
  burgerBtn.className = "burger-menu-btn";
  burgerBtn.setAttribute("aria-label", "Open navigation menu");
  burgerBtn.setAttribute("aria-expanded", "false");
  burgerBtn.setAttribute("aria-controls", "campusNavDrawer");
  burgerBtn.innerHTML = `
    <span class="burger-line"></span>
    <span class="burger-line"></span>
    <span class="burger-line"></span>
  `;

  navContainer.insertBefore(leftGroup, brandEl);
  leftGroup.appendChild(burgerBtn);
  leftGroup.appendChild(brandEl);

  // 3. Resolve signed-in display name & lender activation state
  const LENDER_ACTIVE_KEY = "campushiram_lender_active";

  function isLenderActivated() {
    return getBorrowerAccountInfo().docsVerified;
  }

  function getBorrowerAccountInfo() {
    let user = {};
    try {
      user = JSON.parse(localStorage.getItem("campushiram_new_user") || "null") || {};
    } catch {
      user = {};
    }

    let regStatus = null;
    try {
      regStatus = JSON.parse(localStorage.getItem("campushiram_reg_form_status") || "null");
    } catch {
      regStatus = null;
    }

    const demoEmail = localStorage.getItem("campushiram_demo_email") || "";
    const fullName = user.fullName || user.full_name || "";
    const email = user.email || demoEmail;
    const campus = user.campus || "";
    const docsVerified =
      user.email_verified === true &&
      (user.registration_form_submitted === true || Boolean(regStatus && regStatus.submitted));

    return { fullName, email, campus, docsVerified };
  }

  let displayName = "Guest";
  const acctInfo = getBorrowerAccountInfo();
  if (acctInfo.fullName) {
    const parts = acctInfo.fullName.trim().split(/\s+/);
    const first = parts[0];
    const lastInit = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : "";
    displayName = `${first}${lastInit}`;
    const navUserBadge = document.getElementById("navUserBadge");
    const navLenderBadge = document.getElementById("navLenderBadge");
    if (navUserBadge) navUserBadge.textContent = displayName;
    if (navLenderBadge) navLenderBadge.textContent = displayName;
  }

  const lenderUnlocked = isLenderActivated();

  // 4. Categorized Navigation Structure (by Function)
  const navCategories = [
    {
      category: "Borrowing",
      items: [
        { label: "Browse items", href: "pages/explore.html", match: ["explore.html", "item-details.html", "book-item.html"] },
        { label: "My bookings", href: "pages/bookings.html", match: ["bookings.html"] }
      ]
    },
    {
      category: "Lending",
      items: [
        { label: "Lender overview", href: "pages/lender-overview.html", match: ["lender-overview.html"], locked: !lenderUnlocked },
        { label: "My items", href: "pages/lender-items.html", match: ["lender-items.html", "lender-add-item.html", "lender-edit-item.html"], locked: !lenderUnlocked },
        { label: "Lending bookings", href: "pages/lender-bookings.html", match: ["lender-bookings.html"], locked: !lenderUnlocked }
      ]
    },
    {
      category: "Communication",
      items: [
        {
          label: isLenderPage ? "Lender messages" : "Messages",
          href: isLenderPage ? "pages/lender-messages.html" : "pages/messages.html",
          match: ["messages.html", "lender-messages.html"]
        },
        {
          label: "Notifications",
          href: isLenderPage ? "pages/lender-notifications.html" : "pages/notifications.html",
          match: ["notifications.html", "lender-notifications.html"]
        }
      ]
    },
    {
      category: "Account & Verification",
      items: [
        {
          label: "My profile & RTU ID",
          href: isLenderPage ? "pages/lender-profile.html" : "pages/profile.html",
          match: ["profile.html", "lender-profile.html"]
        }
      ]
    }
  ];

  const categoriesHTML = navCategories
    .map(
      (group) => `
      <div class="drawer-category-group">
        <div class="drawer-category-label">${group.category}</div>
        <ul class="drawer-link-list">
          ${group.items
            .map((item) => {
              const isActive = item.match.includes(currentFile);
              const lockBadge = item.locked
                ? `<span class="drawer-lock-badge"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Locked</span></span>`
                : "";
              return `
                <li>
                  <a href="${item.href}" class="drawer-nav-link ${isActive ? "active" : ""} ${item.locked ? "is-locked" : ""}" ${item.locked ? 'data-lender-locked="true"' : ""}>
                    <span>${item.label}</span>
                    ${lockBadge}
                  </a>
                </li>
              `;
            })
            .join("")}
        </ul>
      </div>
    `
    )
    .join("");

  // 5. Inject Left Slide-Out Drawer + Backdrop
  const drawerBackdrop = document.createElement("div");
  drawerBackdrop.id = "campusDrawerBackdrop";
  drawerBackdrop.className = "drawer-backdrop hidden";

  const drawerAside = document.createElement("aside");
  drawerAside.id = "campusNavDrawer";
  drawerAside.className = "left-nav-drawer";
  drawerAside.setAttribute("aria-label", "Categorized navigation");
  drawerAside.setAttribute("aria-hidden", "true");

  drawerAside.innerHTML = `
    <div class="drawer-header">
      <div class="drawer-brand-row">
        <img
          src="assets/rtu-logo.png"
          alt="RTU Logo"
          class="brand-logo"
          onerror="this.onerror=null; this.src='https://upload.wikimedia.org/wikipedia/en/thumb/5/53/Rizal_Technological_University_Logo.png/220px-Rizal_Technological_University_Logo.png';"
        />
        <div>
          <strong class="drawer-brand-title">CampusHiram</strong>
          <span class="drawer-user-sub">${displayName} &middot; RTU Student</span>
        </div>
      </div>
      <button type="button" id="closeCampusDrawerBtn" class="close-help-btn" aria-label="Close navigation menu">&times;</button>
    </div>

    <div class="drawer-scroll-body">
      ${categoriesHTML}
    </div>

    <div class="drawer-footer">
      <a href="pages/login.html" id="drawerLogoutLink" class="drawer-logout-btn">Log out</a>
    </div>
  `;

  document.body.appendChild(drawerBackdrop);
  document.body.appendChild(drawerAside);

  // 6. Open / Close Drawer Handlers
  function openDrawer() {
    drawerBackdrop.classList.remove("hidden");
    drawerAside.classList.add("open");
    drawerAside.setAttribute("aria-hidden", "false");
    burgerBtn.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    drawerBackdrop.classList.add("hidden");
    drawerAside.classList.remove("open");
    drawerAside.setAttribute("aria-hidden", "true");
    burgerBtn.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  burgerBtn.addEventListener("click", () => {
    if (drawerAside.classList.contains("open")) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  document
    .getElementById("closeCampusDrawerBtn")
    .addEventListener("click", closeDrawer);
  drawerBackdrop.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawerAside.classList.contains("open")) {
      closeDrawer();
    }
  });

  document
    .getElementById("drawerLogoutLink")
    .addEventListener("click", () => {
      window.CampusHiramAPI.clearSession();
      localStorage.removeItem(LENDER_ACTIVE_KEY);
    });

  // Redirect locked lender navigation to the missing prerequisite.
  drawerAside.querySelectorAll('[data-lender-locked="true"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      closeDrawer();
      window.location.href = sessionStorage.getItem("campushiram_auth_token")
        ? "pages/profile.html"
        : "pages/login.html";
    });
  });

  // Expose a helper for the profile page's lender-workspace button.
  window.CampusHiramLenderGate = {
    isActivated: isLenderActivated,
    openModal: () => {
      if (!sessionStorage.getItem("campushiram_auth_token")) {
        window.location.href = "pages/login.html";
        return;
      }
      if (!isLenderActivated()) {
        window.location.href = "pages/profile.html";
        return;
      }
      window.location.href = "pages/lender-overview.html";
    }
  };

  if (isLenderPage && !isLenderActivated()) {
    window.location.href = sessionStorage.getItem("campushiram_auth_token")
      ? "pages/profile.html"
      : "pages/login.html";
  }
});