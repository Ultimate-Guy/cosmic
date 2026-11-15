export function targetFromHash(hash) {
  const fragment = String(hash || "").replace(/^#/, "").trim();
  if (!fragment) return null;

  let raw = fragment;
  if (!/^https?:\/\//i.test(raw)) {
    try {
      raw = decodeURIComponent(raw);
    } catch {
      throw new TypeError("The destination in the URL fragment is not valid URL encoding.");
    }
  }

  let target;
  try {
    target = new URL(raw);
  } catch {
    throw new TypeError("The destination in the URL fragment is not a valid URL.");
  }

  if (target.protocol !== "http:" && target.protocol !== "https:") {
    throw new TypeError("Only HTTP and HTTPS destinations can be opened.");
  }
  if (target.username || target.password) {
    throw new TypeError("Destinations with embedded credentials are not allowed.");
  }

  return target.href;
}

export function mountTarget(document, hash) {
  const frame = document.getElementById("target-frame");
  const status = document.getElementById("status");
  if (!frame || !status) {
    throw new Error("The destination frame or status element is missing.");
  }

  let target;
  try {
    target = targetFromHash(hash);
  } catch (error) {
    status.textContent = error.message;
    return null;
  }

  if (!target) {
    status.textContent = "No destination was provided in the URL fragment.";
    return null;
  }

  const hostname = new URL(target).hostname;
  frame.title = `Destination website: ${hostname}`;
  frame.hidden = false;
  frame.onload = () => {
    status.textContent = `Loaded ${hostname}. The site may still restrict iframe display.`;
  };
  frame.onerror = () => {
    status.textContent = `Could not load ${hostname} in an iframe.`;
  };
  status.textContent = `Loading ${hostname}…`;
  frame.src = target;
  return target;
}

export function watchHash(window, document) {
  const updateTarget = () => mountTarget(document, window.location.hash);
  updateTarget();
  window.addEventListener("hashchange", updateTarget);
  return updateTarget;
}
