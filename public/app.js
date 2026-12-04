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
const authDraftKey = "enquiry-tracker-auth-draft";
let authDraftWarningShown = false;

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

function getAuthFieldError(input) {
  const value = input.value;
  if (input.validity.valueMissing || (input.type !== "password" && !value.trim())) {
    if (input.name === "name") return "Enter your full name.";
    if (input.name === "phone") return "Enter your mobile number.";
    return "Enter your password.";
  }
  if (input.name === "phone" && !/^[6-9][0-9]{9}$/.test(value)) {
    return "Use 10 digits only, starting with 6-9. No letters, spaces, or special characters.";
  }
  if (input.name === "name") {
    if (value.length < 2) return "Enter at least 2 characters.";
    if (input.validity.patternMismatch) {
      return "Use English letters and spaces only.";
    }
  }
  if (input.type === "password" && input.minLength > 0
      && (value.length < input.minLength
        || !/[A-Z]/.test(value)
        || !/[a-z]/.test(value)
        || !/[0-9]/.test(value)
        || !/[@#$%&*]/.test(value)
        || /\s/.test(value))) {
    return "Use 8+ characters with uppercase, lowercase, a number, one of @ # $ % & *, and no spaces.";
  }
  return "";
}

function updateAuthFieldError(input) {
  const message = getAuthFieldError(input);
  input.dataset.validationShown = "true";
  return setInlineFieldError(input, message);
}

function setInlineFieldError(input, message) {
  const field = input.closest(".field, .consent-field");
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

function setupAuthFormValidation(form, feedback) {
  for (const input of form.querySelectorAll("input[required]")) {
    input.addEventListener("blur", () => updateAuthFieldError(input));
    input.addEventListener("input", () => {
      if (input.dataset.validationShown) updateAuthFieldError(input);
      feedback.textContent = "";
      feedback.className = "form-feedback";
    });
  }
}

function showAuthDraftStorageWarning() {
  if (authDraftWarningShown) return;
  authDraftWarningShown = true;
  const feedback = loginForm.hidden ? registerFeedback : loginFeedback;
  feedback.textContent = "Form details could not be saved for refresh.";
  feedback.className = "form-feedback error-message";
}

function saveAuthDraft() {
  const draft = {
    mode: loginForm.hidden ? "register" : "login",
    registerName: registerForm.elements.namedItem("name").value,
    registerPhone: registerForm.elements.namedItem("phone").value,
    loginPhone: loginForm.elements.namedItem("phone").value
  };
  try {
    sessionStorage.setItem(authDraftKey, JSON.stringify(draft));
  } catch {
    showAuthDraftStorageWarning();
  }
}

function restoreAuthDraft() {
  let draft;
  try {
    const saved = sessionStorage.getItem(authDraftKey);
    if (!saved) return;
    draft = JSON.parse(saved);
  } catch {
    showAuthDraftStorageWarning();
    return;
  }

  if (!draft || !["register", "login"].includes(draft.mode)) {
    showAuthDraftStorageWarning();
    return;
  }
  if (typeof draft.registerName === "string") {
    registerForm.elements.namedItem("name").value = draft.registerName;
  }
  if (typeof draft.registerPhone === "string") {
    registerForm.elements.namedItem("phone").value = draft.registerPhone;
  }
  if (typeof draft.loginPhone === "string") {
    loginForm.elements.namedItem("phone").value = draft.loginPhone;
  }
  if (draft.mode === "login") loginTab.click();
}

function clearAuthDraft() {
  try {
    sessionStorage.removeItem(authDraftKey);
  } catch {
    showAuthDraftStorageWarning();
  }
}

function getEnquiryFieldError(input) {
  const value = input.value;
  if (input.type === "checkbox") {
    return input.checked ? "" : "Please consent to being contacted.";
  }
  if (!value.trim()) {
    if (input.name === "firstName") return "Enter your first name.";
    if (input.name === "lastName") return "Enter your last name.";
    if (input.name === "phone") return "Enter your mobile number.";
    if (input.name === "product") return "Choose a phone.";
    return "Enter a message.";
  }
  if (input.name === "firstName" || input.name === "lastName") {
    if (value.length < input.minLength) return `Enter at least ${input.minLength} characters.`;
    if (!/^[A-Za-z ]*[A-Za-z][A-Za-z ]*$/.test(value)) {
      return "Use English letters and spaces only.";
    }
  }
  if (input.name === "phone" && !/^[6-9][0-9]{9}$/.test(value)) {
    return "Use 10 digits only, starting with 6-9. No letters, spaces, or special characters.";
  }
  if (input.name === "message" && value.length > 1000) {
    return "Message must be 1 to 1000 characters.";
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
    input.closest(".field, .consent-field").querySelector(".field-error").textContent = "";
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
registerForm.addEventListener("input", saveAuthDraft);
loginForm.addEventListener("input", saveAuthDraft);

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
  saveAuthDraft();
});

loginTab.addEventListener("click", () => {
  loginTab.classList.add("active");
  registerTab.classList.remove("active");
  loginForm.hidden = false;
  registerForm.hidden = true;
  saveAuthDraft();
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
    await customerRequest("/api/customer/register", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(registerForm))
    });
    registerForm.reset();
    clearAuthFormValidation(registerForm);
    clearAuthDraft();
    setCustomerView(true);
  } catch (error) {
    registerFeedback.textContent = error.message;
    registerFeedback.className = "form-feedback error-message";
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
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
    clearAuthDraft();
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
    if (session.authenticated) clearAuthDraft();
    setCustomerView(session.authenticated);
  } catch {
    setCustomerView(false);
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

restoreAuthDraft();
loadCustomerProducts();
checkCustomerSession();