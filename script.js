// ============================================
// Student Tracking System — Main JavaScript
// ============================================
//
// Complete 4-step workflow tracking dashboard
// with real-time Google Sheets integration.
//
// Workflow Steps:
// 1. Reported - Student arrived at college
// 2. Phone Step - Phone numbers collected
// 3. Scanning - Documents scanned
// 4. Final Verification - Final check done
//
// ============================================

// ============================================
// STATE & CONFIGURATION
// ============================================

let students = [];
let currentFilter = "all";
let searchQuery = "";
let selectedBranch = "all";
let isLoading = false;

const BRANCHES = ["all", "CSE", "AIML", "CIC"];

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Calculate status based on completed steps
 * 0 steps → Pending
 * 1-3 steps → In Progress
 * 4 steps → Completed
 * 
 * Note: Google Sheets returns field names with capital first letter
 */
function getStatus(student) {
  // Count completed workflow steps
  // A step is complete if its value is true, "Yes", "TRUE", or "Yes"
  const steps = [
    isStepComplete(student.Reported || student.reported),
    isStepComplete(student.PhoneStep || student.phoneStep),
    isStepComplete(student.ScanningStep || student.scanningStep),
    isStepComplete(student.FinalVerification || student.finalVerification)
  ];

  const completedCount = steps.filter(Boolean).length;

  // Status logic:
  // 0 steps completed → Pending
  // 1-3 steps completed → In Progress
  // 4 steps completed → Completed
  if (completedCount === 0) return "Pending";
  if (completedCount === 4) return "Completed";
  return "In Progress";
}

// Helper function to check if a workflow step is complete
function isStepComplete(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const str = value.toUpperCase();
    return str === "TRUE" || str === "YES" || str === "YES";
  }
  return !!value;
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

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

function formatPhone(phone) {
  if (!phone) return "—";
  return String(phone).trim();
}

function normalizeString(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeBranch(value) {
  return String(value || "").trim().toUpperCase();
}

function parseTimestamp(value) {
  if (!value) return null;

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

  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes
  );
}

function formatDateLabel(date) {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatDateTime(value) {
  const date = parseTimestamp(value);
  if (!date) return "—";
  const datePart = date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short"
  });
  const timePart = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).toLowerCase();
  return `${datePart}, ${timePart}`;
}

function getLocalDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function formatDuration(minutes) {
  if (!minutes || minutes <= 0 || Number.isNaN(minutes)) return "—";
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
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

// ============================================
// WORKFLOW PROGRESSION LOGIC
// ============================================

/**
 * Determine which action buttons should be enabled/disabled
 * based on current workflow progress
 * 
 * Returns: { canReport, canPhone, canScan, canVerify }
 */
function getWorkflowState(student) {
  const reported = isStepComplete(student.Reported || student.reported);
  const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
  const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
  const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);

  return {
    // Reported button: always enabled (student can arrive anytime)
    canReport: !reported,
    
    // Phone button: enabled only after reported
    canPhone: reported && !phoneStep,
    
    // Scan button: enabled only after phone step
    canScan: phoneStep && !scanningStep,
    
    // Verify button: enabled only after scanning
    canVerify: scanningStep && !finalVerification
  };
}

// ============================================
// STEP RENDERING
// ============================================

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

  return `
    <div class="step-status step-status--pending">— Pending</div>
  `;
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
// STATISTICS & ANALYTICS
// ============================================

function filterStudents(list = students) {
  const query = normalizeString(searchQuery);
  const branchFilter = normalizeBranch(selectedBranch);

  return list.filter((student) => {
    const status = getStatus(student);

    if (currentFilter !== "all" && status !== currentFilter) {
      return false;
    }

    const branchValue = normalizeBranch(student.Branch || student.branch);
    if (branchFilter !== "ALL" && branchValue !== branchFilter) {
      return false;
    }

    if (!query) return true;

    const name = normalizeString(student.Name || student.name);
    const rank = normalizeString(student.Rank || student.rank);
    const branch = normalizeString(student.Branch || student.branch);

    return [name, rank, branch].some((value) =>
      value.includes(query)
    );
  });
}

function updateProgressBar(total, completed) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const progressFill = document.getElementById("progress-fill");
  const progressPercent = document.getElementById("progress-percent");

  if (progressFill) {
    progressFill.style.width = percent + "%";
  }
  if (progressPercent) {
    progressPercent.textContent = percent + "%";
  }
}

