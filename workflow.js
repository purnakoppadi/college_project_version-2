// ============================================
// Workflow Queue — Main JavaScript
// ============================================

let students = [];
let currentFilter = "all";
let searchQuery = "";
let selectedBranch = "all";
let isLoading = false;

const BRANCHES = ["all", "CSE", "AIML", "CIC"];
const IST_TIMEZONE = "Asia/Kolkata";

// ============================================
// UTILITIES
// ============================================

function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const toast = document.createElement("div");
  const icon = type === "success" ? "✓" : "!";
  const className = type === "success" ? "toast--success" : "toast--error";
  toast.className = `toast ${className}`;
  toast.innerHTML = `<span class="toast__icon">${icon}</span> ${message}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "toast-out 0.3s ease forwards";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function normalizeString(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeBranch(value) {
  return String(value || "").trim().toUpperCase();
}

function isStepComplete(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const str = value.toUpperCase();
    return str === "TRUE" || str === "YES";
  }
  return !!value;
}

function getStatus(student) {
  const steps = [
    isStepComplete(student.Reported || student.reported),
    isStepComplete(student.PhoneStep || student.phoneStep),
    isStepComplete(student.ScanningStep || student.scanningStep),
    isStepComplete(student.FinalVerification || student.finalVerification)
  ];
  const completedCount = steps.filter(Boolean).length;
  if (completedCount === 0) return "Pending";
  if (completedCount === 4) return "Completed";
  return "In Progress";
}

function getStatusClass(status) {
  switch (status) {
    case "Completed":
      return "status-badge--completed";
    case "In Progress":
      return "status-badge--progress";
    default:
      return "status-badge--pending";
  }
}

function formatPhone(phone) {
  if (!phone) return "—";
  return String(phone).trim();
}

function parseTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  const date = new Date(value);
  if (!isNaN(date.getTime())) return date;
  const raw = String(value).trim();
  const match = raw.match(/(\d{1,2}):(\d{2})\s*(am|pm)/i);
  if (!match) return null;
  const now = new Date();
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toLowerCase();
  if (period === "pm" && hours < 12) hours += 12;
  if (period === "am" && hours === 12) hours = 0;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
}

function formatDateTime(value) {
  if (!value) return "—";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) {
      const formattedPattern = /^\d{1,2}\s+[A-Za-z]{3},\s*\d{1,2}:\d{2}\s*(am|pm)$/i;
      if (formattedPattern.test(trimmed)) {
        return trimmed.replace(/\bAM\b|\bPM\b/g, (match) => match.toLowerCase());
      }
    }
  }
  const date = parseTimestamp(value);
  if (!date) return "—";
  const datePart = date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: IST_TIMEZONE
  });
  const timePart = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: IST_TIMEZONE
  }).toLowerCase();
  return `${datePart}, ${timePart}`;
}

function updateDateTime() {
  const el = document.getElementById("navbar-datetime");
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleString("en-IN", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: IST_TIMEZONE
  });
}

// ============================================
// WORKFLOW LOGIC
// ============================================

function getWorkflowState(student) {
  const reported = isStepComplete(student.Reported || student.reported);
  const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
  const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
  const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);

  return {
    canReport: !reported,
    canPhone: reported && !phoneStep,
    canScan: phoneStep && !scanningStep,
    canVerify: scanningStep && !finalVerification
  };
}

function renderStepCell(completed, timestamp) {
  if (completed) {
    const time = formatDateTime(timestamp) || "—";
    return `
      <div class="step-status step-status--done">
        <span class="step-icon">✅</span>
        <span class="step-time">${time}</span>
      </div>
    `;
  }

  return `<div class="step-status step-status--pending">— Pending</div>`;
}

function renderPhoneCell(studentPhone, parentPhone, phoneStep, phoneStepTime) {
  const time = phoneStep ? (formatDateTime(phoneStepTime) || "—") : "";
  const timeClass = phoneStep ? "phone-row phone-row--time" : "phone-row phone-row--pending";

  return `
    <div class="phone-cell">
      <div class="phone-row">
        <span class="phone-icon">📞</span>
        <span class="phone-value">${formatPhone(studentPhone)}</span>
      </div>
      <div class="phone-row">
        <span class="phone-icon">👨‍👩‍👧</span>
        <span class="phone-value">${formatPhone(parentPhone)}</span>
      </div>
      <div class="${timeClass}">
        ${phoneStep ? `✅ ${time}` : "— Pending"}
      </div>
    </div>
  `;
}

// ============================================
// FILTERING & RENDERING
// ============================================

function filterStudents(list = students) {
  const query = normalizeString(searchQuery);
  const branchFilter = normalizeBranch(selectedBranch);

  return list.filter((student) => {
    const status = getStatus(student);
    if (currentFilter !== "all" && status !== currentFilter) return false;

    const branchValue = normalizeBranch(student.Branch || student.branch);
    if (branchFilter !== "ALL" && branchValue !== branchFilter) return false;

    if (!query) return true;

    const name = normalizeString(student.Name || student.name);
    const rank = normalizeString(student.Rank || student.rank);
    const branch = normalizeString(student.Branch || student.branch);
    const studentPhone = normalizeString(student.StudentPhone || student.studentPhone);
    const parentPhone = normalizeString(student.ParentPhone || student.parentPhone);

    return [name, rank, branch, studentPhone, parentPhone].some((value) =>
      value.includes(query)
    );
  });
}

function renderStudents(list) {
  const tbody = document.getElementById("student-tbody");
  const countEl = document.getElementById("student-count");
  if (!tbody || !countEl) return;

  countEl.textContent = `${list.length} student records shown`;

  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8">
          <div class="empty-state">
            <div class="empty-state__icon">🔍</div>
            <div class="empty-state__text">No students found</div>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  const rows = list
    .map((student) => {
      const status = getStatus(student);
      const statusClass = getStatusClass(status);
      const name = student.Name || student.name || "";
      const rank = student.Rank || student.rank || "";
      const branch = student.Branch || student.branch || "";
      const branchKey = normalizeBranch(branch).toLowerCase();
      const branchClass = branchKey ? `cell-branch cell-branch--${branchKey}` : "cell-branch";
      const reported = isStepComplete(student.Reported || student.reported);
      const reportedTime = student.ReportedTime || student.reportedTime || "";
      const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
      const phoneStepTime = student.PhoneStepTime || student.phoneStepTime || "";
      const studentPhone = student.StudentPhone || student.studentPhone || "";
      const parentPhone = student.ParentPhone || student.parentPhone || "";
      const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
      const scanningStepTime = student.ScanningStepTime || student.scanningStepTime || "";
      const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);
      const finalVerificationTime = student.FinalVerificationTime || student.finalVerificationTime || "";

      const workflow = getWorkflowState(student);
      const reportClass = reported
        ? "btn btn--sm btn--action btn--completed"
        : workflow.canReport
          ? "btn btn--sm btn--action btn--active"
          : "btn btn--sm btn--action btn--disabled";
      const phoneClass = phoneStep
        ? "btn btn--sm btn--action btn--completed"
        : workflow.canPhone
          ? "btn btn--sm btn--action btn--active"
          : "btn btn--sm btn--action btn--disabled";
      const scanClass = scanningStep
        ? "btn btn--sm btn--action btn--completed"
        : workflow.canScan
          ? "btn btn--sm btn--action btn--active"
          : "btn btn--sm btn--action btn--disabled";
      const verifyClass = finalVerification
        ? "btn btn--sm btn--action btn--completed"
        : workflow.canVerify
          ? "btn btn--sm btn--action btn--active"
          : "btn btn--sm btn--action btn--disabled";

      return `
        <tr class="student-row student-row--${status.toLowerCase().replace(" ", "-")}">
          <td>
            <div class="cell-name">
              <div class="cell-name__text">${name || "—"}</div>
              <div class="cell-name__meta">Rank: ${rank || "—"}</div>
            </div>
          </td>
          <td><span class="${branchClass}">${branch || "—"}</span></td>
          <td>${renderStepCell(reported, reportedTime)}</td>
          <td>${renderPhoneCell(studentPhone, parentPhone, phoneStep, phoneStepTime)}</td>
          <td>${renderStepCell(scanningStep, scanningStepTime)}</td>
          <td>${renderStepCell(finalVerification, finalVerificationTime)}</td>
          <td>
            <span class="status-badge ${statusClass}">
              <span class="status-badge__dot"></span>
              ${status}
            </span>
          </td>
          <td>
            <div class="action-btns">
              <button class="${reportClass}" data-action="report" data-rank="${rank}" onclick="markArrived('${rank}')" ${!workflow.canReport ? "disabled" : ""} title="Mark student as arrived">
                ${reported ? "✓ Arrived" : "Mark Arrived"}
              </button>
              <button class="${phoneClass}" data-action="phone" data-rank="${rank}" onclick="completePhoneStep('${rank}')" ${!workflow.canPhone ? "disabled" : ""} title="Collect phone numbers">
                ${phoneStep ? "✓ Phone" : "Phone Step"}
              </button>
              <button class="${scanClass}" data-action="scan" data-rank="${rank}" onclick="completeScan('${rank}')" ${!workflow.canScan ? "disabled" : ""} title="Mark documents scanned">
                ${scanningStep ? "✓ Scan" : "Scan Complete"}
              </button>
              <button class="${verifyClass}" data-action="verify" data-rank="${rank}" onclick="completeFinal('${rank}')" ${!workflow.canVerify ? "disabled" : ""} title="Mark as verified">
                ${finalVerification ? "✓ Verify" : "Final Verify"}
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.innerHTML = rows;
  tbody.classList.remove("table-fade");
  void tbody.offsetWidth;
  tbody.classList.add("table-fade");
}

