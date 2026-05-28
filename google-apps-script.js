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
// - User authentication
// - Fetching student data from Google Sheets
// - Updating workflow steps
// - Recording timestamps
// - Calculating status automatically
// - CSV bulk imports with duplicate prevention
//
// ============================================

// ============================================
// CONFIGURATION
// ============================================

const STUDENTS_SHEET_NAME = "Students";
const USERS_SHEET_NAME = "Users";

// Column indices for Students sheet (0-indexed in code, but 1-indexed in Sheets)
const STUDENTS_COLUMNS = {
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

// Column indices for Users sheet (0-indexed)
const USERS_COLUMNS = {
  email: 0,       // A
  password: 1,    // B (plain text)
  role: 2,        // C (admin, hod, volunteer)
  name: 3,        // D
  branchAccess: 4,// E (comma-separated branches)
  active: 5       // F (Yes/No)
};

// ============================================
// INITIALIZE SHEETS
// ============================================

function initializeSheets() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  
  // Create Students sheet if it doesn't exist
  if (!spreadsheet.getSheetByName(STUDENTS_SHEET_NAME)) {
    const studentSheet = spreadsheet.insertSheet(STUDENTS_SHEET_NAME);
    const studentHeaders = [
      "Rank", "Name", "Branch", "Reported", "ReportedTime",
      "StudentPhone", "ParentPhone", "PhoneStep", "PhoneStepTime",
      "ScanningStep", "ScanningStepTime", "FinalVerification", "FinalVerificationTime", "Status"
    ];
    studentSheet.getRange(1, 1, 1, studentHeaders.length).setValues([studentHeaders]);
  }
  
  // Create Users sheet if it doesn't exist
  if (!spreadsheet.getSheetByName(USERS_SHEET_NAME)) {
    const userSheet = spreadsheet.insertSheet(USERS_SHEET_NAME);
    const userHeaders = ["Email", "Password", "Role", "Name", "BranchAccess", "Active"];
    userSheet.getRange(1, 1, 1, userHeaders.length).setValues([userHeaders]);
    
    // Add default admin user
    const defaultAdmin = [
      "admin@college.edu",
      "admin123",
      "admin",
      "Administrator",
      "All",
      "Yes"
    ];
    userSheet.getRange(2, 1, 1, 6).setValues([defaultAdmin]);
  }
}

// ============================================
// GET REQUEST - Fetch all students
// ============================================

function doGet(e) {
  try {
    initializeSheets();
    
    // Route based on action parameter (default: getStudents)
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "getStudents";
    
    if (action === "getUsers") {
      return handleGetUsers();
    }
    
    // Default: getStudents
    return handleGetStudents();
  } catch (error) {
    return createResponse({ success: false, error: error.toString() });
  }
}

// ============================================
// GET STUDENTS HANDLER
// ============================================

function handleGetStudents() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var studentsSheet = spreadsheet.getSheetByName(STUDENTS_SHEET_NAME);
  
  if (!studentsSheet) {
    return createResponse({ success: false, error: "Students sheet not found" });
  }

  var data = studentsSheet.getDataRange().getValues();
  if (data.length < 2) {
    return createResponse({ success: true, students: [] });
  }

  // Skip header row (row 1)
  var students = data.slice(1).map(function(row) {
    return {
      Rank: row[STUDENTS_COLUMNS.rank],
      Name: row[STUDENTS_COLUMNS.name],
      Branch: row[STUDENTS_COLUMNS.branch],
      Reported: row[STUDENTS_COLUMNS.reported] === true || row[STUDENTS_COLUMNS.reported] === "TRUE" || row[STUDENTS_COLUMNS.reported] === "Yes",
      ReportedTime: formatDateForExport(row[STUDENTS_COLUMNS.reportedTime]),
      StudentPhone: row[STUDENTS_COLUMNS.studentPhone],
      ParentPhone: row[STUDENTS_COLUMNS.parentPhone],
      PhoneStep: row[STUDENTS_COLUMNS.phoneStep] === true || row[STUDENTS_COLUMNS.phoneStep] === "TRUE" || row[STUDENTS_COLUMNS.phoneStep] === "Yes",
      PhoneStepTime: formatDateForExport(row[STUDENTS_COLUMNS.phoneStepTime]),
      ScanningStep: row[STUDENTS_COLUMNS.scanningStep] === true || row[STUDENTS_COLUMNS.scanningStep] === "TRUE" || row[STUDENTS_COLUMNS.scanningStep] === "Yes",
      ScanningStepTime: formatDateForExport(row[STUDENTS_COLUMNS.scanningStepTime]),
      FinalVerification: row[STUDENTS_COLUMNS.finalVerification] === true || row[STUDENTS_COLUMNS.finalVerification] === "TRUE" || row[STUDENTS_COLUMNS.finalVerification] === "Yes",
      FinalVerificationTime: formatDateForExport(row[STUDENTS_COLUMNS.finalVerificationTime]),
      Status: row[STUDENTS_COLUMNS.status]
    };
  });

  return createResponse({ success: true, students: students });
}

