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

  // 2. Enforce the registration-form submission gate
  const mainContainer = document.querySelector(".explore-container");
  const isBlockedUnverified = window.CampusHiramAuth
    ? window.CampusHiramAuth.renderVerificationGate(
        mainContainer,
        "pages/profile.html",
        "publish an item for rent"
      )
    : false;

  // 3. Image Upload & Live Preview (JPG / PNG up to 25 MB)
  const MAX_FILE_BYTES = 25 * 1024 * 1024;
  const itemPhotoInput = document.getElementById("itemPhotoInput");
  const photoUploadDropzone = document.getElementById("photoUploadDropzone");
  const photoEmptyState = document.getElementById("photoEmptyState");
  const photoPreviewState = document.getElementById("photoPreviewState");
  const itemPhotoPreviewImg = document.getElementById("itemPhotoPreviewImg");
  const photoFileName = document.getElementById("photoFileName");
  const photoEditActions = document.getElementById("photoEditActions");
  const changePhotoBtn = document.getElementById("changePhotoBtn");
  const removePhotoBtn = document.getElementById("removePhotoBtn");
  const addItemAlert = document.getElementById("addItemAlert");

  let uploadedImageDataUrl = "";
  let selectedPhotoFile = null;

  function showFormAlert(message, type) {
    addItemAlert.textContent = message;
    addItemAlert.className = `alert-box ${type}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearFormAlert() {
    addItemAlert.className = "alert-box hidden";
  }

  function handleSelectedImage(file) {
    if (!file) return;
    clearFormAlert();

    const validTypes = ["image/jpeg", "image/png"];
    if (!validTypes.includes(file.type)) {
      showFormAlert("Please upload a JPG or PNG image file.", "error");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      showFormAlert("Image exceeds the 25 MB limit. Please choose a smaller photo.", "error");
      return;
    }

    selectedPhotoFile = file;
    const reader = new FileReader();
    reader.onload = (event) => {
      uploadedImageDataUrl = event.target.result;
      itemPhotoPreviewImg.src = uploadedImageDataUrl;
      photoFileName.textContent = file.name;

      photoEmptyState.classList.add("hidden");
      photoPreviewState.classList.remove("hidden");
      photoEditActions.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  }

  function resetPhotoSelection() {
    selectedPhotoFile = null;
    uploadedImageDataUrl = "";
    itemPhotoInput.value = "";
    itemPhotoPreviewImg.src = "";

    photoPreviewState.classList.add("hidden");
    photoEditActions.classList.add("hidden");
    photoEmptyState.classList.remove("hidden");
  }

  photoUploadDropzone.addEventListener("click", () => itemPhotoInput.click());
  photoUploadDropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      itemPhotoInput.click();
    }
  });

  itemPhotoInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedImage(e.target.files[0]);
    }
  });

  photoUploadDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    photoUploadDropzone.classList.add("drag-over");
  });

  photoUploadDropzone.addEventListener("dragleave", () => {
    photoUploadDropzone.classList.remove("drag-over");
  });

  photoUploadDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    photoUploadDropzone.classList.remove("drag-over");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedImage(e.dataTransfer.files[0]);
    }
  });

  changePhotoBtn.addEventListener("click", () => itemPhotoInput.click());
  removePhotoBtn.addEventListener("click", () => resetPhotoSelection());

  // 4. Publish Item & Save Draft Submission
  const addItemForm = document.getElementById("addItemForm");
  const saveDraftBtn = document.getElementById("saveDraftBtn");

  async function saveNewListing(mode) {
    clearFormAlert();

    // Block accounts without a submitted registration form from creating listings.
    if (window.CampusHiramAuth && !window.CampusHiramAuth.isStudentVerified()) {
      showFormAlert(
        "Submit your RTU registration form in My Profile before saving or publishing a listing.",
        "error"
      );
      return;
    }

    const title = document.getElementById("itemNameInput").value.trim();
    const dailyPriceRaw = document.getElementById("dailyPriceInput").value.trim();
    const dailyPrice = parseFloat(dailyPriceRaw);
    const category = document.getElementById("itemCategorySelect").value;
    const description = document.getElementById("itemDescriptionInput").value.trim();
    const campus = document.getElementById("itemCampusSelect").value;

    if (!title) {
      showFormAlert("Please enter an item name before saving.", "error");
      return;
    }

    if (mode === "publish") {
      if (isNaN(dailyPrice) || dailyPrice <= 0) {
        showFormAlert("Please enter a valid daily rental price in Pesos.", "error");
        return;
      }
      if (!category) {
        showFormAlert("Please choose a category for your item.", "error");
        return;
      }
      if (!description) {
        showFormAlert("Please add a description of the item's condition and included parts.", "error");
        return;
      }
      if (!uploadedImageDataUrl) {
        showFormAlert("Please add a clear photo of your item before publishing.", "error");
        return;
      }
    }

    const newItem = {
      title,
      daily_price: !isNaN(dailyPrice) && dailyPrice > 0 ? dailyPrice : 0,
      category: category || "Uncategorized",
      campus: campus || "Pasig Campus",
      description: description || "Draft listing — details to be completed.",
      is_draft: mode === "draft"
    };

    try {
      const formData = new FormData();
      formData.append("title", newItem.title);
      formData.append("daily_price", newItem.daily_price);
      formData.append("category", newItem.category);
      formData.append("campus", newItem.campus);
      formData.append("description", newItem.description);
      formData.append("is_draft", String(newItem.is_draft));
      if (selectedPhotoFile) formData.append("photo", selectedPhotoFile);

      await window.CampusHiramAPI.request("/lender/items", {
        method: "POST",
        body: formData
      });
    } catch (error) {
      console.error("Error saving new item:", error);
      showFormAlert(error.message || "Failed to save listing.", "error");
      return;
    }

    showFormAlert(
      mode === "draft"
        ? `"${title}" saved as a draft. Redirecting to My items...`
        : `"${title}" published! Redirecting to My items...`,
      "success"
    );

    setTimeout(() => {
      window.location.href = "pages/lender-items.html";
    }, 900);
  }

  addItemForm.addEventListener("submit", (e) => {
    e.preventDefault();
    saveNewListing("publish");
  });

  saveDraftBtn.addEventListener("click", () => {
    saveNewListing("draft");
  });
});