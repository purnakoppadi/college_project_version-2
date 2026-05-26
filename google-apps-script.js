// ============================================
// Student Tracking System — Google Apps Script Backend
// ============================================
//
// Deploy this code to Google Apps Script
// Steps:
// 1. Open your Google Sheet
// 2. Click: Extensions → Apps Script
// 3. Delete existing code
// 4. Paste this entire code
// 5. Save (Ctrl+S)
// 6. Deploy → New deployment → Web app
//
// Handles all backend operations for the Student Tracking System:
// - Fetching student data from Google Sheets
// - Updating workflow steps
// - Recording timestamps
// - Calculating status automatically
//
// ============================================

// ============================================
// COLUMN CONFIGURATION
// ============================================

const SHEET_NAME = "Students";

// Column indices (0-indexed in code, but 1-indexed in Sheets)
const COLUMNS = {
  rank: 0,           // A
  name: 1,           // B
  branch: 2,         // C
  reported: 3,       // D
  reportedTime: 4,   // E
  studentPhone: 5,   // F
  parentPhone: 6,    // G
  phoneStep: 7,      // H
  phoneStepTime: 8,  // I
  scanningStep: 9,   // J
  scanningStepTime: 10, // K
  finalVerification: 11, // L
  finalVerificationTime: 12, // M
  status: 13         // N
};

// ============================================
// GET REQUEST - Fetch all students
// ============================================

function doGet() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    if (!sheet) {
      return createResponse({ success: false, error: "Sheet not found" });
    }

    const data = sheet.getDataRange().getValues();
    if (data.length < 2) {
      return createResponse({ success: true, students: [] });
    }

    // Skip header row (row 1)
    const students = data.slice(1).map(row => {
      const student = {
        Rank: row[COLUMNS.rank],
        Name: row[COLUMNS.name],
        Branch: row[COLUMNS.branch],
        Reported: row[COLUMNS.reported] === true || row[COLUMNS.reported] === "TRUE" || row[COLUMNS.reported] === "Yes",
        ReportedTime: formatDateForExport(row[COLUMNS.reportedTime]),
        StudentPhone: row[COLUMNS.studentPhone],
        ParentPhone: row[COLUMNS.parentPhone],
        PhoneStep: row[COLUMNS.phoneStep] === true || row[COLUMNS.phoneStep] === "TRUE" || row[COLUMNS.phoneStep] === "Yes",
        PhoneStepTime: formatDateForExport(row[COLUMNS.phoneStepTime]),
        ScanningStep: row[COLUMNS.scanningStep] === true || row[COLUMNS.scanningStep] === "TRUE" || row[COLUMNS.scanningStep] === "Yes",
        ScanningStepTime: formatDateForExport(row[COLUMNS.scanningStepTime]),
        FinalVerification: row[COLUMNS.finalVerification] === true || row[COLUMNS.finalVerification] === "TRUE" || row[COLUMNS.finalVerification] === "Yes",
        FinalVerificationTime: formatDateForExport(row[COLUMNS.finalVerificationTime]),
        Status: row[COLUMNS.status]
      };

      return student;
    });

    return createResponse({ success: true, students: students });
  } catch (error) {
    return createResponse({ success: false, error: error.toString() });
  }
}

// ============================================
// POST REQUEST - Update workflow step
// ============================================

