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
let customerLogoutRequest = null;
let initialRootRoute = window.location.pathname === "/";
if (initialRootRoute) window.history.replaceState(null, "", "/register");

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
    const trigger = document.querySelector("#customer-product-trigger");
    const label = document.querySelector("#customer-product-label");
    const menu = document.querySelector("#customer-product-menu");
    const hiddenInput = document.querySelector("#customer-product");
    label.textContent = "Select a phone";
    menu.replaceChildren();
    for (const product of products) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "product-option";
      option.setAttribute("role", "option");
      option.dataset.id = product.id;
      option.textContent = product.name;
      option.addEventListener("click", () => {
        hiddenInput.value = product.id;
        label.textContent = product.name;
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        trigger.classList.remove("active");
        if (hiddenInput.dataset.validationShown) updateEnquiryFieldError(hiddenInput);
        formFeedback.textContent = "";
        formFeedback.className = "form-feedback";
      });
      menu.append(option);
    }
    trigger.addEventListener("click", () => {
      menu.hidden = !menu.hidden;
      trigger.setAttribute("aria-expanded", String(!menu.hidden));
      trigger.classList.toggle("active", !menu.hidden);
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".product-picker")) {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        trigger.classList.remove("active");
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        trigger.classList.remove("active");
      }
    });
  } catch (error) {
    document.querySelector("#customer-product-label").textContent = "Phones could not be loaded";
  }
}

function setCustomerView(signedIn) {
  authView.hidden = signedIn;
  formView.hidden = !signedIn;
  document.querySelector("#header-login-link").hidden = signedIn;
  document.querySelector("#header-signup-link").hidden = signedIn;
  logoutButton.hidden = !signedIn;
}

function selectAuthTab(mode) {
  const registering = mode === "register";
  registerTab.classList.toggle("active", registering);
  loginTab.classList.toggle("active", !registering);
  registerForm.hidden = !registering;
  loginForm.hidden = registering;
}

function renderCustomerRoute() {
  const route = window.location.pathname;
  if (route === "/enquiry") {
    authView.hidden = true;
    formView.hidden = true;
    document.querySelector("#header-login-link").hidden = true;
    document.querySelector("#header-signup-link").hidden = true;
    logoutButton.hidden = true;
    return;
  }
  setCustomerView(false);
  selectAuthTab(route === "/login" ? "login" : "register");
}

function navigateCustomerRoute(route, replace = false) {
  if (window.location.pathname !== route) {
    const updateHistory = replace ? "replaceState" : "pushState";
    window.history[updateHistory](null, "", route);
  }
  renderCustomerRoute();
}

function showAuthTab(mode) {
  navigateCustomerRoute(mode === "register" ? "/register" : "/login");
  authView.scrollIntoView({ behavior: "smooth", block: "start" });
}

function getMobileNumberError(value) {
  if (!/^[0-9]+$/.test(value)) return "Enter digits only; no spaces or special characters.";
  if (value.length !== 10) return "Enter a 10-digit mobile number.";
  if (!/^[6-9]/.test(value)) return "Mobile number must start with 6, 7, 8, or 9.";
  return "";
}

