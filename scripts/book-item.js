// Inside DOMContentLoaded of book-item.js:
const bookingMainContainer = document.querySelector(".explore-container");
if (window.CampusHiramAuth) {
  window.CampusHiramAuth.renderVerificationGate(
    bookingMainContainer,
    "pages/profile.html",
    "borrow an item"
  );
}


document.addEventListener("DOMContentLoaded", () => {
  const navUserBadge = document.getElementById("navUserBadge");
  let currentBorrowerName = "Gabriel D.";

  // 1. Load signed-in user info if saved in localStorage
  const savedNewUser = localStorage.getItem("campushiram_new_user");
  if (savedNewUser) {
    try {
      const user = JSON.parse(savedNewUser);
      if (user.fullName) {
        const parts = user.fullName.trim().split(" ");
        const firstName = parts[0];
        const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0]}.` : "";
        currentBorrowerName = `${firstName}${lastInitial}`;
        if (navUserBadge) navUserBadge.textContent = currentBorrowerName;
      }
    } catch (err) {
      console.error("Failed to parse user profile:", err);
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

  // 3. Load item details from URL (?id=1)
  const params = new URLSearchParams(window.location.search);
  const itemId = params.get("id");
  let item = null;
  const confirmBookingBtn = document.getElementById("confirmBookingBtn");
  if (confirmBookingBtn) confirmBookingBtn.disabled = true;

  // 4. Dynamic Duration & Total Calculation
  const pickupDateInput = document.getElementById("pickupDate");
  const pickupTimeInput = document.getElementById("pickupTime");
  const returnDateInput = document.getElementById("returnDate");
  const returnTimeInput = document.getElementById("returnTime");
  const durationHint = document.getElementById("durationHint");
  const summaryDuration = document.getElementById("summaryDuration");
  const summaryTotal = document.getElementById("summaryTotal");

  function calculateBookingDays() {
    const start = new Date(`${pickupDateInput.value}T${pickupTimeInput.value || "00:00"}`);
    const end = new Date(`${returnDateInput.value}T${returnTimeInput.value || "00:00"}`);

    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return 0;
    }

    const diffMs = end - start;
    const days = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    return days;
  }

  function updateSummaryTotals() {
    if (!item) return;
    const days = calculateBookingDays();

    if (days <= 0) {
      durationHint.textContent = "Please choose a return date & time after the pick-up schedule.";
      summaryDuration.textContent = "—";
      summaryTotal.innerHTML = "&#8369;0.00";
      return;
    }

    const total = days * item.daily_price;
    const dayLabel = `${days} ${days === 1 ? "day" : "days"}`;

    durationHint.textContent = `${dayLabel} · ${item.return_deadline}`;
    summaryDuration.textContent = dayLabel;
    summaryTotal.innerHTML = `&#8369;${total.toFixed(2)}`;
  }

  [pickupDateInput, pickupTimeInput, returnDateInput, returnTimeInput].forEach((input) => {
    input.addEventListener("change", updateSummaryTotals);
  });

  updateSummaryTotals();

  // 5. Format Date & Time nicely for Confirmation Screen
  function formatReadableSchedule(dateStr, timeStr) {
    const dt = new Date(`${dateStr}T${timeStr}`);
    if (isNaN(dt.getTime())) return `${dateStr} · ${timeStr}`;

    const datePart = dt.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric"
    });

    const timePart = dt.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });

    return `${datePart} · ${timePart}`;
  }

  // 6. Confirm Booking Submission
  const bookingForm = document.getElementById("bookingForm");
  const bookingAlert = document.getElementById("bookingAlert");

  function showBookingAlert(msg, type) {
    bookingAlert.textContent = msg;
    bookingAlert.className = `alert-box ${type}`;
  }

  bookingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    bookingAlert.className = "alert-box hidden";

    if (!item) {
      showBookingAlert("The item is not available for booking.", "error");
      return;
    }

    const days = calculateBookingDays();
    if (days <= 0) {
      showBookingAlert("Return date and time must be later than the pick-up date and time.", "error");
      return;
    }

    const meetupLocation = document.getElementById("meetupLocation").value;
    const meetupNote = document.getElementById("meetupNote").value.trim();
    const bookingPayload = {
      item_id: item.id,
      pickup_date: pickupDateInput.value,
      pickup_time: pickupTimeInput.value,
      return_date: returnDateInput.value,
      return_time: returnTimeInput.value,
      meetup_location: meetupNote ? `${meetupLocation} (${meetupNote})` : meetupLocation
    };

    confirmBookingBtn.disabled = true;
    confirmBookingBtn.textContent = "Confirming...";

    let booking;
    try {
      booking = await window.CampusHiramAPI.request("/bookings", {
        method: "POST",
        body: bookingPayload
      });
    } catch (error) {
      console.error("Booking submission error:", error);
      showBookingAlert(error.message || "Could not submit booking request.", "error");
      confirmBookingBtn.disabled = false;
      confirmBookingBtn.textContent = "Confirm booking";
      return;
    }

    // Switch Stepper to Step 2: Confirmation
    document.getElementById("step1Label").className = "step-inactive";
    document.getElementById("step2Label").className = "step-active";

    document.getElementById("confirmRefId").textContent = `#${booking.reference_id}`;
    document.getElementById("confirmPickupText").textContent =
      formatReadableSchedule(booking.pickup_date, booking.pickup_time);
    document.getElementById("confirmReturnText").textContent =
      formatReadableSchedule(booking.return_date, booking.return_time);
    document.getElementById("confirmLocationText").textContent = booking.meetup_location;
    document.getElementById("confirmTotalText").innerHTML =
      `&#8369;${Number(booking.total_amount).toFixed(2)}`;
    document.getElementById("confirmDescText").textContent =
      `${item.owner_name} has been notified of your request. Once approved, coordinate your meetup inside the campus.`;

    document.getElementById("bookingFormCard").classList.add("hidden");
    document.getElementById("bookingConfirmedCard").classList.remove("hidden");

    confirmBookingBtn.classList.add("hidden");
    document.getElementById("summaryFooterNote").textContent =
      "Booking request submitted. Awaiting owner approval.";
  });

  async function loadBookingItem() {
    if (!itemId) {
      showBookingAlert("No item was selected.", "error");
      return;
    }
    try {
      item = await window.CampusHiramAPI.request(`/items/${encodeURIComponent(itemId)}`);
      item.owner_first_name = item.owner_first_name || item.owner_name.split(" ")[0];
      document.getElementById("backToItemBtn").href = `pages/item-details.html?id=${item.id}`;
      document.getElementById("summaryItemTitle").textContent = item.title;
      document.getElementById("summaryItemImage").src =
        window.CampusHiramAPI.assetUrl(item.image_url);
      document.getElementById("summaryItemImage").alt = item.title;
      document.getElementById("summaryDailyRate").innerHTML =
        `&#8369;${Number(item.daily_price).toFixed(2)}`;
      document.getElementById("lenderMeetupHint").textContent =
        `Meet in a public area. Message ${item.owner_first_name} to agree on the exact spot.`;
      document.getElementById("confirmMessageBtn").href =
        `pages/messages.html?to=${encodeURIComponent(item.owner_name)}&item=${item.id}`;
      confirmBookingBtn.disabled = false;
      updateSummaryTotals();
    } catch (error) {
      console.error("Failed to load booking item:", error);
      showBookingAlert(error.message || "This item could not be loaded.", "error");
    }
  }

  loadBookingItem();
});