function updateDashboard() {
  const filtered = filterStudents(students);
  renderStudents(filtered);
}

// ============================================
// WORKFLOW HANDLERS
// ============================================

function setActionButtonLoading(rank, action, isLoading) {
  const button = document.querySelector(
    `button[data-action="${action}"][data-rank="${rank}"]`
  );
  if (!button) return;

  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = "Updating...";
    button.classList.add("btn--loading");
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.classList.remove("btn--loading");
  }
}

async function markArrived(rank) {
  try {
    const student = students.find(s => (s.Rank || s.rank) == rank);
    if (!student) return;

    const reported = isStepComplete(student.Reported || student.reported);
    if (reported) return;

    setActionButtonLoading(rank, "report", true);
    const result = await updateWorkflowStep(rank, "reported", true);
    if (result.success) {
      student.Reported = true;
      student.Status = getStatus(student);
      showToast(`✓ ${student.Name || student.name} marked as arrived`);
      updateDashboard();
      setTimeout(() => {
        loadStudents({ silent: true });
      }, 1500);
    } else {
      setActionButtonLoading(rank, "report", false);
      showToast(result.error || "Failed to update student.", "error");
    }
  } catch (error) {
    console.error("markArrived error:", error);
    setActionButtonLoading(rank, "report", false);
    showToast("Unexpected error. Please try again.", "error");
  }
}

