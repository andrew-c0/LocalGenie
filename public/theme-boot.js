// Runs before the page paints (a plain script in <head>; the page policy allows scripts from the app itself
// but not inline ones). A Light or Dark choice from Settings is mirrored in localStorage under
// "localgenie.theme"; setting data-theme here lets the splash in index.html use that choice instead of the
// Windows theme. "system" or nothing saved leaves the Windows theme in charge.
(() => {
  try {
    const mode = window.localStorage.getItem("localgenie.theme");
    if (mode === "light" || mode === "dark") {
      document.documentElement.setAttribute("data-theme", mode);
    }
  } catch {
    // No storage: the Windows theme decides.
  }
})();