// ============================================
// POST REQUEST - Login, Update workflow, Import
// ============================================

function doPost(e) {
  try {
    initializeSheets();
    
    const request = JSON.parse(e.postData.contents);
    const { action } = request;

    if (action === "login") {
      return handleLogin(request);
    }

    if (action === "getUsers") {
      return handleGetUsers();
    }

    if (action === "createUser") {
      return handleCreateUser(request);
    }

    if (action === "toggleUser") {
      return handleToggleUser(request);
    }

    if (action === "importStudents") {
      return handleImportStudents(request);
    }

    // All other actions are workflow updates
    return handleWorkflowUpdate(request);
    
  } catch (error) {
    return createResponse({ success: false, error: error.toString() });
  }
}

// ============================================
// LOGIN HANDLER
// ============================================

function handleLogin(request) {
  const { email, password } = request;
  
  if (!email || !password) {
    return createResponse({ success: false, error: "Email and password required" });
  }

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = spreadsheet.getSheetByName(USERS_SHEET_NAME);
  
  if (!usersSheet) {
    return createResponse({ success: false, error: "Users sheet not found" });
  }

  const data = usersSheet.getDataRange().getValues();
  
  const normalizedEmail = normalizeEmail(email);
  
  // Find user
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const storedEmail = normalizeEmail(row[USERS_COLUMNS.email]);
    const storedPassword = String(row[USERS_COLUMNS.password] || "").trim();
    const active = String(row[USERS_COLUMNS.active] || "").trim().toUpperCase();
    
    if (storedEmail === normalizedEmail && storedPassword === password && active === "YES") {
      return createResponse({
        success: true,
        email: storedEmail,
        role: String(row[USERS_COLUMNS.role] || "volunteer").toLowerCase(),
        name: String(row[USERS_COLUMNS.name] || "User"),
        branchAccess: String(row[USERS_COLUMNS.branchAccess] || "All")
          .split(",")
          .map((branch) => String(branch).trim())
          .filter(Boolean)
      });
    }
  }
  
  return createResponse({ success: false, error: "Invalid credentials" });
}

// ============================================
// USER MANAGEMENT
// ============================================

function handleGetUsers() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = spreadsheet.getSheetByName(USERS_SHEET_NAME);
  
  if (!usersSheet) {
    return createResponse({ success: false, error: "Users sheet not found" });
  }

  const data = usersSheet.getDataRange().getValues();
  const users = data.slice(1).map((row) => ({
    Email: String(row[USERS_COLUMNS.email] || ""),
    Role: String(row[USERS_COLUMNS.role] || "volunteer"),
    Name: String(row[USERS_COLUMNS.name] || "User"),
    BranchAccess: String(row[USERS_COLUMNS.branchAccess] || "All"),
    Active: String(row[USERS_COLUMNS.active] || "Yes")
  }));

  return createResponse({ success: true, users: users });
}