async function completePhoneStep(rank, studentPhone, parentPhone) {
  try {
    const student = students.find(s => (s.Rank || s.rank) == rank);
    if (!student) return;

    const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
    if (phoneStep) return;

    if (!studentPhone || !parentPhone) {
      openPhoneModal(rank);
      return;
    }

    setActionButtonLoading(rank, "phone", true);
    const result = await updateWorkflowStep(rank, "phoneStep", true, studentPhone, parentPhone);
    if (result.success) {
      student.PhoneStep = true;
      student.StudentPhone = studentPhone;
      student.ParentPhone = parentPhone;
      student.Status = getStatus(student);
      closePhoneModal();
      showToast(`✓ Phone numbers saved for ${student.Name || student.name}`);
      updateDashboard();
      setTimeout(() => {
        loadStudents({ silent: true });
      }, 1500);
    } else {
      setActionButtonLoading(rank, "phone", false);
      showToast(result.error || "Failed to update student.", "error");
    }
  } catch (error) {
    console.error("completePhoneStep error:", error);
    setActionButtonLoading(rank, "phone", false);
    showToast("Unexpected error. Please try again.", "error");
  }
}

async function completeScan(rank) {
  try {
    const student = students.find(s => (s.Rank || s.rank) == rank);
    if (!student) return;

    const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
    if (scanningStep) return;

    setActionButtonLoading(rank, "scan", true);
    const result = await updateWorkflowStep(rank, "scanningStep", true);
    if (result.success) {
      student.ScanningStep = true;
      student.Status = getStatus(student);
      showToast(`✓ Scanning completed for ${student.Name || student.name}`);
      updateDashboard();
      setTimeout(() => {
        loadStudents({ silent: true });
      }, 1500);
    } else {
      setActionButtonLoading(rank, "scan", false);
      showToast(result.error || "Failed to update student.", "error");
    }
  } catch (error) {
    console.error("completeScan error:", error);
    setActionButtonLoading(rank, "scan", false);
    showToast("Unexpected error. Please try again.", "error");
  }
}

