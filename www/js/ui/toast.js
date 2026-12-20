/**
 * Non-blocking safe-area ARIA live toast notifications.
 */

export function showToast(message, type = "info", durationMs = 3400) {
  const region = document.getElementById("toast-region");
  if (!region) return;

  // Keep toast stack clean on compact phone screens
  while (region.children.length >= 2) {
    region.firstElementChild?.remove();
  }

  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.setAttribute("role", "status");
  el.textContent = message;
  region.appendChild(el);

  window.setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(-6px)";
    el.style.transition = "opacity 200ms ease, transform 200ms ease";
    window.setTimeout(() => el.remove(), 220);
  }, durationMs);
}
