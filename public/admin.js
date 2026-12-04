const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginFeedback = document.querySelector("#login-feedback");
const dashboardFeedback = document.querySelector("#dashboard-feedback");
const rows = document.querySelector("#enquiry-rows");
const searchInput = document.querySelector("#search-input");
const statusFilter = document.querySelector("#status-filter");
const editDialog = document.querySelector("#edit-dialog");
const editForm = document.querySelector("#edit-form");
const notificationButton = document.querySelector("#notification-button");
const notificationCount = document.querySelector("#notification-count");
if (window.location.pathname === "/admin.html") {
  window.history.replaceState(null, "", "/admin");
}
let currentPage = 1;
let pageCount = 1;
let searchTimer;

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401) showLogin();
    throw new Error(result.error || "Request failed.");
  }
  return result;
}

const headerLogoutButton = document.querySelector("#header-logout-button");

function showLogin() {
  dashboardView.hidden = true;
  loginView.hidden = false;
  headerLogoutButton.hidden = true;
  notificationButton.hidden = true;
}

function showDashboard() {
  loginView.hidden = true;
  dashboardView.hidden = false;
  headerLogoutButton.hidden = false;
  notificationButton.hidden = false;
  loadEnquiries();
}

function setFeedback(element, message, type = "") {
  element.textContent = message;
  element.className = `form-feedback ${type}`;
}

function getAdminFieldError(input) {
  const value = input.value;
  if (input.type === "password" ? value.length === 0 : !value.trim()) {
    if (input.name === "username") return "Enter your username.";
    if (input.name === "password") return "Enter your password.";
    if (input.name === "name") return "Enter a name.";
    if (input.name === "phone") return "Enter a mobile number.";
    if (input.name === "product") return "Choose a phone.";
    return "Enter a message.";
  }
  if (input.name === "name") {
    if (value.length < input.minLength) return `Enter at least ${input.minLength} characters.`;
    if (!/^[A-Za-z ]*[A-Za-z][A-Za-z ]*$/.test(value)) {
      return "Use English letters and spaces only.";
    }
  }
  if (input.name === "phone") {
    if (!/^[0-9]+$/.test(value)) return "Enter digits only; no spaces or special characters.";
    if (value.length !== 10) return "Enter a 10-digit mobile number.";
    if (!/^[6-9]/.test(value)) return "Mobile number must start with 6, 7, 8, or 9.";
  }
  return "";
}

function updateAdminFieldError(input) {
  const message = getAdminFieldError(input);
  const error = input.closest(".field").querySelector(".field-error");
  input.dataset.validationShown = "true";
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  error.textContent = message;
  return !message;
}

function validateAdminForm(form) {
  let firstInvalid = null;
  for (const input of form.querySelectorAll("input[required], select[required], textarea[required]")) {
    if (!updateAdminFieldError(input) && firstInvalid === null) firstInvalid = input;
  }
  if (firstInvalid) firstInvalid.focus();
  return firstInvalid === null;
}

function clearAdminFormValidation(form) {
  for (const input of form.querySelectorAll("input[required], select[required], textarea[required]")) {
    input.removeAttribute("aria-invalid");
    delete input.dataset.validationShown;
    input.closest(".field").querySelector(".field-error").textContent = "";
  }
}

function setupAdminFormValidation(form, feedback) {
  for (const input of form.querySelectorAll("input[required], select[required], textarea[required]")) {
    input.addEventListener("blur", () => updateAdminFieldError(input));
    const refresh = () => {
      if (input.dataset.validationShown) updateAdminFieldError(input);
      feedback.textContent = "";
      feedback.className = "form-feedback";
    };
    input.addEventListener("input", refresh);
    input.addEventListener("change", refresh);
  }
}

setupAdminFormValidation(loginForm, loginFeedback);
setupAdminFormValidation(editForm, document.querySelector("#edit-feedback"));

async function loadAdminProducts() {
  try {
    const response = await fetch("/api/products", { credentials: "same-origin" });
    if (!response.ok) throw new Error("Could not load phones.");
    const products = await response.json();
    const select = editForm.elements.namedItem("product");
    select.replaceChildren();
    for (const product of products) {
      select.append(new Option(product, product));
    }
  } catch (error) {
    setFeedback(document.querySelector("#edit-feedback"), error.message, "error-message");
  }
}

async function checkSession() {
  try {
    const session = await request("/api/admin/session");
    if (session.authenticated) showDashboard();
    else showLogin();
  } catch {
    showLogin();
  }
}

document.querySelector("#toggle-password").addEventListener("click", (event) => {
  const password = loginForm.elements.namedItem("password");
  const showPassword = password.type === "password";
  password.type = showPassword ? "text" : "password";
  event.currentTarget.textContent = showPassword ? "Hide" : "Show";
  event.currentTarget.setAttribute("aria-label", showPassword ? "Hide password" : "Show password");
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateAdminForm(loginForm)) return;
  const button = loginForm.querySelector("button[type='submit']");
  button.disabled = true;
  setFeedback(loginFeedback, "Signing in...");
  try {
    await request("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(loginForm))
    });
    loginForm.reset();
    showDashboard();
  } catch (error) {
    setFeedback(loginFeedback, error.message, "error-message");
  } finally {
    button.disabled = false;
  }
});

async function logout() {
  try {
    await request("/api/logout", { method: "POST" });
  } finally {
    showLogin();
  }
}

