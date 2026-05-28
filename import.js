// ============================================
// CSV Import — Main JavaScript
// ============================================

let parsedRows = [];
let validRows = [];
let duplicateRows = [];
let invalidRows = [];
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

function normalizeBranch(value) {
  return String(value || "").trim().toUpperCase();
}

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  result.push(current.trim());
  return result;
}

function parseCSV(text) {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(parseCSVLine);

  return rows;
}

function clearImportResult() {
  const resultEl = document.getElementById("import-result");
  if (!resultEl) return;
  resultEl.classList.remove("import-result--visible");
  resultEl.innerHTML = "";
}

function renderImportResult({ total, inserted, duplicates }) {
  const resultEl = document.getElementById("import-result");
  if (!resultEl) return;
  resultEl.classList.add("import-result--visible");
  resultEl.innerHTML = `
    <div class="import-result__title">Import Completed Successfully</div>
    <div class="import-result__row"><span>Total Rows</span><span>${total}</span></div>
    <div class="import-result__row"><span>Inserted</span><span>${inserted}</span></div>
    <div class="import-result__row"><span>Duplicates Skipped</span><span>${duplicates}</span></div>
  `;
}

async function handleFileSelection(file) {
  if (!file) return;

  clearImportResult();

  // Validate file type
  if (!file.name.endsWith(".csv")) {
    showToast("Please upload a CSV file (.csv)", "error");
    return;
  }

  // Validate file size (max 10MB)
  const maxSize = 10 * 1024 * 1024;
  if (file.size > maxSize) {
    showToast("File is too large. Maximum size is 10MB.", "error");
    return;
  }

  try {
    const text = await file.text();
    await processCsvData(text);
    showToast("CSV parsed successfully.", "success");
  } catch (error) {
    console.error("File read error:", error);
    showToast("Error reading CSV file. Please try again.", "error");
  }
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
// CSV HANDLING
// ============================================

function mapCsvRows(rows) {
  if (rows.length === 0) return [];

  const header = rows[0].map((value) => String(value || "").toLowerCase());
  const hasHeader = header.includes("rank") && header.includes("name") && header.includes("branch");

  const startIndex = hasHeader ? 1 : 0;
  const rankIndex = hasHeader ? header.indexOf("rank") : 0;
  const nameIndex = hasHeader ? header.indexOf("name") : 1;
  const branchIndex = hasHeader ? header.indexOf("branch") : 2;

  return rows.slice(startIndex).map((row) => ({
    Rank: row[rankIndex] ? row[rankIndex].trim() : "",
    Name: row[nameIndex] ? row[nameIndex].trim() : "",
    Branch: normalizeBranch(row[branchIndex] ? row[branchIndex].trim() : "")
  }));
}

async function processCsvData(text) {
  parsedRows = [];
  validRows = [];
  duplicateRows = [];
  invalidRows = [];

  if (!text || text.trim().length === 0) {
    showToast("CSV file is empty.", "error");
    updateSummary();
    renderPreview();
    return;
  }

  let rows = [];
  if (window.Papa && typeof window.Papa.parse === "function") {
    const result = Papa.parse(text, {
      skipEmptyLines: true
    });
    rows = result.data || [];
    if (result.errors && result.errors.length) {
      console.warn("PapaParse errors:", result.errors);
    }
  } else {
    rows = parseCSV(text);
  }

  const mappedRows = mapCsvRows(rows);
  
  if (mappedRows.length === 0) {
    showToast("No valid data found in CSV. Expected: Rank,Name,Branch", "error");
    updateSummary();
    renderPreview();
    return;
  }

  try {
    const existing = await fetchStudents();
    const existingRanks = new Set(
      existing.map((student) => String(student.Rank || student.rank || "").trim())
    );
    const seenRanks = new Set();

    mappedRows.forEach((row) => {
      const rank = String(row.Rank || "").trim();
      const name = String(row.Name || "").trim();
      const branch = normalizeBranch(row.Branch || "");

      if (!rank || !name || !branch) {
        invalidRows.push(row);
        parsedRows.push({ ...row, Status: "Invalid" });
        return;
      }

      if (existingRanks.has(rank) || seenRanks.has(rank)) {
        duplicateRows.push(row);
        parsedRows.push({ ...row, Status: "Duplicate" });
        return;
      }

      seenRanks.add(rank);
      validRows.push({ Rank: rank, Name: name, Branch: branch });
      parsedRows.push({ Rank: rank, Name: name, Branch: branch, Status: "Valid" });
    });

    updateSummary();
    renderPreview();
  } catch (error) {
    console.error("CSV processing error:", error);
    showToast("Error processing CSV. Please check the format.", "error");
    updateSummary();
    renderPreview();
  }
}

function updateSummary() {
  const totalEl = document.getElementById("summary-total");
  const validEl = document.getElementById("summary-valid");
  const dupEl = document.getElementById("summary-duplicate");
  const invalidEl = document.getElementById("summary-invalid");
  const importButton = document.getElementById("import-button");
  const countEl = document.getElementById("student-count");

  if (totalEl) totalEl.textContent = parsedRows.length;
  if (validEl) validEl.textContent = validRows.length;
  if (dupEl) dupEl.textContent = duplicateRows.length;
  if (invalidEl) invalidEl.textContent = invalidRows.length;
  if (importButton) importButton.disabled = validRows.length === 0;

  if (countEl) {
    if (parsedRows.length === 0) {
      countEl.textContent = "Waiting for CSV upload";
    } else {
      countEl.textContent = `${validRows.length} ready to import`;
    }
  }
}

function renderPreview() {
  const tbody = document.getElementById("csv-preview-body");
  if (!tbody) return;

  const preview = parsedRows.slice(0, 20).map((row) => {
    const rank = String(row.Rank || "");
    const name = String(row.Name || "");
    const branch = normalizeBranch(row.Branch || "");
    const status = row.Status || "Valid";
    let statusClass = "status-pill status-pill--success";

    if (status === "Duplicate") statusClass = "status-pill status-pill--warning";
    if (status === "Invalid") statusClass = "status-pill status-pill--error";

    return `
      <tr>
        <td>${rank || "—"}</td>
        <td>${name || "—"}</td>
        <td>${branch || "—"}</td>
        <td><span class="${statusClass}">${status}</span></td>
      </tr>
    `;
  });

  if (preview.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4">
          <div class="empty-state">
            <div class="empty-state__icon">📄</div>
            <div class="empty-state__text">Upload a CSV file to preview records.</div>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = preview.join("");
}

async function handleImport() {
  if (validRows.length === 0) {
    showToast("No valid rows to import.", "error");
    return;
  }

  // Client-side counts as fallback
  const totalCsv = parsedRows.length;
  const insertedCsv = validRows.length;
  const duplicatesCsv = duplicateRows.length;

  const importButton = document.getElementById("import-button");
  const fileInput = document.getElementById("csv-file");

  // Disable button and show loading state
  if (importButton) {
    importButton.disabled = true;
    importButton.textContent = "Importing...";
    importButton.classList.add("btn--loading");
  }

  try {
    const result = await importStudents(validRows);

    if (result.success) {
      // Use actual server counts if available, otherwise client-side counts
      renderImportResult({
        total: result.total || totalCsv,
        inserted: result.inserted != null ? result.inserted : insertedCsv,
        duplicates: result.duplicates != null ? result.duplicates : duplicatesCsv
      });

      showToast(`Import completed: ${result.inserted != null ? result.inserted : insertedCsv} students added.`, "success");

      // Signal workflow queue to refresh
      localStorage.setItem("sts-refresh-workflow", "1");

      // Clear state
      validRows = [];
      parsedRows = [];
      duplicateRows = [];
      invalidRows = [];

      // Reset form
      if (fileInput) fileInput.value = "";
      updateSummary();
      renderPreview();
    } else {
      showToast(result.error || "Import failed.", "error");
    }
  } catch (error) {
    console.error("Import error:", error);
    showToast("Unexpected error during import. Please try again.", "error");
  }

  // Re-enable button
  if (importButton) {
    importButton.disabled = validRows.length === 0;
    importButton.textContent = "Import to Google Sheets";
    importButton.classList.remove("btn--loading");
  }
}

// ============================================
// INIT
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  const fileInput = document.getElementById("csv-file");
  const importButton = document.getElementById("import-button");

  if (fileInput) {
    fileInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      await handleFileSelection(file);
      fileInput.value = "";
    });
  }

  const dropzone = document.getElementById("csv-dropzone");
  if (dropzone) {
    const activate = () => dropzone.classList.add("import-dropzone--active");
    const deactivate = () => dropzone.classList.remove("import-dropzone--active");

    dropzone.addEventListener("dragenter", (event) => {
      event.preventDefault();
      activate();
    });

    dropzone.addEventListener("dragover", (event) => {
      event.preventDefault();
      activate();
    });

    dropzone.addEventListener("dragleave", (event) => {
      event.preventDefault();
      deactivate();
    });

    dropzone.addEventListener("drop", async (event) => {
      event.preventDefault();
      deactivate();
      const file = event.dataTransfer.files[0];
      if (file) {
        await handleFileSelection(file);
      }
    });
  }

  if (importButton) {
    importButton.addEventListener("click", handleImport);
  }

  updateDateTime();
  setInterval(updateDateTime, 60000);
  updateSummary();
  renderPreview();
});