function doPost(e) {
  try {
    const request = JSON.parse(e.postData.contents);
    const { rank, field, value, studentPhone, parentPhone, updates, action, students } = request;

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
    if (!sheet) {
      return createResponse({ success: false, error: "Sheet not found" });
    }

    const data = sheet.getDataRange().getValues();

    if (action === "importStudents" && Array.isArray(students)) {
      const existingRanks = new Set(
        data.slice(1).map(row => String(row[COLUMNS.rank]).trim())
      );

      const seenIncoming = new Set();
      const rowsToAdd = [];
      let duplicateCount = 0;

      students.forEach((item) => {
        const rankValue = String(item.Rank || item.rank || "").trim();
        const nameValue = String(item.Name || item.name || "").trim();
        const branchValue = String(item.Branch || item.branch || "").trim();

        // Import page already validates, but keep server-side guard
        if (!rankValue || !nameValue || !branchValue) {
          return;
        }

        if (existingRanks.has(rankValue) || seenIncoming.has(rankValue)) {
          duplicateCount++;
          return;
        }

        existingRanks.add(rankValue);
        seenIncoming.add(rankValue);

        // Default values (do NOT come from CSV)
        // Reported/PhoneStep/ScanningStep/FinalVerification = No, Status = Pending
        rowsToAdd.push([
          rankValue,
          nameValue,
          branchValue,
          "No",
          "",
          "",
          "",
          "No",
          "",
          "No",
          "",
          "No",
          "",
          "Pending"
        ]);
      });

      if (rowsToAdd.length > 0) {
        const startRow = sheet.getLastRow() + 1;
        sheet.getRange(startRow, 1, rowsToAdd.length, rowsToAdd[0].length).setValues(rowsToAdd);
      }

      return createResponse({
        success: true,
        total: students.length,
        inserted: rowsToAdd.length,
        duplicates: duplicateCount
      });
    }

    if (data.length < 2) {
      return createResponse({ success: false, error: "No students found" });
    }

    // Find student row by rank (skip header row 0)
    let studentRowIndex = -1;
    for (let i = 1; i < data.length; i++) {
      if (data[i][COLUMNS.rank] == rank) {
        studentRowIndex = i;
        break;
      }
    }

    if (studentRowIndex === -1) {
      return createResponse({ success: false, error: "Student not found" });
    }

    const row = studentRowIndex + 1; // Convert to 1-indexed for sheet operations
    const updatedRow = data[studentRowIndex];

    if (updates && typeof updates === "object") {
      if (updates.Reported === "Yes" || updates.Reported === true) {
        updatedRow[COLUMNS.reported] = "Yes";
        updatedRow[COLUMNS.reportedTime] = new Date();
      }

      if (updates.PhoneStep === "Yes" || updates.PhoneStep === true) {
        updatedRow[COLUMNS.phoneStep] = "Yes";
        updatedRow[COLUMNS.phoneStepTime] = new Date();
      }

      if (updates.StudentPhone) {
        updatedRow[COLUMNS.studentPhone] = updates.StudentPhone;
      }

      if (updates.ParentPhone) {
        updatedRow[COLUMNS.parentPhone] = updates.ParentPhone;
      }

      if (updates.ScanningStep === "Yes" || updates.ScanningStep === true) {
        updatedRow[COLUMNS.scanningStep] = "Yes";
        updatedRow[COLUMNS.scanningStepTime] = new Date();
      }

      if (updates.FinalVerification === "Yes" || updates.FinalVerification === true) {
        updatedRow[COLUMNS.finalVerification] = "Yes";
        updatedRow[COLUMNS.finalVerificationTime] = new Date();
      }
    } else {
      // Backward-compatible payload format
      switch (field) {
        case "reported":
          updatedRow[COLUMNS.reported] = true;
          updatedRow[COLUMNS.reportedTime] = new Date();
          break;

        case "phoneStep":
          updatedRow[COLUMNS.phoneStep] = true;
          updatedRow[COLUMNS.phoneStepTime] = new Date();
          updatedRow[COLUMNS.studentPhone] = studentPhone;
          updatedRow[COLUMNS.parentPhone] = parentPhone;
          break;

        case "scanningStep":
          updatedRow[COLUMNS.scanningStep] = true;
          updatedRow[COLUMNS.scanningStepTime] = new Date();
          break;

        case "finalVerification":
          updatedRow[COLUMNS.finalVerification] = true;
          updatedRow[COLUMNS.finalVerificationTime] = new Date();
          break;

        default:
          return createResponse({ success: false, error: "Unknown field" });
      }
    }

    // Calculate new status
    const newStatus = calculateStatus(updatedRow);
    updatedRow[COLUMNS.status] = newStatus;

    // Write back to sheet
    sheet.getRange(row, 1, 1, updatedRow.length).setValues([updatedRow]);

    return createResponse({
      success: true,
      status: newStatus,
      message: "Student updated successfully"
    });
  } catch (error) {
    return createResponse({ success: false, error: error.toString() });
  }
}

// ============================================
// STATUS CALCULATION LOGIC
// ============================================

function calculateStatus(row) {
  // Count completed workflow steps
  const completedSteps = [
    row[COLUMNS.reported] === true || row[COLUMNS.reported] === "TRUE" || row[COLUMNS.reported] === "Yes",
    row[COLUMNS.phoneStep] === true || row[COLUMNS.phoneStep] === "TRUE" || row[COLUMNS.phoneStep] === "Yes",
    row[COLUMNS.scanningStep] === true || row[COLUMNS.scanningStep] === "TRUE" || row[COLUMNS.scanningStep] === "Yes",
    row[COLUMNS.finalVerification] === true || row[COLUMNS.finalVerification] === "TRUE" || row[COLUMNS.finalVerification] === "Yes"
  ].filter(Boolean).length;

  // Determine status based on completed steps
  if (completedSteps === 0) {
    return "Pending";
  } else if (completedSteps === 4) {
    return "Completed";
  } else {
    return "In Progress";
  }
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function formatDateForExport(dateValue) {
  if (!dateValue) return "";

  try {
    const date = new Date(dateValue);
    if (isNaN(date.getTime())) return "";

    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch (e) {
    return "";
  }
}

function createResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
