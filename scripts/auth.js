document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const alertBox = document.getElementById("alertBox");
  const signInBtn = document.getElementById("signInBtn");
  const forgotPasswordLink = document.getElementById("forgotPasswordLink");
  const togglePasswordBtn = document.getElementById("togglePassword");
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const isHidden = passwordInput.type === "password";
      passwordInput.type = isHidden ? "text" : "password";
      togglePasswordBtn.textContent = isHidden ? "Hide" : "Show";
      togglePasswordBtn.setAttribute(
        "aria-label",
        isHidden ? "Hide password" : "Show password"
      );
    });
  }

  function showAlert(message, type = "error") {
    alertBox.textContent = message;
    alertBox.className = `alert-box ${type}`;
  }

  function clearAlert() {
    alertBox.textContent = "";
    alertBox.className = "alert-box hidden";
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlert();

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    // 1. Client-side validation matching CampusHiram RTU-only rule
    if (!email || !password) {
      showAlert("Please enter both your RTU student email and password.");
      return;
    }

    if (!email.endsWith("@rtu.edu.ph")) {
      showAlert("Access is restricted to official @rtu.edu.ph student accounts.");
      emailInput.focus();
      return;
    }

    signInBtn.disabled = true;
    signInBtn.textContent = "Signing in...";

    try {
      const result = await window.CampusHiramAPI.request("/auth/login", {
        method: "POST",
        body: { email, password }
      });
      window.CampusHiramAPI.saveSession(result.token, result.user);
      localStorage.removeItem("campushiram_demo_email");
      window.location.href = "pages/explore.html";
    } catch (error) {
      if (error.status === 403 && (error.payload?.code === "EMAIL_NOT_VERIFIED" || /verify your rtu email/i.test(error.message || ""))) {
        const pendingEmail = error.payload?.email || email;
        if (error.payload?.user) {
          window.CampusHiramAPI.saveSession(null, error.payload.user);
        } else {
          localStorage.setItem("campushiram_new_user", JSON.stringify({ email: pendingEmail }));
        }
        if (error.payload?.development_code) {
          localStorage.setItem("campushiram_development_code", error.payload.development_code);
        }
        showAlert("Your RTU email is not verified yet. Redirecting to verification...", "success");
        setTimeout(() => {
          window.location.href = "pages/welcome.html";
        }, 700);
        return;
      }
      showAlert(error.message || "Unable to sign in.");
      signInBtn.disabled = false;
      signInBtn.textContent = "Sign in";
    }
  });

  forgotPasswordLink.addEventListener("click", (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    if (!email || !email.endsWith("@rtu.edu.ph")) {
      showAlert("Enter your @rtu.edu.ph email first so we can send a reset link.");
      emailInput.focus();
      return;
    }
    showAlert("Password reset is not available yet. Contact support for assistance.", "error");
  });
});