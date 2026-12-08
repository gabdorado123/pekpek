document.addEventListener("DOMContentLoaded", () => {
  const registerForm = document.getElementById("registerForm");
  const firstNameInput = document.getElementById("firstName");
  const middleNameInput = document.getElementById("middleName");
  const lastNameInput = document.getElementById("lastName");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const campusInput = document.getElementById("campus");
  const departmentInput = document.getElementById("department");
  const courseInput = document.getElementById("course");
  const alertBox = document.getElementById("alertBox");

  const RTU_PROGRAMS = {
    "College of Engineering and Architecture (CEA)": [
      "BS Architecture",
      "BS Civil Engineering",
      "BS Computer Engineering",
      "BS Electrical Engineering",
      "BS Electronics Engineering",
      "BS Industrial Engineering",
      "BS Instrumentation and Control Engineering",
      "BS Mechanical Engineering",
      "BS Mechatronics Engineering"
    ],
    "Institute of Computer Studies (ICS)": [
      "BS Information Technology",
      "BS Computer Science"
    ],
    "College of Business, Entrepreneurship and Accountancy (CBEA)": [
      "BS Accountancy",
      "BS Business Administration - Financial Management",
      "BS Business Administration - Human Resource Management",
      "BS Business Administration - Marketing Management",
      "BS Business Administration - Operations Management",
      "BS Entrepreneurship",
      "BS Office Administration"
    ],
    "College of Education (CED)": [
      "Bachelor of Secondary Education (BSEd)",
      "Bachelor of Elementary Education (BEEd)",
      "Bachelor of Technical-Vocational Teacher Education (BTVTEd)"
    ],
    "College of Arts and Sciences (CAS)": [
      "BS Astronomy",
      "BS Biology",
      "BS Chemistry",
      "BS Mathematics",
      "BS Psychology",
      "BS Statistics",
      "AB Political Science"
    ],
    "Institute of Human Kinetics (IHK)": [
      "Bachelor of Physical Education (BPEd)",
      "Bachelor of Science in Exercise and Sports Sciences (BSESS)"
    ]
  };

  if (departmentInput && courseInput) {
    departmentInput.addEventListener("change", () => {
      const programs = RTU_PROGRAMS[departmentInput.value] || [];
      courseInput.innerHTML = "";

      const placeholderOpt = document.createElement("option");
      placeholderOpt.value = "";
      placeholderOpt.textContent = programs.length
        ? "Select course / program"
        : "Select department first";
      placeholderOpt.disabled = true;
      placeholderOpt.selected = true;
      courseInput.appendChild(placeholderOpt);

      programs.forEach((program) => {
        const opt = document.createElement("option");
        opt.value = program;
        opt.textContent = program;
        courseInput.appendChild(opt);
      });

      courseInput.disabled = programs.length === 0;
    });
  }
  const createAccountBtn = document.getElementById("createAccountBtn");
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

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAlert();

    const firstName = firstNameInput.value.trim();
    const middleName = middleNameInput.value.trim(); // Optional
    const lastName = lastNameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const campus = campusInput.value.trim();
    const department = departmentInput.value.trim();
    const course = courseInput.value.trim();

    // 1. Client-side validation (middleName is optional)
    if (!firstName || !lastName || !email || !password || !campus || !department || !course) {
      showAlert("Please fill in all required fields to create your account.");
      return;
    }

    if (!email.endsWith("@rtu.edu.ph")) {
      showAlert("Please use an official @rtu.edu.ph student email address.");
      emailInput.focus();
      return;
    }

    if (password.length < 8) {
      showAlert("Password must be at least 8 characters long.");
      passwordInput.focus();
      return;
    }

    createAccountBtn.disabled = true;
    createAccountBtn.textContent = "Creating account...";

    try {
      const result = await window.CampusHiramAPI.request("/auth/register", {
        method: "POST",
        body: { firstName, middleName, lastName, email, password, campus, department, course }
      });
      window.CampusHiramAPI.saveSession(null, result.user);
      localStorage.removeItem("campushiram_development_code");
      if (result.development_code) {
        localStorage.setItem("campushiram_development_code", result.development_code);
        showAlert(
          `Account created. Development verification code: ${result.development_code}`,
          "success"
        );
      } else {
        showAlert("Account created. Check your RTU email for the verification code.", "success");
      }
      setTimeout(() => {
        window.location.href = "pages/welcome.html";
      }, 900);

    } catch (error) {
      showAlert(error.message || "Unable to create your account.");
      createAccountBtn.disabled = false;
      createAccountBtn.textContent = "Create account";
    }
  });
});