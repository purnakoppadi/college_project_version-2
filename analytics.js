// ============================================
// Analytics Dashboard — Main JavaScript
// ============================================

let students = [];

const BRANCHES = ["all", "CSE", "AIML", "CIC"];
const IST_TIMEZONE = "Asia/Kolkata";
let visibleBranches = BRANCHES.slice(1);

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

function normalizeBranch(value) {
  return String(value || "").trim().toUpperCase();
}

function parseTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed) {
      const parsed = new Date(trimmed);
      if (!isNaN(parsed.getTime())) return parsed;
    }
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

function formatDateLabel(date) {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: IST_TIMEZONE
  });
}

function getIstDateParts(date) {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts = formatter.formatToParts(date);
  const lookup = {};
  parts.forEach((part) => {
    lookup[part.type] = part.value;
  });
  return {
    year: lookup.year,
    month: lookup.month,
    day: lookup.day
  };
}

function getLocalDateKey(date) {
  const parts = getIstDateParts(date);
  return [parts.year, parts.month, parts.day].join("-");
}

function formatDuration(minutes) {
  if (!minutes || minutes <= 0 || Number.isNaN(minutes)) return "—";
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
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
// ANALYTICS
// ============================================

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

  const branches = visibleBranches.length ? visibleBranches : BRANCHES.slice(1);
  branches.forEach((branch) => {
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

  container.innerHTML = branches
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

  const branches = visibleBranches.length ? visibleBranches : BRANCHES.slice(1);
  branches.forEach((branch) => {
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

  const branches = visibleBranches.length ? visibleBranches : BRANCHES.slice(1);
  container.innerHTML = branches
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

function updateProcessFlowAnalytics(list, stats) {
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
    }),
    renderInsightCard({
      label: "Completed Today",
      value: stats.today.completed,
      meta: "Final verified today",
      variant: "success",
      barPercent: percent(stats.today.completed)
    }),
    renderInsightCard({
      label: "Average Processing Time",
      value: formatDuration(stats.today.avgCompletionMinutes),
      meta: "Arrival → Final verification",
      variant: "progress"
    })
  ].join("");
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

  const countEl = document.getElementById("student-count");
  if (countEl) countEl.textContent = `${total} student records`;

  updateProgressBar(total, completed);
  updateBranchAnalytics(list);

  const dailyStats = calculateDailyStats(list);
  updateDailyAnalytics(dailyStats);
  updateDateAnalytics(dailyStats);
  updateBranchDailyAnalytics(dailyStats);
  updateProcessFlowAnalytics(list, dailyStats);
}

// ============================================
// DATA LOADING
// ============================================

async function loadStudents(options = {}) {
  const { silent = false } = options;
  document.body.classList.add("is-loading");
  if (!silent) {
    showToast("Loading analytics...", "success");
  }

  students = await fetchStudents();

  if (students.length === 0) {
    if (!silent) {
      showToast("No students loaded. Check your Google Apps Script URL in api.js", "error");
    }
  } else if (!silent) {
    showToast(`✓ Loaded ${students.length} students`, "success");
  }

  const session = getSession ? getSession() : null;
  let filtered = students;
  visibleBranches = BRANCHES.slice(1);
  if (session && session.role === "hod" && Array.isArray(session.branchAccess)) {
    const allowed = session.branchAccess
      .map((branch) => normalizeBranch(branch))
      .filter((branch) => branch && branch !== "ALL");
    const allowedSet = new Set(allowed);

    if (allowedSet.size) {
      visibleBranches = allowed;
      filtered = students.filter((student) =>
        allowedSet.has(normalizeBranch(student.Branch || student.branch))
      );
    }
  }

  updateAnalytics(filtered);
  document.body.classList.remove("is-loading");
}

// ============================================
// INIT
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  updateDateTime();
  setInterval(updateDateTime, 60000);
  loadStudents();
  setInterval(() => loadStudents({ silent: true }), 30000);
});