function updateBranchAnalytics(list) {
  const analytics = {};

  BRANCHES.slice(1).forEach((branch) => {
    analytics[branch] = {
      total: 0,
      pending: 0,
      inProgress: 0,
      completed: 0
    };
  });

  list.forEach((student) => {
    const branch = normalizeBranch(student.Branch || student.branch);
    if (analytics[branch]) {
      analytics[branch].total++;
      const status = getStatus(student);
      if (status === "Pending") analytics[branch].pending++;
      else if (status === "In Progress") analytics[branch].inProgress++;
      else analytics[branch].completed++;
    }
  });

  const container = document.getElementById("branch-analytics");
  if (!container) return;

  const renderRow = (label, value, percent, variant) => `
    <div class="analytics-row analytics-row--${variant}">
      <div class="analytics-row__top">
        <span class="analytics-row__label">${label}</span>
        <div class="analytics-row__meta">
          <span class="analytics-row__value">${value}</span>
          <span class="analytics-row__percent">${percent}%</span>
        </div>
      </div>
      <div class="analytics-row__bar">
        <span style="width: ${percent}%"></span>
      </div>
    </div>
  `;

  container.innerHTML = BRANCHES.slice(1)
    .map((branch) => {
      const data = analytics[branch];
      const total = data.total;
      const pending = data.pending;
      const inProgress = data.inProgress;
      const completed = data.completed;
      const percentTotal = total > 0 ? 100 : 0;
      const percentPending = total > 0 ? Math.round((pending / total) * 100) : 0;
      const percentProgress = total > 0 ? Math.round((inProgress / total) * 100) : 0;
      const percentCompleted = total > 0 ? Math.round((completed / total) * 100) : 0;

      return `
        <div class="analytics-card">
          <div class="analytics-card__header">
            <div>
              <div class="analytics-card__branch">${branch}</div>
              <div class="analytics-card__subtitle">${total} Students</div>
            </div>
            <div class="analytics-card__badge">${percentCompleted}% Complete</div>
          </div>
          <div class="analytics-rows">
            ${renderRow("Total", total, percentTotal, "total")}
            ${renderRow("Pending", pending, percentPending, "pending")}
            ${renderRow("In Progress", inProgress, percentProgress, "progress")}
            ${renderRow("Completed", completed, percentCompleted, "completed")}
          </div>
        </div>
      `;
    })
    .join("");
}

function calculateDailyStats(list) {
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const todayLabel = formatDateLabel(today);
  const byDate = {};
  const branchToday = {};
  const completionMinutes = [];

  BRANCHES.slice(1).forEach((branch) => {
    branchToday[branch] = {
      arrivals: 0,
      completed: 0,
      inProgress: 0,
      pending: 0
    };
  });

  const todayStats = {
    arrivals: 0,
    completed: 0,
    inProgress: 0,
    pending: 0,
    avgCompletionMinutes: 0,
    processed: 0
  };

  list.forEach((student) => {
    const reportedTime = parseTimestamp(student.ReportedTime || student.reportedTime);
    if (!reportedTime) return;

    const dateKey = getLocalDateKey(reportedTime);
    const dateLabel = formatDateLabel(reportedTime);
    const status = getStatus(student);

    if (!byDate[dateKey]) {
      byDate[dateKey] = {
        label: dateLabel,
        arrivals: 0,
        completed: 0,
        inProgress: 0,
        pending: 0
      };
    }

    byDate[dateKey].arrivals++;
    if (status === "Completed") byDate[dateKey].completed++;
    else if (status === "In Progress") byDate[dateKey].inProgress++;
    else byDate[dateKey].pending++;

    if (dateKey === todayKey) {
      todayStats.arrivals++;
      if (status === "Completed") todayStats.completed++;
      else if (status === "In Progress") todayStats.inProgress++;
      else todayStats.pending++;

      const branch = normalizeBranch(student.Branch || student.branch);
      if (branchToday[branch]) {
        branchToday[branch].arrivals++;
        if (status === "Completed") branchToday[branch].completed++;
        else if (status === "In Progress") branchToday[branch].inProgress++;
        else branchToday[branch].pending++;
      }

      if (status === "Completed") {
        const finalTime = parseTimestamp(
          student.FinalVerificationTime || student.finalVerificationTime
        );
        if (finalTime) {
          const diff = (finalTime - reportedTime) / 60000;
          if (diff >= 0) completionMinutes.push(diff);
        }
      }
    }
  });

  if (completionMinutes.length) {
    const totalMinutes = completionMinutes.reduce((sum, value) => sum + value, 0);
    todayStats.avgCompletionMinutes = totalMinutes / completionMinutes.length;
  }

  todayStats.processed = todayStats.completed + todayStats.inProgress;

  return {
    todayKey,
    todayLabel,
    today: todayStats,
    byDate,
    branchToday
  };
}

