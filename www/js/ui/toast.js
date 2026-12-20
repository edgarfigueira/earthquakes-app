/**
 * Non-blocking safe-area ARIA live toast notifications.
 */

export function showToast(message, type = "info", durationMs = 3400, options = null) {
  const region = document.getElementById("toast-region");
  if (!region) return;

  // Keep toast stack clean on compact phone screens
  while (region.children.length >= 2) {
    region.firstElementChild?.remove();
  }

  const el = document.createElement(options?.onClick ? "button" : "div");
  if (el.tagName === "BUTTON") el.type = "button";
  el.className = `toast toast--${type}${options?.onClick ? " is-clickable" : ""}`;
  el.setAttribute("role", "status");

  if (options?.actionLabel) {
    const textSpan = document.createElement("span");
    textSpan.textContent = message;
    const actionSpan = document.createElement("span");
    actionSpan.className = "toast-action-label";
    actionSpan.textContent = options.actionLabel;
    el.append(textSpan, actionSpan);
  } else {
    el.textContent = message;
  }

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    el.style.opacity = "0";
    el.style.transform = "translateY(-6px)";
    el.style.transition = "opacity 200ms ease, transform 200ms ease";
    window.setTimeout(() => el.remove(), 220);
  };

  if (options?.onClick) {
    el.addEventListener("click", () => {
      dismiss();
      options.onClick();
    });
  }

  region.appendChild(el);
  window.setTimeout(dismiss, durationMs);
}
