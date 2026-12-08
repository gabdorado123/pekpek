document.addEventListener("DOMContentLoaded", () => {
  const verifyEmailSubtitle = document.getElementById("verifyEmailSubtitle");
  const verifyAlert = document.getElementById("verifyAlert");
  const emailCodeForm = document.getElementById("emailCodeForm");
  const rtuCodeInput = document.getElementById("rtuCodeInput");
  const verifyCodeBtn = document.getElementById("verifyCodeBtn");
  const continueBrowseBtn = document.getElementById("continueBrowseBtn");
  const quickDocsStatus = document.getElementById("quickDocsStatus");
  const verificationCodeHint = document.getElementById("verificationCodeHint");
  const resendCodeBtn = document.getElementById("resendCodeBtn");

  // Load registered user details if available
  let registeredUser = null;
  try {
    registeredUser = JSON.parse(localStorage.getItem("campushiram_new_user") || "null");
  } catch {
    registeredUser = null;
  }

  if (registeredUser && registeredUser.email) {
    verifyEmailSubtitle.innerHTML =
      `We sent a 6-digit verification code to <strong>${registeredUser.email}</strong>. Enter it below to confirm your RTU affiliation.`;
  }
  const developmentCode = localStorage.getItem("campushiram_development_code");
  if (developmentCode && verificationCodeHint) {
    verificationCodeHint.textContent = `Development verification code: ${developmentCode}`;
  }

  // Reflect document upload status if already submitted
  try {
    const regStatus = JSON.parse(localStorage.getItem("campushiram_reg_form_status") || "null");
    if (regStatus && regStatus.submitted) {
      const fileName = regStatus.fileName ? ` (${regStatus.fileName})` : "";
      quickDocsStatus.textContent = `Status: Registration form submitted${fileName}`;
    }
  } catch {
    // Ignore parse error
  }

  function showVerifyAlert(message, type) {
    verifyAlert.textContent = message;
    verifyAlert.className = `alert-box ${type}`;
  }

  emailCodeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    verifyAlert.className = "alert-box hidden";

    const code = rtuCodeInput.value.trim();
    if (!/^\d{6}$/.test(code)) {
      showVerifyAlert("Please enter the 6-digit numeric code sent to your RTU email.", "error");
      return;
    }

    try {
      if (!registeredUser?.email) {
        throw new Error("Create an account before verifying an email.");
      }
      const result = await window.CampusHiramAPI.request("/auth/verify-email-code", {
        method: "POST",
        body: { email: registeredUser.email, code }
      });
      window.CampusHiramAPI.saveSession(result.token, result.user);
      localStorage.removeItem("campushiram_development_code");
    } catch (err) {
      showVerifyAlert(err.message || "Unable to verify your email.", "error");
      return;
    }

    // Mark RTU email verified
    localStorage.setItem("campushiram_email_verified", "true");

    verifyCodeBtn.disabled = true;
    verifyCodeBtn.textContent = "RTU Email Verified ✓";
    continueBrowseBtn.classList.remove("hidden");

    showVerifyAlert(
      "RTU email confirmed! Submit your current registration form in My Profile before borrowing or listing an item.",
      "success"
    );
  });

  if (resendCodeBtn) {
    resendCodeBtn.addEventListener("click", async () => {
      verifyAlert.className = "alert-box hidden";
      if (!registeredUser?.email) {
        showVerifyAlert("Enter or register your RTU email first.", "error");
        return;
      }
      resendCodeBtn.disabled = true;
      try {
        const res = await window.CampusHiramAPI.request("/auth/resend-verification", {
          method: "POST",
          body: { email: registeredUser.email }
        });
        if (res.development_code && verificationCodeHint) {
          localStorage.setItem("campushiram_development_code", res.development_code);
          verificationCodeHint.textContent = `Development verification code: ${res.development_code}`;
        }
        showVerifyAlert(`A new 6-digit code was sent to ${registeredUser.email}.`, "success");
      } catch (err) {
        showVerifyAlert(err.message || "Could not resend verification code.", "error");
      } finally {
        resendCodeBtn.disabled = false;
      }
    });
  }
});