function getAuthFieldError(input) {
  const value = input.value;
  if (input.validity.valueMissing || (input.type !== "password" && !value.trim())) {
    if (input.name === "name") return "Enter your full name.";
    if (input.name === "phone") return "Enter your mobile number.";
    return "Enter your password.";
  }
  if (input.name === "phone") return getMobileNumberError(value);
  if (input.name === "name") {
    if (value.length < 2) return "Enter at least 2 characters.";
    if (input.validity.patternMismatch) {
      return "Use English letters and spaces only.";
    }
  }
  if (input.type === "password" && input.minLength > 0) {
    if (value.length < input.minLength) return `Use at least ${input.minLength} characters.`;
    if (!/[A-Z]/.test(value)) return "Add at least one uppercase letter.";
    if (!/[a-z]/.test(value)) return "Add at least one lowercase letter.";
    if (!/[0-9]/.test(value)) return "Add at least one number.";
    if (!/[@#$%&*]/.test(value)) return "Add at least one special character: @, #, $, %, &, or *.";
    if (/\s/.test(value)) return "Do not include spaces.";
  }
  return "";
}

function updateAuthFieldError(input) {
  const message = getAuthFieldError(input);
  input.dataset.validationShown = "true";
  return setInlineFieldError(input, message);
}

function setInlineFieldError(input, message) {
  const field = input.closest(".field");
  const error = field.querySelector(".field-error");
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  error.textContent = message;
  return !message;
}

function validateAuthForm(form) {
  let firstInvalid = null;
  for (const input of form.querySelectorAll("input[required]")) {
    if (!updateAuthFieldError(input) && firstInvalid === null) {
      firstInvalid = input;
    }
  }
  if (firstInvalid) firstInvalid.focus();
  return firstInvalid === null;
}

function clearAuthFormValidation(form) {
  for (const input of form.querySelectorAll("input[required]")) {
    input.removeAttribute("aria-invalid");
    delete input.dataset.validationShown;
    input.closest(".field").querySelector(".field-error").textContent = "";
  }
}

function clearCustomerAuthValues() {
  registerForm.reset();
  loginForm.reset();
  for (const input of document.querySelectorAll("#customer-auth-view input[required]")) {
    input.readOnly = true;
  }
  clearAuthFormValidation(registerForm);
  clearAuthFormValidation(loginForm);
  registerFeedback.textContent = "";
  loginFeedback.textContent = "";
}

window.addEventListener("pageshow", clearCustomerAuthValues);

function setupAuthFormValidation(form, feedback) {
  for (const input of form.querySelectorAll("input[required]")) {
    input.addEventListener("focus", () => {
      input.readOnly = false;
    });
    input.addEventListener("blur", () => updateAuthFieldError(input));
    input.addEventListener("input", () => {
      if (input.dataset.validationShown) updateAuthFieldError(input);
      feedback.textContent = "";
      feedback.className = "form-feedback";
    });
  }
}

function getEnquiryFieldError(input) {
  const value = input.value;
  if (!value.trim()) {
    if (input.name === "firstName") return "Enter your first name.";
    if (input.name === "lastName") return "Enter your last name.";
    if (input.name === "phone") return "Enter your mobile number.";
    if (input.name === "product") return "Choose a phone.";
    return "Enter enquiry details.";
  }
  if (input.name === "firstName" || input.name === "lastName") {
    if (value.length < input.minLength) return `Enter at least ${input.minLength} characters.`;
    if (!/^[A-Za-z ]*[A-Za-z][A-Za-z ]*$/.test(value)) {
      return "Use English letters and spaces only.";
    }
  }
  if (input.name === "phone") return getMobileNumberError(value);
  if (input.name === "message") {
    if (value.trim().length < 10) return "Enter at least 10 characters.";
    if (value.length > 1000) return "Enquiry details must be 1000 characters or fewer.";
  }
  return "";
}

function updateEnquiryFieldError(input) {
  let message = getEnquiryFieldError(input);
  if (!message && input.name === "lastName"
      && `${firstNameInput.value} ${lastNameInput.value}`.length > 100) {
    message = "Full name must be 100 characters or fewer.";
  }
  input.dataset.validationShown = "true";
  return setInlineFieldError(input, message);
}

function validateEnquiryForm() {
  let firstInvalid = null;
  for (const input of enquiryForm.querySelectorAll("input[required], select[required], textarea[required]")) {
    if (!updateEnquiryFieldError(input) && firstInvalid === null) {
      firstInvalid = input;
    }
  }
  fullNameInput.value = `${firstNameInput.value} ${lastNameInput.value}`;
  if (firstInvalid) firstInvalid.focus();
  return firstInvalid === null;
}

function clearEnquiryFormValidation() {
  for (const input of enquiryForm.querySelectorAll("input[required], select[required], textarea[required]")) {
    input.removeAttribute("aria-invalid");
    delete input.dataset.validationShown;
    input.closest(".field").querySelector(".field-error").textContent = "";
  }
}

function setupEnquiryValidation() {
  const fields = enquiryForm.querySelectorAll("input[required], select[required], textarea[required]");
  for (const input of fields) {
    input.addEventListener("blur", () => updateEnquiryFieldError(input));
    const refreshErrors = () => {
      if (input.dataset.validationShown) updateEnquiryFieldError(input);
      if (input.name === "firstName" && lastNameInput.dataset.validationShown) {
        updateEnquiryFieldError(lastNameInput);
      }
      if (input.name === "lastName" && firstNameInput.dataset.validationShown) {
        updateEnquiryFieldError(firstNameInput);
      }
      formFeedback.textContent = "";
      formFeedback.className = "form-feedback";
    };
    input.addEventListener("input", refreshErrors);
    input.addEventListener("change", refreshErrors);
  }
}

setupAuthFormValidation(registerForm, registerFeedback);
setupAuthFormValidation(loginForm, loginFeedback);
setupEnquiryValidation();

document.querySelector("#header-login-link").addEventListener("click", (event) => {
  event.preventDefault();
  showAuthTab("login");
});

document.querySelector("#header-signup-link").addEventListener("click", (event) => {
  event.preventDefault();
  showAuthTab("register");
});

registerTab.addEventListener("click", () => {
  showAuthTab("register");
});

loginTab.addEventListener("click", () => {
  showAuthTab("login");
});

window.addEventListener("popstate", () => {
  renderCustomerRoute();
  checkCustomerSession();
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
  if (!validateAuthForm(registerForm)) return;
  registerFeedback.textContent = "Creating account...";
  registerFeedback.className = "form-feedback";
  try {
    const result = await customerRequest("/api/customer/register", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(registerForm))
    });
    const registeredPhone = registerForm.elements.namedItem("phone").value;
    registerForm.reset();
    clearAuthFormValidation(registerForm);
    loginForm.reset();
    clearAuthFormValidation(loginForm);
    loginForm.elements.namedItem("phone").value = registeredPhone;
    registerFeedback.textContent = "";
    navigateCustomerRoute("/login");
    loginFeedback.textContent = result.message;
    loginFeedback.className = "form-feedback success-message";
  } catch (error) {
    registerFeedback.textContent = error.message;
    registerFeedback.className = "form-feedback error-message";
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (customerLogoutRequest) await customerLogoutRequest;
  if (!validateAuthForm(loginForm)) return;
  loginFeedback.textContent = "Signing in...";
  loginFeedback.className = "form-feedback";
  try {
    await customerRequest("/api/customer/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(loginForm))
    });
    loginForm.reset();
    clearAuthFormValidation(loginForm);
    navigateCustomerRoute("/enquiry");
    setCustomerView(true);
  } catch (error) {
    loginFeedback.textContent = error.message;
    loginFeedback.className = "form-feedback error-message";
  }
});

