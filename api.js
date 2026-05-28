// ============================================
// API Wrapper — Communication with Google Apps Script
// ============================================
//
// This module handles all communication with the Google Apps Script backend.
// 
// SETUP INSTRUCTIONS:
// ====================
//
// 1. Create a new Google Sheet
//    - Go to https://sheets.google.com
//    - Create a new spreadsheet
//    - Rename the sheet tab to "Students"
//
// 2. Add Headers to Row 1:
//    A: Rank              | B: Name
//    C: Branch            | D: Reported
//    E: ReportedTime      | F: StudentPhone
//    G: ParentPhone       | H: PhoneStep
//    I: PhoneStepTime     | J: ScanningStep
//    K: ScanningStepTime  | L: FinalVerification
//    M: FinalVerificationTime | N: Status
//
// 3. Add Sample Data (Row 2+):
//    Fill with student records. Leave workflow columns empty initially.
//
// 4. Deploy Google Apps Script:
//    - In your Google Sheet, click: Extensions → Apps Script
//    - Delete existing code
//    - Paste the code from google-apps-script.js
//    - Click Save (Ctrl+S)
//    - Click: Deploy → New deployment
//    - Select "Web app"
//    - "Execute as": Me (your account)
//    - "Who has access": Anyone
//    - Click "Deploy"
//    - COPY THE WEB APP URL
//
// 5. Update this File:
//    - Paste the URL below in the APPS_SCRIPT_URL variable
//
// ============================================

// IMPORTANT: Replace with your actual Google Apps Script Web App URL
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwrELy9zlrIbEO9d3xMlH_0tbXIkx5dPsVPoeP7HQd4KSZuk-2NgmytsSJW97k6VVbm/exec";

// ============================================
// CONFIGURATION
// ============================================

const API_TIMEOUT_MS = 15000; // 15 second timeout for all requests
const API_MAX_RETRIES = 2;    // Retry transient failures up to 2 times
const API_RETRY_DELAY_MS = 1500; // Wait 1.5s between retries

// ============================================
// TOAST HELPER (cross-module safe)
// ============================================

function safeShowToast(message, type) {
  if (typeof window !== "undefined" && typeof window.showToast === "function") {
    window.showToast(message, type);
  } else {
    console.log(`[Toast][${type}] ${message}`);
  }
}

// ============================================
// CORE API REQUEST FUNCTION
// ============================================
//
// Single entry point for all Google Apps Script communication.
//
// Architecture:
// - GET requests for read-only operations (getStudents, getUsers)
//   Google Apps Script handles GET via doGet() with query params.
//
// - POST requests for write operations (login, updateWorkflow, importStudents, etc.)
//   Google Apps Script handles POST via doPost() with JSON body.
//   Content-Type MUST be "text/plain" (GAS rejects "application/json" from cross-origin).
//
// Google Apps Script Web Apps redirect (302) to script.googleusercontent.com.
// The browser follows this automatically and the final response includes
// proper CORS headers, so standard fetch() works perfectly.
//
// ============================================

/**
 * Make an API request to Google Apps Script.
 *
 * @param {string} action - The action to perform (e.g., "getStudents", "login")
 * @param {Object} params - Parameters to send with the request
 * @param {Object} options - Additional options
 * @param {string} options.method - "GET" or "POST" (default: auto-detect)
 * @param {number} options.timeout - Timeout in ms (default: API_TIMEOUT_MS)
 * @returns {Promise<Object>} Parsed JSON response
 */
async function apiRequest(action, params = {}, options = {}) {
  const method = options.method || (isReadAction(action) ? "GET" : "POST");
  const timeout = options.timeout || API_TIMEOUT_MS;

  console.log(`[API] ${method} ${action}`, params);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    let response;

    if (method === "GET") {
      // Build query string for GET requests
      const query = new URLSearchParams({ action, ...flattenParams(params) });
      const url = `${APPS_SCRIPT_URL}?${query.toString()}`;

      response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal
      });
    } else {
      // POST request with JSON body (Content-Type: text/plain for GAS compatibility)
      const body = JSON.stringify({ action, ...params });

      response = await fetch(APPS_SCRIPT_URL, {
        method: "POST",
        redirect: "follow",
        headers: {
          "Content-Type": "text/plain;charset=UTF-8"
        },
        body: body,
        signal: controller.signal
      });
    }

    clearTimeout(timeoutId);

    // Check HTTP status
    if (!response.ok) {
      const errorText = await response.text().catch(() => "Unknown error");
      console.error(`[API] HTTP ${response.status} for ${action}:`, errorText);
      return { success: false, error: `Server error (${response.status})` };
    }

    // Parse JSON response
    const text = await response.text();
    console.log(`[API] Response for ${action}:`, text.substring(0, 200));

    try {
      const data = JSON.parse(text);
      return data;
    } catch (parseError) {
      console.error(`[API] JSON parse error for ${action}:`, parseError, text.substring(0, 500));
      return { success: false, error: "Invalid response from server" };
    }

  } catch (error) {
    clearTimeout(timeoutId);

    if (error.name === "AbortError") {
      console.error(`[API] Timeout for ${action} after ${timeout}ms`);
      return { success: false, error: "Request timed out. Please try again." };
    }

    console.error(`[API] Network error for ${action}:`, error);
    return { success: false, error: "Network error. Check your connection." };
  }
}

