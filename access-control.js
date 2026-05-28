// ============================================
// Access Control — Role-Based Protection
// ============================================

/**
 * Check if user is authenticated
 */
function checkAuthentication() {
  const session = JSON.parse(localStorage.getItem("sts-session") || "null");
  if (!session || !session.role) {
    window.location.href = "login.html";
    return null;
  }
  return session;
}

/**
 * Require specific role(s)
 * @param {string|string[]} requiredRoles - Role(s) required to access
 */
function requireRole(requiredRoles) {
  const session = checkAuthentication();
  if (!session) return null;
  
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
  
  if (!roles.includes(session.role)) {
    window.location.href = "login.html";
    return null;
  }
  
  return session;
}

/**
 * Get current user session
 */
function getSession() {
  return JSON.parse(localStorage.getItem("sts-session") || "null");
}

/**
 * Logout user
 */
function logout() {
  localStorage.removeItem("sts-session");
  window.location.href = "login.html";
}

/**
 * Update navbar with user info
 */
function updateUserNavbar() {
  const session = getSession();
  if (!session) return;
  
  const userInfo = document.getElementById("user-info");
  const logoutBtn = document.getElementById("logout-btn");
  
  if (userInfo) {
    userInfo.textContent = `${session.name} (${session.role})`;
  }
  
  if (logoutBtn) {
    logoutBtn.onclick = logout;
  }
}

/**
 * Apply role-based navigation visibility
 */
function applyRoleNavigation() {
  const session = getSession();
  if (!session) return;

  const role = session.role;
  const workflowLink = document.querySelector('a[href="index.html"]');
  const analyticsLink = document.querySelector('a[href="analytics.html"]');
  const importLink = document.querySelector('a[href="import.html"]');
  const adminLink = document.querySelector('a[href="admin.html"]');

  if (role === "admin") {
    if (workflowLink) workflowLink.style.display = "inline-block";
    if (analyticsLink) analyticsLink.style.display = "inline-block";
    if (importLink) importLink.style.display = "inline-block";
    if (adminLink) adminLink.style.display = "inline-block";
    return;
  }

  if (role === "hod") {
    if (workflowLink) workflowLink.style.display = "none";
    if (analyticsLink) analyticsLink.style.display = "inline-block";
    if (importLink) importLink.style.display = "none";
    if (adminLink) adminLink.style.display = "none";
    return;
  }

  // Volunteer
  if (workflowLink) workflowLink.style.display = "inline-block";
  if (analyticsLink) analyticsLink.style.display = "none";
  if (importLink) importLink.style.display = "none";
  if (adminLink) adminLink.style.display = "none";
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
  updateUserNavbar();
  applyRoleNavigation();
});