logoutButton.addEventListener("click", () => {
  logoutButton.disabled = true;
  loginFeedback.textContent = "Signing out...";
  loginFeedback.className = "form-feedback";
  navigateCustomerRoute("/login", true);
  customerLogoutRequest = customerRequest("/api/customer/logout", { method: "POST" })
    .then(() => {
      loginFeedback.textContent = "Signed out.";
      loginFeedback.className = "form-feedback success-message";
    })
    .catch((error) => {
      loginFeedback.textContent = `Could not complete sign out: ${error.message}`;
      loginFeedback.className = "form-feedback error-message";
    })
    .finally(() => {
      logoutButton.disabled = false;
      customerLogoutRequest = null;
    });
});

async function checkCustomerSession() {
  const requestedRoute = window.location.pathname;
  const wasInitialRootRoute = initialRootRoute;
  initialRootRoute = false;
  try {
    const session = await customerRequest("/api/customer/session");
    if (window.location.pathname !== requestedRoute) return;
    if (wasInitialRootRoute && requestedRoute === "/register") {
      navigateCustomerRoute(session.authenticated ? "/enquiry" : "/register", true);
      if (session.authenticated) setCustomerView(true);
    } else if (requestedRoute === "/enquiry") {
      if (session.authenticated) setCustomerView(true);
      else navigateCustomerRoute("/login", true);
    } else {
      renderCustomerRoute();
    }
  } catch {
    if (window.location.pathname !== requestedRoute) return;
    if (requestedRoute === "/enquiry") navigateCustomerRoute("/login", true);
    else renderCustomerRoute();
  }
}

enquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateEnquiryForm()) return;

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
    clearEnquiryFormValidation();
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

renderCustomerRoute();
loadCustomerProducts();
checkCustomerSession();