document.querySelector("#logout-button").addEventListener("click", logout);
headerLogoutButton.addEventListener("click", logout);

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    currentPage = 1;
    loadEnquiries();
  }, 250);
});

statusFilter.addEventListener("change", () => {
  currentPage = 1;
  loadEnquiries();
});

document.querySelector("#previous-page").addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage--;
    loadEnquiries();
  }
});

document.querySelector("#next-page").addEventListener("click", () => {
  if (currentPage < pageCount) {
    currentPage++;
    loadEnquiries();
  }
});

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  row.append(cell);
  return cell;
}

async function loadEnquiries() {
  setFeedback(dashboardFeedback, "");
  try {
    const params = new URLSearchParams({ q: searchInput.value, status: statusFilter.value, page: String(currentPage) });
    const result = await request(`/api/admin/enquiries?${params}`);
    rows.replaceChildren();
    document.querySelector("#empty-state").hidden = result.items.length > 0;
    pageCount = Math.max(1, Math.ceil(result.total / result.pageSize));
    document.querySelector("#result-summary").textContent = `${result.total} ${result.total === 1 ? "enquiry" : "enquiries"}`;
    document.querySelector("#page-label").textContent = `Page ${currentPage} of ${pageCount}`;
    if (result.stats) {
      document.querySelector("#stat-all").textContent = result.stats.all;
      document.querySelector("#stat-new").textContent = result.stats.new;
      document.querySelector("#stat-contacted").textContent = result.stats.contacted;
      document.querySelector("#stat-closed").textContent = result.stats.closed;
      const newCount = Number(result.stats.new);
      notificationCount.textContent = newCount > 99 ? "99+" : String(newCount);
      notificationCount.hidden = newCount === 0;
      notificationButton.setAttribute("aria-label", newCount === 1 ? "1 new enquiry" : `${newCount} new enquiries`);
    }
    document.querySelector("#previous-page").disabled = currentPage <= 1;
    document.querySelector("#next-page").disabled = currentPage >= pageCount;

    for (const enquiry of result.items) {
      const row = document.createElement("tr");
      const enquiryNumber = addCell(row, `ENQ-${String(enquiry.id).padStart(4, "0")}`);
      enquiryNumber.className = "enquiry-number";
      addCell(row, enquiry.name);
      addCell(row, enquiry.phone);
      addCell(row, enquiry.product);
      const message = addCell(row, enquiry.message);
      message.className = "message-cell";
      const statusCell = document.createElement("td");
      const statusBadge = document.createElement("span");
      statusBadge.className = `status-badge status-${enquiry.status.toLowerCase()}`;
      statusBadge.textContent = enquiry.status;
      statusCell.append(statusBadge);
      row.append(statusCell);
      addCell(row, new Date(enquiry.createdAt).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      }));
      const actions = document.createElement("td");
      actions.className = "row-actions";
      const editButton = document.createElement("button");
      editButton.className = "text-button";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => openEdit(enquiry));
      const deleteButton = document.createElement("button");
      deleteButton.className = "text-button text-danger";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteEnquiry(enquiry));
      actions.append(editButton, deleteButton);
      row.append(actions);
      rows.append(row);
    }
  } catch (error) {
    setFeedback(dashboardFeedback, error.message, "error-message");
  }
}

async function updateStatus(id, select) {
  select.disabled = true;
  try {
    await request(`/api/admin/enquiries/${id}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams({ status: select.value })
    });
    select.className = `status-select status-${select.value.toLowerCase()}`;
    setFeedback(dashboardFeedback, "Status updated.", "success-message");
  } catch (error) {
    setFeedback(dashboardFeedback, error.message, "error-message");
    loadEnquiries();
  } finally {
    select.disabled = false;
  }
}

function openEdit(enquiry) {
  for (const [key, value] of Object.entries(enquiry)) {
    if (editForm.elements.namedItem(key)) editForm.elements.namedItem(key).value = value;
  }
  clearAdminFormValidation(editForm);
  setFeedback(document.querySelector("#edit-feedback"), "");
  editDialog.showModal();
}

editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateAdminForm(editForm)) return;
  const id = editForm.elements.namedItem("id").value;
  const formData = new FormData(editForm);
  formData.delete("id");
  try {
    await request(`/api/admin/enquiries/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(formData)
    });
    editDialog.close();
    setFeedback(dashboardFeedback, "Enquiry updated.", "success-message");
    loadEnquiries();
  } catch (error) {
    setFeedback(document.querySelector("#edit-feedback"), error.message, "error-message");
  }
});

async function deleteEnquiry(enquiry) {
  if (!window.confirm(`Delete the enquiry from ${enquiry.name}? This cannot be undone.`)) return;
  try {
    await request(`/api/admin/enquiries/${enquiry.id}`, { method: "DELETE" });
    setFeedback(dashboardFeedback, "Enquiry deleted.", "success-message");
    loadEnquiries();
  } catch (error) {
    setFeedback(dashboardFeedback, error.message, "error-message");
  }
}

document.querySelector("#close-dialog").addEventListener("click", () => editDialog.close());
document.querySelector("#cancel-edit").addEventListener("click", () => editDialog.close());
notificationButton.addEventListener("click", () => {
  statusFilter.value = "New";
  currentPage = 1;
  loadEnquiries();
});
setInterval(() => {
  if (!dashboardView.hidden) loadEnquiries();
}, 15000);
loadAdminProducts();
checkSession();