function handleCreateUser(request) {
  const { name, email, password, role, branchAccess } = request;
  
  if (!name || !email || !password || !role) {
    return createResponse({ success: false, error: "Missing required fields" });
  }

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = spreadsheet.getSheetByName(USERS_SHEET_NAME);
  
  if (!usersSheet) {
    return createResponse({ success: false, error: "Users sheet not found" });
  }

  const data = usersSheet.getDataRange().getValues();
  const normalizedEmail = normalizeEmail(email);
  const exists = data.slice(1).some((row) =>
    normalizeEmail(row[USERS_COLUMNS.email]) === normalizedEmail
  );

  if (exists) {
    return createResponse({ success: false, error: "User already exists" });
  }

  const row = [
    normalizedEmail,
    password,
    String(role).toLowerCase(),
    String(name).trim(),
    branchAccess ? String(branchAccess).trim() : "All",
    "Yes"
  ];

  usersSheet.appendRow(row);
  return createResponse({ success: true });
}

function handleToggleUser(request) {
  const { email, active } = request;
  
  if (!email) {
    return createResponse({ success: false, error: "Email required" });
  }

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = spreadsheet.getSheetByName(USERS_SHEET_NAME);
  
  if (!usersSheet) {
    return createResponse({ success: false, error: "Users sheet not found" });
  }

  const data = usersSheet.getDataRange().getValues();
  const normalizedEmail = normalizeEmail(email);

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (normalizeEmail(row[USERS_COLUMNS.email]) === normalizedEmail) {
      const newValue = active ? "Yes" : "No";
      usersSheet.getRange(i + 1, USERS_COLUMNS.active + 1).setValue(newValue);
      return createResponse({ success: true });
    }
  }

  return createResponse({ success: false, error: "User not found" });
}

// ============================================
// IMPORT HANDLER
// ============================================