/**
 * Determine if an action is read-only (GET) or write (POST)
 */
function isReadAction(action) {
  const readActions = ["getStudents", "getUsers"];
  return readActions.includes(action);
}

/**
 * Flatten params for GET query string (only string/number values)
 */
function flattenParams(params) {
  const flat = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      flat[key] = String(value);
    }
  }
  return flat;
}

// ============================================
// RETRY WRAPPER
// ============================================

/**
 * Retry a function with exponential backoff
 */
async function retryOperation(fn, maxRetries = API_MAX_RETRIES, delay = API_RETRY_DELAY_MS) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();

      // If the function returned a result object, check for transient errors
      if (result && result.success === false && attempt < maxRetries) {
        const errorMsg = String(result.error || "").toLowerCase();
        const isTransient = errorMsg.includes("timeout") ||
          errorMsg.includes("network") ||
          errorMsg.includes("server error");
        if (isTransient) {
          console.log(`[API] Retry ${attempt + 1}/${maxRetries} after transient error: ${result.error}`);
          await new Promise(resolve => setTimeout(resolve, delay * (attempt + 1)));
          continue;
        }
      }

      return result;
    } catch (error) {
      if (attempt === maxRetries) throw error;
      console.log(`[API] Retry ${attempt + 1}/${maxRetries} after exception:`, error.message);
      await new Promise(resolve => setTimeout(resolve, delay * (attempt + 1)));
    }
  }
}

// ============================================
// PUBLIC API FUNCTIONS
// ============================================

// --------------------------------------------
// Login Authentication
// --------------------------------------------

/**
 * Authenticates user via Google Apps Script
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Promise<Object>} { success, role, email, name, branchAccess, error }
 */
async function loginUser(email, password) {
  try {
    if (!email || !password) {
      return { success: false, error: "Email and password required" };
    }

    const normalizedEmail = email.trim().toLowerCase();
    console.log("[API] Login attempt for:", normalizedEmail);

    const data = await retryOperation(() =>
      apiRequest("login", {
        email: normalizedEmail,
        password: password
      }, { method: "POST" })
    );

    if (data && data.success) {
      console.log("[API] Login successful, role:", data.role);
      return data;
    }

    console.log("[API] Login failed:", data && data.error);
    return {
      success: false,
      error: (data && data.error) ? data.error : "Invalid credentials"
    };
  } catch (error) {
    console.error("[API] Login exception:", error);
    return {
      success: false,
      error: "Unable to authenticate. Check your connection."
    };
  }
}

// --------------------------------------------
// Fetch all students from Google Sheets
// --------------------------------------------

/**
 * Fetches all student records
 * @returns {Promise<Array>} Array of student objects, or empty array on failure
 */
async function fetchStudents() {
  try {
    console.log("[API] Fetching students...");

    const data = await retryOperation(() =>
      apiRequest("getStudents", {}, { method: "GET" })
    );

    if (data && data.success && Array.isArray(data.students)) {
      console.log(`[API] Loaded ${data.students.length} students`);
      return data.students;
    }

    console.warn("[API] Unexpected response from getStudents:", data);
    safeShowToast("Unable to load students from Google Sheets.", "error");
    return [];
  } catch (error) {
    console.error("[API] fetchStudents exception:", error);
    safeShowToast("Network error loading students.", "error");
    return [];
  }
}

// --------------------------------------------
// Update a workflow step in Google Sheets
// --------------------------------------------

/**
 * Updates a student's workflow step with timestamp
 * @param {string} rank - Student rank identifier
 * @param {string} field - Workflow field name (reported, phoneStep, scanningStep, finalVerification)
 * @param {*} value - Field value
 * @param {string} studentPhone - Student phone (for phoneStep)
 * @param {string} parentPhone - Parent phone (for phoneStep)
 * @returns {Promise<Object>} { success, status, message, error }
 */