async function completeFinal(rank) {
  try {
    const student = students.find(s => (s.Rank || s.rank) == rank);
    if (!student) return;

    const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);
    if (finalVerification) return;

    setActionButtonLoading(rank, "verify", true);
    const result = await updateWorkflowStep(rank, "finalVerification", true);
    if (result.success) {
      student.FinalVerification = true;
      student.Status = getStatus(student);
      showToast(`✓ Final verification completed for ${student.Name || student.name}`);
      updateDashboard();
      setTimeout(() => {
        loadStudents({ silent: true });
      }, 1500);
    } else {
      setActionButtonLoading(rank, "verify", false);
      showToast(result.error || "Failed to update student.", "error");
    }
  } catch (error) {
    console.error("completeFinal error:", error);
    setActionButtonLoading(rank, "verify", false);
    showToast("Unexpected error. Please try again.", "error");
  }
}

// ============================================
// PHONE MODAL
// ============================================

function openPhoneModal(rank) {
  const student = students.find(s => (s.Rank || s.rank) == rank);
  if (!student) return;

  const modal = document.getElementById("phone-modal");
  const studentNameEl = document.getElementById("modal-student-name");
  const studentPhoneInput = document.getElementById("student-phone-input");
  const parentPhoneInput = document.getElementById("parent-phone-input");

  studentNameEl.textContent = student.Name || student.name || "";
  studentPhoneInput.value = (student.StudentPhone || student.studentPhone) || "";
  parentPhoneInput.value = (student.ParentPhone || student.parentPhone) || "";

  modal.dataset.rank = rank;
  modal.classList.add("modal--active");
}

function closePhoneModal() {
  const modal = document.getElementById("phone-modal");
  modal.classList.remove("modal--active");
}

async function savePhoneStep() {
  const modal = document.getElementById("phone-modal");
  const rank = modal.dataset.rank;
  const studentPhone = document.getElementById("student-phone-input").value.trim();
  const parentPhone = document.getElementById("parent-phone-input").value.trim();

  if (!studentPhone || !parentPhone) {
    showToast("Please enter both phone numbers", "error");
    return;
  }

  await completePhoneStep(rank, studentPhone, parentPhone);
}

// ============================================
// FILTERING & SEARCH
// ============================================

function setFilter(filter) {
  currentFilter = filter;

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.classList.remove("filter-btn--active");
  });

  const activeBtn = document.querySelector(`.filter-btn[data-filter="${filter}"]`);
  if (activeBtn) activeBtn.classList.add("filter-btn--active");

  updateDashboard();
}

function setBranch(branch) {
  selectedBranch = branch || "all";

  const select = document.getElementById("branch-select");
  if (select && select.value !== branch) {
    select.value = branch;
  }

  updateDashboard();
}

function setupSearch() {
  const searchInput = document.getElementById("search-input");
  if (!searchInput) return;

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    updateDashboard();
  });
}

function setupFilters() {
  const buttons = document.querySelectorAll(".filter-btn");
  if (!buttons.length) return;
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.filter || "all";
      setFilter(filter);
    });
  });
}

function setupBranchSelect() {
  const select = document.getElementById("branch-select");
  if (!select) return;

  select.addEventListener("change", (e) => {
    setBranch(e.target.value);
  });
}

// ============================================
// DATA LOADING
// ============================================

async function loadStudents(options = {}) {
  const { silent = false } = options;
  isLoading = true;
  document.body.classList.add("is-loading");
  if (!silent) {
    showToast("Loading students...", "success");
  }

  students = await fetchStudents();

  if (students.length === 0) {
    if (!silent) {
      showToast("No students loaded. Check your Google Apps Script URL in api.js", "error");
    }
  } else if (!silent) {
    showToast(`✓ Loaded ${students.length} students`, "success");
  }

  updateDashboard();
  isLoading = false;
  document.body.classList.remove("is-loading");
}

// ============================================
// INIT
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  setupSearch();
  setupFilters();
  setupBranchSelect();
  updateDateTime();
  setInterval(updateDateTime, 60000);
  loadStudents();
  setInterval(() => {
    if (!isLoading) {
      loadStudents({ silent: true });
    }
  }, 30000);

  const refreshFlag = localStorage.getItem("sts-refresh-workflow");
  if (refreshFlag) {
    localStorage.removeItem("sts-refresh-workflow");
    loadStudents();
  }

  window.addEventListener("storage", (event) => {
    if (event.key === "sts-refresh-workflow") {
      localStorage.removeItem("sts-refresh-workflow");
      loadStudents();
    }
  });

  const closeBtn = document.querySelector(".modal__close");
  if (closeBtn) {
    closeBtn.addEventListener("click", closePhoneModal);
  }

  const modal = document.getElementById("phone-modal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closePhoneModal();
    });
  }
});
