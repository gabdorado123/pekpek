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

  // 2. Load the selected listing from the API
  const MAX_FILE_BYTES = 25 * 1024 * 1024;

  const params = new URLSearchParams(window.location.search);
  const targetId = params.get("id");
  let currentItem = null;

  // Populate form fields
  const nameInput = document.getElementById("editItemNameInput");
  const priceInput = document.getElementById("editDailyPriceInput");
  const categorySelect = document.getElementById("editItemCategorySelect");
  const descInput = document.getElementById("editItemDescriptionInput");
  const campusSelect = document.getElementById("editItemCampusSelect");
  const photoImg = document.getElementById("editItemPhotoImg");
  const editPhotoCaption = document.getElementById("editPhotoCaption");
  const editItemAlert = document.getElementById("editItemAlert");

  let currentImageUrl = "";
  let newPhotoFile = null;

  function populateForm(item) {
    document.title = `Edit ${item.title} | CampusHiram`;
    nameInput.value = item.title;
    priceInput.value = Number(item.daily_price).toFixed(2);
    descInput.value = item.description;

    // Select matching category if present
    if ([...categorySelect.options].some((opt) => opt.value === item.category)) {
      categorySelect.value = item.category;
    }

    // Select matching campus if present
    if ([...campusSelect.options].some((opt) => opt.value === item.campus)) {
      campusSelect.value = item.campus;
    }

    currentImageUrl = item.image_url || "";
    photoImg.src = window.CampusHiramAPI.assetUrl(currentImageUrl);
    photoImg.alt = item.title;
  }

  function showEditAlert(message, type) {
    editItemAlert.textContent = message;
    editItemAlert.className = `alert-box ${type}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // 3. Replace Item Photo Handler
  const photoInput = document.getElementById("editItemPhotoInput");
  const editPhotoBox = document.getElementById("editPhotoBox");
  const replacePhotoBtn = document.getElementById("replacePhotoBtn");

  function handlePhotoReplacement(file) {
    if (!file) return;
    editItemAlert.className = "alert-box hidden";

    const validTypes = ["image/jpeg", "image/png"];
    if (!validTypes.includes(file.type)) {
      showEditAlert("Please upload a JPG or PNG image file.", "error");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      showEditAlert("Image exceeds the 25 MB limit. Please choose a smaller photo.", "error");
      return;
    }

    newPhotoFile = file;
    const reader = new FileReader();
    reader.onload = (event) => {
      currentImageUrl = event.target.result;
      photoImg.src = currentImageUrl;
      editPhotoCaption.textContent = `Selected: ${file.name}`;
    };
    reader.readAsDataURL(file);
  }

  editPhotoBox.addEventListener("click", () => photoInput.click());
  editPhotoBox.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      photoInput.click();
    }
  });
  replacePhotoBtn.addEventListener("click", () => photoInput.click());

  photoInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handlePhotoReplacement(e.target.files[0]);
    }
  });

  // 4. Save Changes Form Submission
  const editItemForm = document.getElementById("editItemForm");
  const saveChangesBtn = document.getElementById("saveChangesBtn");

  editItemForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    editItemAlert.className = "alert-box hidden";

    const title = nameInput.value.trim();
    const dailyPrice = parseFloat(priceInput.value);
    const category = categorySelect.value;
    const description = descInput.value.trim();
    const campus = campusSelect.value;

    if (!title) {
      showEditAlert("Please enter an item name.", "error");
      return;
    }
    if (isNaN(dailyPrice) || dailyPrice < 0 || (!currentItem?.is_draft && dailyPrice === 0)) {
      showEditAlert("Please enter a valid daily rental price.", "error");
      return;
    }
    if (!description) {
      showEditAlert("Please enter a description of the item.", "error");
      return;
    }

    if (!currentItem) {
      showEditAlert("The listing could not be loaded.", "error");
      return;
    }

    saveChangesBtn.disabled = true;
    saveChangesBtn.textContent = "Saving...";

    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("daily_price", String(dailyPrice));
      formData.append("category", category);
      formData.append("description", description);
      formData.append("campus", campus);
      formData.append("is_draft", String(Boolean(currentItem.is_draft)));
      if (newPhotoFile) {
        formData.append("photo", newPhotoFile);
      }

      await window.CampusHiramAPI.request(`/lender/items/${currentItem.id}`, {
        method: "PUT",
        body: formData
      });
    } catch (error) {
      console.error("Error updating item:", error);
      showEditAlert(error.message || "Could not save changes.", "error");
      saveChangesBtn.disabled = false;
      saveChangesBtn.textContent = "Save changes";
      return;
    }

    showEditAlert(`Changes to "${title}" saved! Returning to My items...`, "success");

    setTimeout(() => {
      window.location.href = "pages/lender-items.html";
    }, 850);
  });

  async function loadCurrentItem() {
    if (!targetId) {
      showEditAlert("No listing was selected.", "error");
      return;
    }
    try {
      currentItem = await window.CampusHiramAPI.request(
        `/lender/items/${encodeURIComponent(targetId)}`
      );
      populateForm(currentItem);
    } catch (error) {
      console.error("Failed to load listing:", error);
      showEditAlert(error.message || "Could not load this listing.", "error");
      editItemForm.classList.add("hidden");
    }
  }

  loadCurrentItem();
});