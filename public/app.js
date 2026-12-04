const authView = document.querySelector("#customer-auth-view");
const formView = document.querySelector("#customer-form-view");
const registerForm = document.querySelector("#customer-register-form");
const loginForm = document.querySelector("#customer-login-form");
const registerTab = document.querySelector("#register-tab");
const loginTab = document.querySelector("#login-tab");
const registerFeedback = document.querySelector("#register-feedback");
const loginFeedback = document.querySelector("#customer-login-feedback");
const logoutButton = document.querySelector("#customer-logout-button");
const enquiryForm = document.querySelector("#enquiry-form");
const formFeedback = document.querySelector("#form-feedback");
const firstNameInput = document.querySelector("#first-name");
const lastNameInput = document.querySelector("#last-name");
const fullNameInput = document.querySelector("#full-name");
const phoneInput = enquiryForm.elements.namedItem("phone");

document.querySelector("#year").textContent = new Date().getFullYear();

const message = document.querySelector("#message");
const messageCount = document.querySelector("#message-count");
message.addEventListener("input", () => {
  messageCount.textContent = String(message.value.length);
});

async function customerRequest(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}

async function loadCustomerProducts() {
  try {
    const products = await customerRequest("/api/products");
    const select = document.querySelector("#customer-product");
    select.replaceChildren(new Option("Select a phone", "", true, true));
    for (const product of products) {
      select.append(new Option(product, product));
    }
  } catch (error) {
    const select = document.querySelector("#customer-product");
    select.replaceChildren(new Option("Phones could not be loaded", "", true, true));
  }
}

function setCustomerView(signedIn) {
  authView.hidden = signedIn;
  formView.hidden = !signedIn;
  document.querySelector("#header-login-link").hidden = signedIn;
  document.querySelector("#header-signup-link").hidden = signedIn;
}

function showAuthTab(mode) {
  setCustomerView(false);
  if (mode === "register") registerTab.click();
  else loginTab.click();
  authView.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelector("#header-login-link").addEventListener("click", (event) => {
  event.preventDefault();
  showAuthTab("login");
});

document.querySelector("#header-signup-link").addEventListener("click", (event) => {
  event.preventDefault();
  showAuthTab("register");
});

registerTab.addEventListener("click", () => {
  registerTab.classList.add("active");
  loginTab.classList.remove("active");
  registerForm.hidden = false;
  loginForm.hidden = true;
});

loginTab.addEventListener("click", () => {
  loginTab.classList.add("active");
  registerTab.classList.remove("active");
  loginForm.hidden = false;
  registerForm.hidden = true;
});

for (const toggle of document.querySelectorAll("[data-toggle-password]")) {
  toggle.addEventListener("click", (event) => {
    const input = event.currentTarget.parentElement.querySelector("input");
    const showPassword = input.type === "password";
    input.type = showPassword ? "text" : "password";
    event.currentTarget.textContent = showPassword ? "Hide" : "Show";
  });
}

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  registerFeedback.textContent = "Creating account...";
  registerFeedback.className = "form-feedback";
  try {
    await customerRequest("/api/customer/register", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(registerForm))
    });
    registerForm.reset();
    setCustomerView(true);
  } catch (error) {
    registerFeedback.textContent = error.message;
    registerFeedback.className = "form-feedback error-message";
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginFeedback.textContent = "Signing in...";
  loginFeedback.className = "form-feedback";
  try {
    await customerRequest("/api/customer/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(loginForm))
    });
    loginForm.reset();
    setCustomerView(true);
  } catch (error) {
    loginFeedback.textContent = error.message;
    loginFeedback.className = "form-feedback error-message";
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await customerRequest("/api/customer/logout", { method: "POST" });
  } finally {
    setCustomerView(false);
  }
});

async function checkCustomerSession() {
  try {
    const session = await customerRequest("/api/customer/session");
    setCustomerView(session.authenticated);
  } catch {
    setCustomerView(false);
  }
}

firstNameInput.addEventListener("input", () => firstNameInput.setCustomValidity(""));
lastNameInput.addEventListener("input", () => lastNameInput.setCustomValidity(""));
phoneInput.addEventListener("input", () => phoneInput.setCustomValidity(""));

enquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const firstName = firstNameInput.value.trim();
  const lastName = lastNameInput.value.trim();
  const name = `${firstName} ${lastName}`.trim();
  const phone = phoneInput.value.trim();
  fullNameInput.value = name;
  firstNameInput.setCustomValidity("");
  lastNameInput.setCustomValidity("");
  phoneInput.setCustomValidity("");

  if (!/^(?=.{2,100}$)[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(name)) {
    firstNameInput.setCustomValidity("Enter a valid name using letters and name punctuation.");
  }
  if (!/^[0-9]{10}$/.test(phone)) {
    phoneInput.setCustomValidity("Enter exactly 10 digits without spaces or a country code.");
  }

  if (!enquiryForm.reportValidity()) return;

  const submitButton = enquiryForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  formFeedback.textContent = "Sending your enquiry...";
  formFeedback.className = "form-feedback";

  try {
    const response = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(enquiryForm))
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "We could not send your enquiry.");
    enquiryForm.reset();
    messageCount.textContent = "0";
    formFeedback.textContent = "Success! Your enquiry has been submitted. Our team will contact you soon.";
    formFeedback.className = "form-feedback success-message";
  } catch (error) {
    formFeedback.textContent = error.message || "Could not reach the server. Please try again.";
    formFeedback.classList.add("error-message");
  } finally {
    submitButton.disabled = false;
  }
});

loadCustomerProducts();
checkCustomerSession();