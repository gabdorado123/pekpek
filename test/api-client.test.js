const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    }
  };
}

test("saving a new unverified account clears prior registration status", () => {
  const localStorage = createStorage();
  const window = {
    location: { protocol: "http:", origin: "http://localhost:3000" }
  };
  localStorage.setItem("campushiram_reg_form_status", '{"submitted":true}');
  localStorage.setItem("campushiram_email_verified", "true");

  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "..", "scripts", "api-client.js"), "utf8"),
    { window, localStorage, sessionStorage: createStorage() }
  );

  window.CampusHiramAPI.saveSession(null, {
    email: "student@rtu.edu.ph",
    email_verified: false,
    registration_form_submitted: false
  });

  assert.equal(localStorage.getItem("campushiram_reg_form_status"), null);
  assert.equal(localStorage.getItem("campushiram_email_verified"), null);
});
