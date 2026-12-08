// verify-check.js — Enforces RTU email and registration-form verification
window.CampusHiramAuth = {
  isStudentVerified() {
    try {
      const user = JSON.parse(localStorage.getItem("campushiram_new_user") || "null");
      return Boolean(
        user &&
        user.email_verified === true &&
        user.registration_form_submitted === true
      );
    } catch {
      return false;
    }
  },

  renderVerificationGate(containerEl, profileHref = "pages/profile.html", actionLabel = "complete this transaction") {
    if (!containerEl || this.isStudentVerified()) return false;

    const banner = document.createElement("div");
    banner.className = "verification-gate-banner";
    banner.setAttribute("role", "alert");
    banner.innerHTML = `
      <div class="verification-gate-text">
        <h3>Student verification required</h3>
        <p>
          Submit your current RTU registration form before you can ${actionLabel}.
        </p>
      </div>
      <a href="${profileHref}" class="btn btn-primary btn-gate-action">Complete verification</a>
    `;

    containerEl.prepend(banner);
    return true;
  }
};