async function updateWorkflowStep(rank, field, value, studentPhone = "", parentPhone = "") {
  try {
    const updates = {};

    if (field === "reported") {
      updates.Reported = "Yes";
    }

    if (field === "phoneStep") {
      updates.StudentPhone = studentPhone;
      updates.ParentPhone = parentPhone;
      updates.PhoneStep = "Yes";
    }

    if (field === "scanningStep") {
      updates.ScanningStep = "Yes";
    }

    if (field === "finalVerification") {
      updates.FinalVerification = "Yes";
    }

    console.log(`[API] Updating workflow for rank ${rank}:`, updates);

    const data = await apiRequest("updateWorkflow", {
      rank: rank,
      updates: updates
    }, { method: "POST" });

    if (data && data.success) {
      console.log(`[API] Workflow updated for rank ${rank}, new status: ${data.status}`);
      return data;
    }

    console.error(`[API] Workflow update failed for rank ${rank}:`, data);
    return {
      success: false,
      error: (data && data.error) || "Failed to update workflow"
    };
  } catch (error) {
    console.error("[API] updateWorkflowStep exception:", error);
    safeShowToast("Failed to update. Check your connection.", "error");
    return {
      success: false,
      error: error.message
    };
  }
}

// --------------------------------------------
// Import students into Google Sheets
// --------------------------------------------

/**
 * Bulk import students from CSV
 * @param {Array} students - Array of student objects with Rank, Name, Branch
 * @returns {Promise<Object>} { success, total, inserted, duplicates, error }
 */
async function importStudents(students) {
  if (!Array.isArray(students) || students.length === 0) {
    return { success: false, error: "No valid students to import" };
  }

  try {
    console.log(`[API] Importing ${students.length} students...`);

    const data = await apiRequest("importStudents", {
      students: students
    }, { method: "POST", timeout: 30000 }); // Longer timeout for bulk imports

    if (data && data.success) {
      console.log(`[API] Import complete: ${data.inserted} inserted, ${data.duplicates} duplicates`);
      return data;
    }

    console.error("[API] Import failed:", data);
    return {
      success: false,
      error: (data && data.error) || "Failed to import students"
    };
  } catch (error) {
    console.error("[API] importStudents exception:", error);
    return {
      success: false,
      error: "Failed to import students. Check your connection and Apps Script deployment."
    };
  }
}

// --------------------------------------------
// User Management (Admin)
// --------------------------------------------

/**
 * Fetch all users
 * @returns {Promise<Object>} { success, users, error }
 */
async function fetchUsers() {
  try {
    console.log("[API] Fetching users...");

    const data = await retryOperation(() =>
      apiRequest("getUsers", {}, { method: "GET" })
    );

    if (data && data.success) {
      console.log(`[API] Loaded ${(data.users || []).length} users`);
      return data;
    }

    console.warn("[API] fetchUsers failed:", data);
    return { success: false, error: (data && data.error) || "Unable to load users." };
  } catch (error) {
    console.error("[API] fetchUsers exception:", error);
    return { success: false, error: "Unable to load users." };
  }
}

/**
 * Create a new user
 * @param {Object} user - { name, email, password, role, branchAccess }
 * @returns {Promise<Object>} { success, error }
 */
async function createUser(user) {
  try {
    if (!user || !user.name || !user.email || !user.password || !user.role) {
      return { success: false, error: "Missing required fields" };
    }

    console.log("[API] Creating user:", user.email);

    const data = await apiRequest("createUser", {
      name: user.name,
      email: user.email.trim().toLowerCase(),
      password: user.password,
      role: user.role,
      branchAccess: user.branchAccess || "All"
    }, { method: "POST" });

    if (data && data.success) {
      console.log("[API] User created:", user.email);
      return { success: true };
    }

    console.warn("[API] createUser failed:", data);
    return { success: false, error: (data && data.error) || "Unable to create user." };
  } catch (error) {
    console.error("[API] createUser exception:", error);
    return { success: false, error: "Unable to create user." };
  }
}

/**
 * Toggle user active status
 * @param {string} email - User email
 * @param {boolean} active - New active status
 * @returns {Promise<Object>} { success, error }
 */
async function toggleUser(email, active) {
  try {
    if (!email) {
      return { success: false, error: "Email required" };
    }

    console.log(`[API] Toggling user ${email} to ${active ? "active" : "inactive"}`);

    const data = await apiRequest("toggleUser", {
      email: email,
      active: active
    }, { method: "POST" });

    if (data && data.success) {
      console.log(`[API] User ${email} status updated`);
      return { success: true };
    }

    console.warn("[API] toggleUser failed:", data);
    return { success: false, error: (data && data.error) || "Unable to update user." };
  } catch (error) {
    console.error("[API] toggleUser exception:", error);
    return { success: false, error: "Unable to update user." };
  }
}