function handleImportStudents(request) {
  const { students } = request;
  
  if (!Array.isArray(students) || students.length === 0) {
    return createResponse({ success: false, error: "No students to import" });
  }

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const studentsSheet = spreadsheet.getSheetByName(STUDENTS_SHEET_NAME);
  
  if (!studentsSheet) {
    return createResponse({ success: false, error: "Students sheet not found" });
  }

  const data = studentsSheet.getDataRange().getValues();
  
  const existingRanks = new Set(
    data.slice(1).map(row => String(row[STUDENTS_COLUMNS.rank]).trim())
  );

  const seenIncoming = new Set();
  const rowsToAdd = [];
  let duplicateCount = 0;

  students.forEach((item) => {
    const rankValue = String(item.Rank || item.rank || "").trim();
    const nameValue = String(item.Name || item.name || "").trim();
    const branchValue = String(item.Branch || item.branch || "").trim();

    if (!rankValue || !nameValue || !branchValue) {
      return;
    }

    if (existingRanks.has(rankValue) || seenIncoming.has(rankValue)) {
      duplicateCount++;
      return;
    }

    existingRanks.add(rankValue);
    seenIncoming.add(rankValue);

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
    const startRow = studentsSheet.getLastRow() + 1;
    studentsSheet.getRange(startRow, 1, rowsToAdd.length, rowsToAdd[0].length).setValues(rowsToAdd);
  }

  return createResponse({
    success: true,
    total: students.length,
    inserted: rowsToAdd.length,
    duplicates: duplicateCount
  });
}

// ============================================
// WORKFLOW UPDATE HANDLER
// ============================================

function handleWorkflowUpdate(request) {
  const { rank, field, value, studentPhone, parentPhone, updates } = request;

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const studentsSheet = spreadsheet.getSheetByName(STUDENTS_SHEET_NAME);
  
  if (!studentsSheet) {
    return createResponse({ success: false, error: "Students sheet not found" });
  }

  const data = studentsSheet.getDataRange().getValues();

  if (data.length < 2) {
    return createResponse({ success: false, error: "No students found" });
  }

  // Find student row by rank (skip header row 0)
  let studentRowIndex = -1;
  for (let i = 1; i < data.length; i++) {
    if (data[i][STUDENTS_COLUMNS.rank] == rank) {
      studentRowIndex = i;
      break;
    }
  }

  if (studentRowIndex === -1) {
    return createResponse({ success: false, error: "Student not found" });
  }

  const row = studentRowIndex + 1; // Convert to 1-indexed
  const updatedRow = data[studentRowIndex];

  if (updates && typeof updates === "object") {
    if (updates.Reported === "Yes" || updates.Reported === true) {
      updatedRow[STUDENTS_COLUMNS.reported] = "Yes";
      updatedRow[STUDENTS_COLUMNS.reportedTime] = new Date();
    }

    if (updates.PhoneStep === "Yes" || updates.PhoneStep === true) {
      updatedRow[STUDENTS_COLUMNS.phoneStep] = "Yes";
      updatedRow[STUDENTS_COLUMNS.phoneStepTime] = new Date();
    }

    if (updates.StudentPhone) {
      updatedRow[STUDENTS_COLUMNS.studentPhone] = updates.StudentPhone;
    }

    if (updates.ParentPhone) {
      updatedRow[STUDENTS_COLUMNS.parentPhone] = updates.ParentPhone;
    }

    if (updates.ScanningStep === "Yes" || updates.ScanningStep === true) {
      updatedRow[STUDENTS_COLUMNS.scanningStep] = "Yes";
      updatedRow[STUDENTS_COLUMNS.scanningStepTime] = new Date();
    }

    if (updates.FinalVerification === "Yes" || updates.FinalVerification === true) {
      updatedRow[STUDENTS_COLUMNS.finalVerification] = "Yes";
      updatedRow[STUDENTS_COLUMNS.finalVerificationTime] = new Date();
    }
  } else {
    // Backward-compatible payload format
    switch (field) {
      case "reported":
        updatedRow[STUDENTS_COLUMNS.reported] = true;
        updatedRow[STUDENTS_COLUMNS.reportedTime] = new Date();
        break;

      case "phoneStep":
        updatedRow[STUDENTS_COLUMNS.phoneStep] = true;
        updatedRow[STUDENTS_COLUMNS.phoneStepTime] = new Date();
        updatedRow[STUDENTS_COLUMNS.studentPhone] = studentPhone;
        updatedRow[STUDENTS_COLUMNS.parentPhone] = parentPhone;
        break;

      case "scanningStep":
        updatedRow[STUDENTS_COLUMNS.scanningStep] = true;
        updatedRow[STUDENTS_COLUMNS.scanningStepTime] = new Date();
        break;

      case "finalVerification":
        updatedRow[STUDENTS_COLUMNS.finalVerification] = true;
        updatedRow[STUDENTS_COLUMNS.finalVerificationTime] = new Date();
        break;

      default:
        return createResponse({ success: false, error: "Unknown field" });
    }
  }

  // Calculate new status
  const newStatus = calculateStatus(updatedRow);
  updatedRow[STUDENTS_COLUMNS.status] = newStatus;

  // Write back to sheet
  studentsSheet.getRange(row, 1, 1, updatedRow.length).setValues([updatedRow]);

  return createResponse({
    success: true,
    status: newStatus,
    message: "Student updated successfully"
  });
}

// ============================================
// STATUS CALCULATION LOGIC
// ============================================

function calculateStatus(row) {
  const completedSteps = [
    row[STUDENTS_COLUMNS.reported] === true || row[STUDENTS_COLUMNS.reported] === "TRUE" || row[STUDENTS_COLUMNS.reported] === "Yes",
    row[STUDENTS_COLUMNS.phoneStep] === true || row[STUDENTS_COLUMNS.phoneStep] === "TRUE" || row[STUDENTS_COLUMNS.phoneStep] === "Yes",
    row[STUDENTS_COLUMNS.scanningStep] === true || row[STUDENTS_COLUMNS.scanningStep] === "TRUE" || row[STUDENTS_COLUMNS.scanningStep] === "Yes",
    row[STUDENTS_COLUMNS.finalVerification] === true || row[STUDENTS_COLUMNS.finalVerification] === "TRUE" || row[STUDENTS_COLUMNS.finalVerification] === "Yes"
  ].filter(Boolean).length;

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

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}


function formatDateForExport(dateValue) {
  if (!dateValue) return "";

  try {
    const date = new Date(dateValue);
    if (isNaN(date.getTime())) return "";

    return Utilities.formatDate(date, "Asia/Kolkata", "yyyy-MM-dd'T'HH:mm:ssXXX");
  } catch (e) {
    return "";
  }
}

function createResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
