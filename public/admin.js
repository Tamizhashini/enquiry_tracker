const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginFeedback = document.querySelector("#login-feedback");
const dashboardFeedback = document.querySelector("#dashboard-feedback");
const rows = document.querySelector("#enquiry-rows");
const searchInput = document.querySelector("#search-input");
const statusFilter = document.querySelector("#status-filter");
const statusDialog = document.querySelector("#status-dialog");
const statusForm = document.querySelector("#status-form");
const statusFeedback = document.querySelector("#status-feedback");
const notificationButton = document.querySelector("#notification-button");
const notificationCount = document.querySelector("#notification-count");
if (window.location.pathname === "/admin.html" || window.location.pathname === "/admin/") {
  window.history.replaceState(null, "", "/admin");
}
let currentPage = 1;
let pageCount = 1;
let searchTimer;
let editingEnquiry = null;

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
  loginForm.reset();
  setFeedback(loginFeedback, "");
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
    return "Enter your password.";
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
  headerLogoutButton.disabled = true;
  try {
    await request("/api/logout", { method: "POST" });
  } finally {
    showLogin();
    headerLogoutButton.disabled = false;
  }
}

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
      editButton.setAttribute("aria-label", `Edit status for enquiry ENQ-${String(enquiry.id).padStart(4, "0")}`);
      editButton.addEventListener("click", () => openStatusDialog(enquiry));
      actions.append(editButton);
      row.append(actions);
      rows.append(row);
    }
  } catch (error) {
    setFeedback(dashboardFeedback, error.message, "error-message");
  }
}

function openStatusDialog(enquiry) {
  editingEnquiry = enquiry;
  statusForm.elements.namedItem("status").value = enquiry.status;
  document.querySelector("#status-dialog-title").textContent =
    `Edit status for ENQ-${String(enquiry.id).padStart(4, "0")}`;
  setFeedback(statusFeedback, "");
  statusDialog.showModal();
}

document.querySelector("#cancel-status").addEventListener("click", () => statusDialog.close());
statusDialog.addEventListener("close", () => {
  editingEnquiry = null;
});

statusForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!editingEnquiry) return;
  const submitButton = statusForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  try {
    await request(`/api/admin/enquiries/${editingEnquiry.id}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams({ status: statusForm.elements.namedItem("status").value })
    });
    statusDialog.close();
    loadEnquiries();
    setFeedback(dashboardFeedback, "Status updated.", "success-message");
  } catch (error) {
    setFeedback(statusFeedback, error.message, "error-message");
  } finally {
    submitButton.disabled = false;
  }
});

notificationButton.addEventListener("click", () => {
  statusFilter.value = "New";
  currentPage = 1;
  loadEnquiries();
});
setInterval(() => {
  if (!dashboardView.hidden) loadEnquiries();
}, 15000);
checkSession();