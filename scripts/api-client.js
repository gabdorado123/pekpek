(function () {
  const API_ORIGIN =
    window.location.protocol === "file:"
      ? "http://localhost:3000/api"
      : `${window.location.origin}/api`;
  const API_BASE = API_ORIGIN;
  const TOKEN_KEY = "campushiram_auth_token";

  class ApiError extends Error {
    constructor(message, status, payload) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.payload = payload;
    }
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const body = options.body;
    const isFormData = body instanceof FormData;
    const init = { ...options, headers };

    if (body && !isFormData && typeof body !== "string") {
      headers.set("Content-Type", "application/json");
      init.body = JSON.stringify(body);
    }

    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let response;
    try {
      response = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, init);
    } catch {
      throw new ApiError("Could not connect to the CampusHiram server. Check that it is running.", 0);
    }
    const responseText = response.status === 204 ? "" : await response.text();
    let payload = null;
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        throw new ApiError("The server returned an invalid response.", response.status);
      }
    }
    if (!response.ok) {
      throw new ApiError(payload?.message || "The request could not be completed.", response.status, payload);
    }
    return payload;
  }

  function saveSession(token, user) {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    if (user) {
      localStorage.setItem("campushiram_user", JSON.stringify(user));
      localStorage.setItem("campushiram_new_user", JSON.stringify({
        ...user,
        fullName: user.fullName || user.full_name
      }));
      if (user.email_verified) localStorage.setItem("campushiram_email_verified", "true");
      else localStorage.removeItem("campushiram_email_verified");
      if (user.registration_form_submitted) {
        localStorage.setItem("campushiram_reg_form_status", JSON.stringify({
          submitted: true,
          fileName: user.registration_form_name || ""
        }));
      } else {
        localStorage.removeItem("campushiram_reg_form_status");
      }
    }
  }

  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("campushiram_user");
    localStorage.removeItem("campushiram_new_user");
    localStorage.removeItem("campushiram_email_verified");
    localStorage.removeItem("campushiram_reg_form_status");
  }

  function assetUrl(url) {
    if (typeof url !== "string" || !url.startsWith("/")) return url;
    const apiOrigin = new URL(API_ORIGIN).origin;
    return apiOrigin === window.location.origin ? url : `${apiOrigin}${url}`;
  }

  window.CampusHiramAPI = { ApiError, request, saveSession, clearSession, assetUrl };
})();