function renderInsightCard({ label, value, meta, variant, barPercent }) {
  const variantClass = variant ? `insight-card--${variant}` : "";
  const bar =
    typeof barPercent === "number"
      ? `
    <div class="insight-card__bar">
      <span style="width: ${barPercent}%"></span>
    </div>`
      : "";

  return `
    <div class="insight-card ${variantClass}">
      <div class="insight-card__label">${label}</div>
      <div class="insight-card__value">${value}</div>
      ${meta ? `<div class="insight-card__meta">${meta}</div>` : ""}
      ${bar}
    </div>
  `;
}

function updateDailyAnalytics(stats) {
  const container = document.getElementById("daily-analytics");
  if (!container) return;

  const { today, todayLabel } = stats;
  const base = today.arrivals || 0;
  const percent = (value) => (base > 0 ? Math.round((value / base) * 100) : 0);

  container.innerHTML = [
    renderInsightCard({
      label: "Today's Total Arrivals",
      value: today.arrivals,
      meta: todayLabel
    }),
    renderInsightCard({
      label: "Today's Completed Students",
      value: today.completed,
      meta: "Final verified",
      variant: "success",
      barPercent: percent(today.completed)
    }),
    renderInsightCard({
      label: "Today's In Progress",
      value: today.inProgress,
      meta: "Active counselling",
      variant: "progress",
      barPercent: percent(today.inProgress)
    }),
    renderInsightCard({
      label: "Today's Pending",
      value: today.pending,
      meta: "Yet to start",
      variant: "warning",
      barPercent: percent(today.pending)
    }),
    renderInsightCard({
      label: "Average Completion Time",
      value: formatDuration(today.avgCompletionMinutes),
      meta: "Arrival → Final verification"
    }),
    renderInsightCard({
      label: "Total Processed Today",
      value: today.processed,
      meta: "Completed + In Progress",
      variant: "progress",
      barPercent: percent(today.processed)
    })
  ].join("");
}

function updateDateAnalytics(stats) {
  const container = document.getElementById("date-analytics");
  if (!container) return;

  const entries = Object.entries(stats.byDate).sort((a, b) =>
    b[0].localeCompare(a[0])
  );

  if (!entries.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">📅</div>
        <div class="empty-state__text">No date-wise records available yet.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = entries
    .map(([key, data]) => {
      const total = data.arrivals;
      const percentCompleted = total > 0 ? Math.round((data.completed / total) * 100) : 0;
      return `
        <div class="date-analytics-card">
          <div class="date-analytics-card__header">
            <div class="date-analytics-card__title">${data.label}</div>
            <div class="date-analytics-card__badge">${percentCompleted}% Complete</div>
          </div>
          <div class="date-analytics-list">
            <div class="date-analytics-item"><span>Arrived</span><span>${data.arrivals}</span></div>
            <div class="date-analytics-item"><span>Completed</span><span>${data.completed}</span></div>
            <div class="date-analytics-item"><span>In Progress</span><span>${data.inProgress}</span></div>
            <div class="date-analytics-item"><span>Pending</span><span>${data.pending}</span></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function updateBranchDailyAnalytics(stats) {
  const container = document.getElementById("branch-daily-analytics");
  if (!container) return;

  container.innerHTML = BRANCHES.slice(1)
    .map((branch) => {
      const data = stats.branchToday[branch] || {
        arrivals: 0,
        completed: 0,
        inProgress: 0,
        pending: 0
      };

      return `
        <div class="insight-card">
          <div class="insight-card__label">${branch}</div>
          <div class="insight-card__value">${data.arrivals}</div>
          <div class="insight-card__meta">Today Arrived</div>
          <div class="date-analytics-list">
            <div class="date-analytics-item"><span>Completed</span><span>${data.completed}</span></div>
            <div class="date-analytics-item"><span>In Progress</span><span>${data.inProgress}</span></div>
            <div class="date-analytics-item"><span>Pending</span><span>${data.pending}</span></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function updateProcessFlowAnalytics(list) {
  const container = document.getElementById("process-analytics");
  if (!container) return;

  const total = list.length;
  const waitingPhone = list.filter((student) => {
    const reported = isStepComplete(student.Reported || student.reported);
    const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
    return reported && !phoneStep;
  }).length;

  const waitingScan = list.filter((student) => {
    const phoneStep = isStepComplete(student.PhoneStep || student.phoneStep);
    const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
    return phoneStep && !scanningStep;
  }).length;

  const waitingFinal = list.filter((student) => {
    const scanningStep = isStepComplete(student.ScanningStep || student.scanningStep);
    const finalVerification = isStepComplete(student.FinalVerification || student.finalVerification);
    return scanningStep && !finalVerification;
  }).length;

  const percent = (value) => (total > 0 ? Math.round((value / total) * 100) : 0);

  container.innerHTML = [
    renderInsightCard({
      label: "Waiting for Phone Step",
      value: waitingPhone,
      meta: "Reported but phone pending",
      variant: "warning",
      barPercent: percent(waitingPhone)
    }),
    renderInsightCard({
      label: "Waiting for Scanning",
      value: waitingScan,
      meta: "Phone done, scan pending",
      variant: "progress",
      barPercent: percent(waitingScan)
    }),
    renderInsightCard({
      label: "Waiting for Final Verification",
      value: waitingFinal,
      meta: "Scanning done, final pending",
      variant: "success",
      barPercent: percent(waitingFinal)
    })
  ].join("");
}

function updateAnalytics(list) {
  const total = list.length;
  let completed = 0;
  let pending = 0;
  let inProgress = 0;

  list.forEach((student) => {
    const status = getStatus(student);
    if (status === "Completed") completed++;
    else if (status === "In Progress") inProgress++;
    else pending++;
  });

  animateValue("stat-total", total);
  animateValue("stat-completed", completed);
  animateValue("stat-pending", pending);
  animateValue("stat-progress", inProgress);

  updateProgressBar(total, completed);
  updateBranchAnalytics(list);

  const dailyStats = calculateDailyStats(list);
  updateDailyAnalytics(dailyStats);
  updateDateAnalytics(dailyStats);
  updateBranchDailyAnalytics(dailyStats);
  updateProcessFlowAnalytics(list);
}

function animateValue(elementId, newValue) {
  const el = document.getElementById(elementId);
  if (!el) return;

  const oldValue = parseInt(el.textContent, 10);
  el.textContent = newValue;

  if (oldValue !== newValue) {
    el.classList.remove("stat-card__value--animate");
    void el.offsetWidth;
    el.classList.add("stat-card__value--animate");
  }
}

// ============================================
// TABLE RENDERING
// ============================================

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
  updateAnalytics(filtered);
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
      loadStudents();
    }, 1000);
  } else {
    setActionButtonLoading(rank, "report", false);
    showToast(result.error || "Failed to update student.", "error");
  }
}

