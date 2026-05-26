// ============================================
// Theme Module — Dark/Light Mode
// ============================================

const THEME_KEY = "sts-theme";

const LIGHT_MODE = "light";

const DARK_MODE = "dark";


// ============================================
// INITIALIZE THEME
// ============================================

function initializeTheme() {

  const savedTheme =
    localStorage.getItem(THEME_KEY) || LIGHT_MODE;

  applyTheme(savedTheme);

  updateThemeButton(savedTheme);


  // BUTTON CLICK EVENT
  const btn =
    document.getElementById("theme-toggle");

  if (btn) {

    btn.addEventListener("click", toggleTheme);
  }
}


// ============================================
// APPLY THEME
// ============================================

function applyTheme(theme) {

  document.documentElement.setAttribute(
    "data-theme",
    theme
  );

  localStorage.setItem(
    THEME_KEY,
    theme
  );
}


// ============================================
// TOGGLE THEME
// ============================================

function toggleTheme() {

  const currentTheme =
    localStorage.getItem(THEME_KEY) || LIGHT_MODE;

  const newTheme =
    currentTheme === LIGHT_MODE
      ? DARK_MODE
      : LIGHT_MODE;

  applyTheme(newTheme);

  updateThemeButton(newTheme);
}


// ============================================
// UPDATE BUTTON ICON
// ============================================

function updateThemeButton(theme) {

  const btn =
    document.getElementById("theme-toggle");

  if (!btn) return;

  if (theme === DARK_MODE) {

    btn.innerHTML = "☀️";

    btn.title = "Switch to Light Mode";

  } else {

    btn.innerHTML = "🌙";

    btn.title = "Switch to Dark Mode";
  }
}


// ============================================
// START
// ============================================

document.addEventListener(
  "DOMContentLoaded",
  initializeTheme
);