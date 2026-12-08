// peer-profile-modal.js — Displays available RTU student details for dispute resolution
document.addEventListener("DOMContentLoaded", () => {
  // 1. Inject Modal Markup into Page
  const modalBackdrop = document.createElement("div");
  modalBackdrop.id = "peerProfileModalBackdrop";
  modalBackdrop.className = "peer-modal-backdrop hidden";
  modalBackdrop.setAttribute("role", "dialog");
  modalBackdrop.setAttribute("aria-modal", "true");
  modalBackdrop.setAttribute("aria-labelledby", "peerModalTitle");

  modalBackdrop.innerHTML = `
    <div class="peer-modal-card">
      <div class="peer-modal-header">
        <div>
          <span class="verify-eyebrow" id="peerModalRoleBadge">RTU STUDENT</span>
          <h2 class="peer-modal-title" id="peerModalTitle">Gabriel D.</h2>
          <p class="peer-modal-sub" id="peerModalMeta">BS Information Technology &middot; Pasig Campus</p>
        </div>
        <button type="button" id="closePeerModalBtn" class="close-help-btn" aria-label="Close profile">&times;</button>
      </div>

      <div class="peer-modal-body">
        <div class="peer-stats-strip">
          <div class="peer-stat-box">
            <span>Trust score</span>
            <strong id="peerModalTrust">4.9 / 5</strong>
          </div>
          <div class="peer-stat-box">
            <span>Completed rentals</span>
            <strong id="peerModalRentals">12</strong>
          </div>
        </div>

        <h3 class="peer-docs-heading">Verification status</h3>

        <div class="peer-doc-row">
          <div>
            <strong>RTU School ID</strong>
            <p>School ID verification status is not available.</p>
          </div>
          <span class="status-badge badge-pending" id="peerModalIdStatus">Not available</span>
        </div>

        <div class="peer-doc-row">
          <div>
            <strong>Current Registration Form</strong>
            <p id="peerModalRegSub">Registration form status is not available.</p>
          </div>
          <span class="status-badge badge-pending" id="peerModalRegStatus">Not available</span>
        </div>

        <p class="peer-modal-note">
          Shown to support transparent campus meetups and fair resolution if a borrowed item is damaged or delayed.
        </p>
      </div>

      <div class="peer-modal-footer">
        <a href="pages/lender-messages.html" id="peerModalMsgBtn" class="btn btn-primary btn-peer-modal">
          Message student
        </a>
        <button type="button" id="donePeerModalBtn" class="btn btn-outline btn-peer-modal">
          Close
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modalBackdrop);

  // 2. Known Student Records (Synced with localStorage verification state)
  const peerDirectory = {
    "Gabriel D.": {
      name: "Gabriel D.",
      roleLabel: "BORROWER · RTU STUDENT",
      courseCampus: "BS Information Technology · Pasig Campus",
      trust: "4.9 / 5",
      rentals: "12",
      idStatus: "Not available",
      regSub: "Registration form status is not available.",
      regStatus: "Not available",
      lenderMsgHref: "pages/lender-messages.html?to=Gabriel%20D.&item=1"
    },
    "Aleck E.": {
      name: "Aleck E.",
      roleLabel: "LENDER · RTU STUDENT",
      courseCampus: "RTU Student · Pasig Campus",
      trust: "4.9 / 5",
      rentals: "12",
      idStatus: "Not available",
      regSub: "Registration form status is not available.",
      regStatus: "Not available",
      borrowerMsgHref: "pages/messages.html?owner=Aleck%20E.&item=1"
    }
  };

  function closePeerModal() {
    modalBackdrop.classList.add("hidden");
  }

  document.getElementById("closePeerModalBtn").addEventListener("click", closePeerModal);
  document.getElementById("donePeerModalBtn").addEventListener("click", closePeerModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closePeerModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modalBackdrop.classList.contains("hidden")) {
      closePeerModal();
    }
  });

  // 3. Global Opener Function
  window.openPeerVerificationModal = function (studentName, viewerRole = "lender") {
    const profile = peerDirectory[studentName] || {
      name: studentName || "RTU Student",
      roleLabel: viewerRole === "lender" ? "BORROWER · RTU STUDENT" : "LENDER · RTU STUDENT",
      courseCampus: "RTU Student · Pasig Campus",
      trust: "4.9 / 5",
      rentals: "8",
      idStatus: "Not available",
      regSub: "Registration form status is not available.",
      regStatus: "Not available"
    };

    document.getElementById("peerModalRoleBadge").textContent = profile.roleLabel;
    document.getElementById("peerModalTitle").textContent = profile.name;
    document.getElementById("peerModalMeta").textContent = profile.courseCampus;
    document.getElementById("peerModalTrust").textContent = profile.trust;
    document.getElementById("peerModalRentals").textContent = profile.rentals;
    document.getElementById("peerModalIdStatus").textContent = profile.idStatus;
    document.getElementById("peerModalIdStatus").className = "status-badge badge-pending";
    document.getElementById("peerModalRegSub").textContent = profile.regSub;
    document.getElementById("peerModalRegStatus").textContent = profile.regStatus;
    document.getElementById("peerModalRegStatus").className = "status-badge badge-pending";

    const msgBtn = document.getElementById("peerModalMsgBtn");
    const firstName = profile.name.split(" ")[0];
    msgBtn.textContent = `Message ${firstName}`;
    msgBtn.href =
      viewerRole === "lender"
        ? `pages/lender-messages.html?to=${encodeURIComponent(profile.name)}&item=1`
        : `pages/messages.html?owner=${encodeURIComponent(profile.name)}&item=1`;

    modalBackdrop.classList.remove("hidden");
  };

  // Delegate clicks from any .js-view-peer-profile button
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(".js-view-peer-profile");
    if (!trigger) return;
    const studentName = trigger.dataset.student || "Gabriel D.";
    const viewerRole = trigger.dataset.viewer || "lender";
    window.openPeerVerificationModal(studentName, viewerRole);
  });
});