async function completePhoneStep(rank, studentPhone, parentPhone) {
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
      loadStudents();
    }, 1000);
  } else {
    setActionButtonLoading(rank, "phone", false);
    showToast(result.error || "Failed to update student.", "error");
  }
}

async function completeScan(rank) {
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
      loadStudents();
    }, 1000);
  } else {
    setActionButtonLoading(rank, "scan", false);
    showToast(result.error || "Failed to update student.", "error");
  }
}

async function completeFinal(rank) {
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
      loadStudents();
    }, 1000);
  } else {
    setActionButtonLoading(rank, "verify", false);
    showToast(result.error || "Failed to update student.", "error");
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

  const branchButtons = document.querySelectorAll(".branch-filter");
  if (branchButtons.length) {
    branchButtons.forEach((btn) => btn.classList.remove("branch-filter--active"));
    const activeBtn = document.querySelector(`[data-branch="${branch}"]`);
    if (activeBtn) activeBtn.classList.add("branch-filter--active");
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

async function loadStudents() {
  isLoading = true;
  document.body.classList.add("is-loading");
  showToast("Loading students...", "success");

  students = await fetchStudents();

  if (students.length === 0) {
    showToast("No students loaded. Check your Google Apps Script URL in api.js", "error");
  } else {
    showToast(`✓ Loaded ${students.length} students`, "success");
  }

  updateDashboard();
  isLoading = false;
  document.body.classList.remove("is-loading");
}

async function reloadStudents() {
  document.body.classList.add("is-loading");
  students = await fetchStudents();
  updateDashboard();
  document.body.classList.remove("is-loading");
}

function updateDateTime() {
  const el = document.getElementById("navbar-datetime");
  if (!el) return;

  const now = new Date();
  const options = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  };
  el.textContent = now.toLocaleString("en-IN", options);
}

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  setupSearch();
  setupFilters();
  setupBranchSelect();
  updateDateTime();
  setInterval(updateDateTime, 60000);
  loadStudents();

  // Set up modal close button
  const closeBtn = document.querySelector(".modal__close");
  if (closeBtn) {
    closeBtn.addEventListener("click", closePhoneModal);
  }

  // Close modal when clicking outside
  const modal = document.getElementById("phone-modal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closePhoneModal();
    });
  }
});
