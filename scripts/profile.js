document.addEventListener("DOMContentLoaded", () => {
  const navUserBadge = document.getElementById("navUserBadge");
  const profileFullName = document.getElementById("profileFullName");
  const profileDepartment = document.getElementById("profileDepartment");
  const profileCourse = document.getElementById("profileCourse");
  const profileCampus = document.getElementById("profileCampus");
  const profileEmail = document.getElementById("profileEmail");
  const profileTrustScore = document.getElementById("profileTrustScore");
  const profileRentalsCount = document.getElementById("profileRentalsCount");
  const profileAlert = document.getElementById("profileAlert");

  function showProfileAlert(message, type) {
    profileAlert.textContent = message;
    profileAlert.className = `alert-box ${type}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function applyUserToProfileDOM(user) {
    if (!user) return;
    const fullName = user.full_name || user.fullName || "";
    if (fullName) {
      const parts = fullName.trim().split(/\s+/);
      const firstName = parts[0];
      const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : "";
      const shortName = `${firstName}${lastInitial}`;

      if (navUserBadge) navUserBadge.textContent = shortName;
      if (profileFullName) profileFullName.textContent = fullName;
    }
    if (profileDepartment) {
      profileDepartment.textContent = user.department || "Department not set";
    }
    if (profileCourse) {
      profileCourse.textContent = user.course || "Course not set";
    }
    if (profileCampus && user.campus) {
      profileCampus.textContent = user.campus;
    }
    if (profileEmail && user.email) {
      profileEmail.textContent = user.email;
    }
    if (profileTrustScore && user.trust_score !== undefined) {
      profileTrustScore.textContent = `${user.trust_score} / 5`;
    }
    if (profileRentalsCount && user.rentals_completed !== undefined) {
      profileRentalsCount.textContent = String(user.rentals_completed);
    }
  }

  // 1. Load signed-in user info if saved in localStorage
  const savedNewUser = localStorage.getItem("campushiram_new_user");
  if (savedNewUser) {
    try {
      applyUserToProfileDOM(JSON.parse(savedNewUser));
    } catch (err) {
      console.error("Failed to parse user profile:", err);
    }
  }

  async function loadAccountProfile() {
    try {
      const { user } = await window.CampusHiramAPI.request("/auth/me");
      window.CampusHiramAPI.saveSession(null, user);
      applySavedRegStatus();
      applyUserToProfileDOM(user);
      if (user.registration_form_submitted && !localStorage.getItem(REG_STATUS_KEY)) {
        localStorage.setItem(
          REG_STATUS_KEY,
          JSON.stringify({ submitted: true, fileName: "" })
        );
        applySavedRegStatus();
      }
      if (user.school_id_submitted && !localStorage.getItem(SCHOOL_ID_STATUS_KEY)) {
        localStorage.setItem(
          SCHOOL_ID_STATUS_KEY,
          JSON.stringify({ submitted: true, fileName: "" })
        );
        applySavedSchoolIdStatus();
      }
      updateVerificationCues(user);
      updateLenderAccess(user);
    } catch (error) {
      console.error("Could not load account profile:", error);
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

  // 3. Verification Document Upload States (RTU School ID & Registration Form)
  const SCHOOL_ID_STATUS_KEY = "campushiram_school_id_status";
  const REG_STATUS_KEY = "campushiram_reg_form_status";

  function bindDocumentUploader(config) {
    const toggleBtn = document.getElementById(config.toggleBtnId);
    const formEl = document.getElementById(config.formId);
    const cancelBtn = document.getElementById(config.cancelBtnId);
    const fileInput = document.getElementById(config.fileInputId);
    const submitBtn = document.getElementById(config.submitBtnId);
    const statusText = document.getElementById(config.statusTextId);
    const badgeEl = document.getElementById(config.badgeId);
    const descEl = document.getElementById(config.descId);

    function applyStatus() {
      try {
        const savedStatus = JSON.parse(localStorage.getItem(config.storageKey) || "null");
        if (savedStatus && savedStatus.submitted) {
          statusText.textContent = `Submitted${savedStatus.fileName ? ` (${savedStatus.fileName})` : ""}`;
          badgeEl.textContent = "Submitted";
          badgeEl.className = "status-badge badge-confirmed";
          descEl.textContent = config.submittedDesc;
          toggleBtn.textContent = config.replaceLabel;
        } else {
          statusText.textContent = config.emptyStatusText;
          badgeEl.textContent = "Not submitted";
          badgeEl.className = "status-badge badge-pending";
          descEl.textContent = config.emptyDesc;
          toggleBtn.textContent = config.uploadLabel;
        }
      } catch (err) {
        console.error(`Failed to read ${config.label} status:`, err);
      }
    }

    applyStatus();

    if (toggleBtn && formEl) {
      toggleBtn.addEventListener("click", () => {
        formEl.classList.remove("hidden");
        toggleBtn.classList.add("hidden");
      });
    }

    if (cancelBtn && formEl) {
      cancelBtn.addEventListener("click", () => {
        formEl.classList.add("hidden");
        toggleBtn.classList.remove("hidden");
        fileInput.value = "";
      });
    }

    if (formEl) {
      formEl.addEventListener("submit", async (e) => {
        e.preventDefault();
        profileAlert.className = "alert-box hidden";

        if (!fileInput.files || fileInput.files.length === 0) {
          showProfileAlert(config.missingFileMessage, "error");
          return;
        }

        const file = fileInput.files[0];
        submitBtn.disabled = true;
        submitBtn.textContent = "Uploading...";

        let uploadResult;
        try {
          const formData = new FormData();
          formData.append(config.fieldName, file);
          uploadResult = await window.CampusHiramAPI.request(config.endpoint, {
            method: "POST",
            body: formData
          });
        } catch (error) {
          console.error("Upload error:", error);
          showProfileAlert(error.message || "Upload failed.", "error");
          submitBtn.disabled = false;
          submitBtn.textContent = config.submitLabel;
          return;
        }

        localStorage.setItem(
          config.storageKey,
          JSON.stringify({
            submitted: true,
            fileName: uploadResult.fileName,
            updatedAt: uploadResult.uploadedAt
          })
        );
        const account = JSON.parse(localStorage.getItem("campushiram_new_user") || "{}");
        account[config.accountFlag] = true;
        window.CampusHiramAPI.saveSession(null, account);
        updateVerificationCues(account);
        updateLenderAccess(account);

        submitBtn.disabled = false;
        submitBtn.textContent = config.submitLabel;
        fileInput.value = "";
        formEl.classList.add("hidden");
        toggleBtn.classList.remove("hidden");

        applyStatus();
        showProfileAlert(`${config.label} "${file.name}" uploaded successfully.`, "success");
      });
    }

    return applyStatus;
  }

  const applySavedSchoolIdStatus = bindDocumentUploader({
    label: "RTU School ID",
    storageKey: SCHOOL_ID_STATUS_KEY,
    endpoint: "/users/verification/school-id",
    fieldName: "school_id",
    accountFlag: "school_id_submitted",
    toggleBtnId: "toggleUploadIdBtn",
    formId: "schoolIdUploadForm",
    cancelBtnId: "cancelIdUploadBtn",
    fileInputId: "schoolIdFileInput",
    submitBtnId: "submitIdBtn",
    statusTextId: "schoolIdStatusText",
    badgeId: "schoolIdBadge",
    descId: "schoolIdDesc",
    emptyStatusText: "No school ID submission is on record.",
    emptyDesc: "Upload a clear photo or scan of your official RTU School ID.",
    submittedDesc: "Your latest RTU School ID has been received. You can replace the file anytime if needed.",
    uploadLabel: "Upload RTU School ID",
    replaceLabel: "Replace RTU School ID",
    submitLabel: "Submit ID",
    missingFileMessage: "Please select your RTU School ID file first."
  });

  const applySavedRegStatus = bindDocumentUploader({
    label: "Registration form",
    storageKey: REG_STATUS_KEY,
    endpoint: "/users/verification/registration-form",
    fieldName: "registration_form",
    accountFlag: "registration_form_submitted",
    toggleBtnId: "toggleUploadRegBtn",
    formId: "regUploadForm",
    cancelBtnId: "cancelUploadBtn",
    fileInputId: "regFileInput",
    submitBtnId: "submitRegBtn",
    statusTextId: "regFormStatusText",
    badgeId: "regFormBadge",
    descId: "regFormDesc",
    emptyStatusText: "Not submitted",
    emptyDesc: "Upload your current registration form to keep your student details current.",
    submittedDesc: "Your latest registration form has been received. You can replace the file anytime if needed.",
    uploadLabel: "Upload registration form",
    replaceLabel: "Replace registration form",
    submitLabel: "Submit document",
    missingFileMessage: "Please select your RTU registration form file first."
  });

  function updateVerificationCues(user = {}) {
    const emailVerified =
      user.email_verified === true || localStorage.getItem("campushiram_email_verified") === "true";
    const schoolIdDone =
      user.school_id_submitted === true ||
      Boolean(JSON.parse(localStorage.getItem(SCHOOL_ID_STATUS_KEY) || "null")?.submitted);
    const regFormDone =
      user.registration_form_submitted === true ||
      Boolean(JSON.parse(localStorage.getItem(REG_STATUS_KEY) || "null")?.submitted);
    const fullyVerified = emailVerified && schoolIdDone && regFormDone;

    const accountCue = document.getElementById("profileAccountVerifyCue");
    if (accountCue) {
      accountCue.textContent = fullyVerified ? "Verified" : "Unverified";
      accountCue.className = fullyVerified
        ? "status-badge badge-confirmed"
        : "status-badge badge-pending";
    }

    const emailBadge = document.getElementById("profileEmailVerifyBadge");
    const verifyEmailLink = document.getElementById("profileVerifyEmailLink");
    const emailVerifyBadge = document.getElementById("emailVerifyBadge");
    const emailVerifySubText = document.getElementById("emailVerifySubText");

    if (emailBadge) {
      emailBadge.textContent = emailVerified ? "Email verified" : "Email unverified";
      emailBadge.className = emailVerified
        ? "status-badge badge-confirmed"
        : "status-badge badge-pending";
    }
    if (verifyEmailLink) {
      verifyEmailLink.classList.toggle("hidden", emailVerified);
    }
    if (emailVerifyBadge) {
      emailVerifyBadge.textContent = emailVerified ? "Verified" : "Unverified";
      emailVerifyBadge.className = emailVerified
        ? "status-badge badge-confirmed"
        : "status-badge badge-pending";
    }
    if (emailVerifySubText) {
      emailVerifySubText.textContent = emailVerified
        ? "Official @rtu.edu.ph address confirmed"
        : "Confirm your 6-digit RTU email code to finish verification";
    }

    const emailVerifyActions = document.getElementById("emailVerifyActions");
    const profileEmailVerifyForm = document.getElementById("profileEmailVerifyForm");
    if (emailVerifyActions) {
      emailVerifyActions.classList.toggle("hidden", emailVerified);
    }
    if (emailVerified && profileEmailVerifyForm) {
      profileEmailVerifyForm.classList.add("hidden");
    }
  }

  // Inline RTU Email Verification Handlers
  const toggleVerifyEmailBtn = document.getElementById("toggleVerifyEmailBtn");
  const profileEmailVerifyForm = document.getElementById("profileEmailVerifyForm");
  const profileSendEmailCodeBtn = document.getElementById("profileSendEmailCodeBtn");
  const cancelEmailVerifyBtn = document.getElementById("cancelEmailVerifyBtn");
  const profileEmailCodeInput = document.getElementById("profileEmailCodeInput");
  const profileEmailCodeHint = document.getElementById("profileEmailCodeHint");

  async function requestEmailCode() {
    const account = JSON.parse(localStorage.getItem("campushiram_new_user") || "{}");
    const targetEmail = account.email || profileEmail?.textContent?.trim();
    if (!targetEmail || !targetEmail.endsWith("@rtu.edu.ph")) {
      showProfileAlert("Sign in or register with an @rtu.edu.ph email first.", "error");
      return;
    }
    if (profileSendEmailCodeBtn) profileSendEmailCodeBtn.disabled = true;
    try {
      const res = await window.CampusHiramAPI.request("/auth/resend-verification", {
        method: "POST",
        body: { email: targetEmail }
      });
      if (res.development_code && profileEmailCodeHint) {
        localStorage.setItem("campushiram_development_code", res.development_code);
        profileEmailCodeHint.textContent = `Development verification code: ${res.development_code}`;
      } else if (profileEmailCodeHint) {
        profileEmailCodeHint.textContent = `A 6-digit code was sent to ${targetEmail}.`;
      }
      showProfileAlert(`Verification code sent to ${targetEmail}.`, "success");
    } catch (err) {
      showProfileAlert(err.message || "Could not send verification code.", "error");
    } finally {
      if (profileSendEmailCodeBtn) profileSendEmailCodeBtn.disabled = false;
    }
  }

  if (toggleVerifyEmailBtn && profileEmailVerifyForm) {
    toggleVerifyEmailBtn.addEventListener("click", () => {
      profileEmailVerifyForm.classList.remove("hidden");
      toggleVerifyEmailBtn.classList.add("hidden");
      const devCode = localStorage.getItem("campushiram_development_code");
      if (devCode && profileEmailCodeHint) {
        profileEmailCodeHint.textContent = `Development verification code: ${devCode}`;
      }
    });
  }

  if (cancelEmailVerifyBtn && profileEmailVerifyForm && toggleVerifyEmailBtn) {
    cancelEmailVerifyBtn.addEventListener("click", () => {
      profileEmailVerifyForm.classList.add("hidden");
      toggleVerifyEmailBtn.classList.remove("hidden");
      if (profileEmailCodeInput) profileEmailCodeInput.value = "";
    });
  }

  if (profileSendEmailCodeBtn) {
    profileSendEmailCodeBtn.addEventListener("click", requestEmailCode);
  }

  if (profileEmailVerifyForm) {
    profileEmailVerifyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      profileAlert.className = "alert-box hidden";

      const code = (profileEmailCodeInput?.value || "").trim();
      if (!/^\d{6}$/.test(code)) {
        showProfileAlert("Please enter the 6-digit numeric code sent to your RTU email.", "error");
        return;
      }

      const account = JSON.parse(localStorage.getItem("campushiram_new_user") || "{}");
      const targetEmail = account.email || profileEmail?.textContent?.trim();
      const submitBtn = document.getElementById("submitProfileEmailBtn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying...";
      }

      try {
        const result = await window.CampusHiramAPI.request("/auth/verify-email-code", {
          method: "POST",
          body: { email: targetEmail, code }
        });
        window.CampusHiramAPI.saveSession(result.token, result.user);
        localStorage.setItem("campushiram_email_verified", "true");
        localStorage.removeItem("campushiram_development_code");
        applyUserToProfileDOM(result.user);
        updateVerificationCues(result.user);
        updateLenderAccess(result.user);
        loadAccountProfile();
        if (profileEmailCodeInput) profileEmailCodeInput.value = "";
        showProfileAlert("RTU email verified successfully!", "success");
      } catch (err) {
        showProfileAlert(err.message || "Invalid or expired verification code.", "error");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Confirm code";
        }
      }
    });
  }

  updateVerificationCues(JSON.parse(localStorage.getItem("campushiram_new_user") || "{}"));

  // 4. Lender Account Activation State
  const startLendingBtn = document.getElementById("startLendingBtn");
  const lenderStatusBadge = document.getElementById("lenderStatusBadge");
  const lenderSectionDesc = document.getElementById("lenderSectionDesc");
  function updateLenderAccess(user) {
    const isLenderActive =
      user.email_verified === true && user.registration_form_submitted === true;

    if (lenderStatusBadge) {
      lenderStatusBadge.classList.remove("hidden");
      lenderStatusBadge.textContent = isLenderActive ? "Active" : "Locked";
      lenderStatusBadge.className = isLenderActive
        ? "status-badge badge-confirmed"
        : "drawer-lock-badge";
    }

    if (startLendingBtn) {
      startLendingBtn.textContent = isLenderActive
        ? "Open lender workspace"
        : "Complete verification to lend";
    }
    if (lenderSectionDesc) {
      lenderSectionDesc.textContent = isLenderActive
        ? "Your lender workspace shares your RTU account profile."
        : "Verify your RTU email and submit your registration form to unlock lending.";
    }
  }

  if (startLendingBtn) {
    startLendingBtn.addEventListener("click", (e) => {
      e.preventDefault();
      const user = JSON.parse(localStorage.getItem("campushiram_new_user") || "{}");
      if (user.email_verified === true && user.registration_form_submitted === true) {
        window.CampusHiramLenderGate?.openModal();
        return;
      }

      if (user.email_verified !== true) {
        showProfileAlert("Verify your RTU email before submitting your registration form.", "error");
        return;
      }

      if (regUploadForm) {
        regUploadForm.classList.remove("hidden");
        toggleUploadRegBtn?.classList.add("hidden");
        regUploadForm.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  try {
    updateLenderAccess(JSON.parse(localStorage.getItem("campushiram_new_user") || "{}"));
  } catch (error) {
    console.error("Could not read lender access status:", error);
    updateLenderAccess({});
  }

  // 5. Edit Profile Modal & Dependent RTU Department/Course Dropdowns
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

  const editProfileBtn = document.getElementById("editProfileBtn");
  const editProfileBackdrop = document.getElementById("editProfileModalBackdrop");
  const closeEditProfileBtn = document.getElementById("closeEditProfileBtn");
  const cancelEditProfileBtn = document.getElementById("cancelEditProfileBtn");
  const editProfileForm = document.getElementById("editProfileForm");
  const editProfileAlert = document.getElementById("editProfileAlert");
  const editFirstName = document.getElementById("editFirstName");
  const editMiddleName = document.getElementById("editMiddleName");
  const editLastName = document.getElementById("editLastName");
  const editCampus = document.getElementById("editCampus");
  const editDepartment = document.getElementById("editDepartment");
  const editCourse = document.getElementById("editCourse");

  function populateEditCourses(deptValue, selectedCourse = "") {
    if (!editCourse) return;
    const programs = RTU_PROGRAMS[deptValue] || [];
    editCourse.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = programs.length ? "Select course / program" : "Select department first";
    placeholder.disabled = true;
    placeholder.selected = !selectedCourse;
    editCourse.appendChild(placeholder);

    programs.forEach((prog) => {
      const opt = document.createElement("option");
      opt.value = prog;
      opt.textContent = prog;
      if (prog === selectedCourse) opt.selected = true;
      editCourse.appendChild(opt);
    });
    editCourse.disabled = programs.length === 0;
  }

  if (editDepartment) {
    editDepartment.addEventListener("change", () => {
      populateEditCourses(editDepartment.value, "");
    });
  }

  function openEditProfileModal() {
    if (!editProfileBackdrop) return;
    const user = JSON.parse(localStorage.getItem("campushiram_new_user") || "{}");
    const nameParts = (user.full_name || user.fullName || "").trim().split(/\s+/).filter(Boolean);
    editFirstName.value = user.first_name || nameParts[0] || "";
    editMiddleName.value = user.middle_name || (nameParts.length > 2 ? nameParts.slice(1, -1).join(" ") : "");
    editLastName.value = user.last_name || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : "");
    editCampus.value = user.campus || "Pasig Campus";

    if (user.department && RTU_PROGRAMS[user.department]) {
      editDepartment.value = user.department;
      populateEditCourses(user.department, user.course || "");
    } else {
      editDepartment.value = "";
      populateEditCourses("", "");
    }

    if (editProfileAlert) editProfileAlert.className = "alert-box hidden";
    editProfileBackdrop.classList.remove("hidden");
  }

  function closeEditProfileModal() {
    if (editProfileBackdrop) editProfileBackdrop.classList.add("hidden");
  }

  if (editProfileBtn) editProfileBtn.addEventListener("click", openEditProfileModal);
  if (closeEditProfileBtn) closeEditProfileBtn.addEventListener("click", closeEditProfileModal);
  if (cancelEditProfileBtn) cancelEditProfileBtn.addEventListener("click", closeEditProfileModal);
  if (editProfileBackdrop) {
    editProfileBackdrop.addEventListener("click", (e) => {
      if (e.target === editProfileBackdrop) closeEditProfileModal();
    });
  }

  if (editProfileForm) {
    editProfileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (editProfileAlert) editProfileAlert.className = "alert-box hidden";

      const payload = {
        firstName: editFirstName.value.trim(),
        middleName: editMiddleName.value.trim(),
        lastName: editLastName.value.trim(),
        campus: editCampus.value,
        department: editDepartment.value,
        course: editCourse.value
      };

      if (!payload.firstName || !payload.lastName || !payload.campus || !payload.department || !payload.course) {
        if (editProfileAlert) {
          editProfileAlert.textContent = "Please complete all required profile fields.";
          editProfileAlert.className = "alert-box error";
        }
        return;
      }

      const saveBtn = document.getElementById("saveProfileBtn");
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";
      }

      try {
        const result = await window.CampusHiramAPI.request("/users/profile", {
          method: "PATCH",
          body: payload
        });
        window.CampusHiramAPI.saveSession(null, result.user);
        applyUserToProfileDOM(result.user);
        closeEditProfileModal();
        showProfileAlert("Profile details updated.", "success");
      } catch (err) {
        if (editProfileAlert) {
          editProfileAlert.textContent = err.message || "Could not update profile.";
          editProfileAlert.className = "alert-box error";
        }
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Save changes";
        }
      }
    });
  }

  // 6. Log Out Handler
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      window.CampusHiramAPI.clearSession();
      localStorage.removeItem("campushiram_lender_active");
      localStorage.removeItem("campushiram_lender_profile");
      window.location.href = "pages/login.html";
    });
  }

  loadAccountProfile();
});