export const NOTES_PROXY_OPTION_STORAGE_KEY = "cosmicPrxyProxyOptionV3";
export const DEFAULT_NOTES_PROXY_OPTION = "futurniture";
export const NOTES_PROXY_OPTIONS = Object.freeze({
  futurniture: {
    label: "Option 1",
    baseUrl: "https://futurniture.site/api/notes",
    contract: "notes-proxy"
  },
  angelfern: {
    label: "Option 3",
    baseUrl: "https://s3.amazonaws.com/angelfern/index.html?route=%2Fsearch%3Fquery%3DaHR0cHM6Ly95b3V0dWJlLmNvbQ%253D%253D%26v%3D%25221%2522",
    contract: "baked-route"
  },
  xylora: {
    label: "Option 4",
    baseUrl: "https://gxpsmhd9ff.nutra-it.co.kr/sjv2/browse.html",
    contract: "xylora-browser"
  },
  xylora2: {
    label: "Option 5",
    baseUrl: "https://znb5tgl0ns.nutra-it.co.kr/sjv2/browse.html",
    contract: "xylora-browser"
  },
  xylora3: {
    label: "Option 6",
    baseUrl: "https://wusntjnkmd.customiseta.com.br/sjv2/browse.html",
    contract: "xylora-browser"
  },
  xylora4: {
    label: "Option 7",
    baseUrl: "https://yuarscsal6.spboootransauto.ru/sjv2/browse.html",
    contract: "xylora-browser"
  },
  xylora6: {
    label: "Option 8",
    baseUrl: "https://gekj914wvf.montanalibre.cl/sjv2/browse.html",
    contract: "xylora-browser"
  },
  learnhive: {
    label: "Option 9",
    baseUrl: "https://learnhive.us-lax-4.linodeobjects.com/q/r/05380e224063435f092509315c2b085e0e23177d5d30180202",
    contract: "baked-route"
  },
  query: {
    label: "Option 10",
    baseUrl: "https://proxy.ikunbeautiful.workers.dev"
  },
  cosmic: {
    label: "Option 11",
    baseUrl: "https://cosmicpr0xy.v75ultimate.workers.dev"
  },
  xylora7: {
    label: "Option 12",
    baseUrl: "https://echoscience.cfd/sjv2/browse.html",
    contract: "xylora-browser"
  },
  doge: {
    label: "Option 13",
    baseUrl: "https://dogeub.customiseta.com.br/",
    contract: "doge-service-worker"
  }
});
export const NOTES_PROXY_TEST_URL = "https://cosmicv2.v75ultimate.workers.dev/api/document-check";
const PROBE_PREFIX = "document-check:";
function makeDocumentProbe() {
  const nonce = crypto.randomUUID().replace(/-/g, "");
  return {url: `${NOTES_PROXY_TEST_URL}?id=${nonce}`, expected: PROBE_PREFIX + nonce};
}
function requireProbeMarker(body, expected) {
  if (!body.includes(expected)) throw new Error("The route returned a different page from the connection check.");
}

export function encodeTarget(value) {
  const target = String(value);
  const parsed = new URL(target);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new TypeError("Only HTTP and HTTPS target URLs are supported.");
  }
  if (parsed.username || parsed.password) {
    throw new TypeError("Targets with embedded credentials are not allowed.");
  }

  const bytes = new TextEncoder().encode(target);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeToken(token) {
  const value = String(token);
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new TypeError("The proxy URL token is not valid URL-safe Base64.");
  }

  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  let decoded;
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new TypeError("The proxy URL token could not be decoded as UTF-8.");
  }

  if (!/^https?:\/\//i.test(decoded)) {
    throw new TypeError("The decoded target must begin with http:// or https://.");
  }
  return decoded;
}

export function normalizeProxyBaseUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  let base;
  try {
    base = new URL(raw);
  } catch {
    throw new TypeError("Enter a complete proxy URL, such as https://proxy.example.");
  }

  if (base.protocol !== "https:") {
    throw new TypeError("The proxy URL must use HTTPS.");
  }
  if (base.username || base.password || base.search || base.hash) {
    throw new TypeError("The proxy URL cannot include credentials, a query, or a fragment.");
  }

  const path = base.pathname.replace(/\/+$/, "");
  return base.origin + path;
}

export function toProxyDocumentUrl(baseUrl, targetUrl) {
  const base = normalizeProxyBaseUrl(baseUrl);
  if (!base) throw new TypeError("Configure a proxy base URL first.");
  return `${base}/p/${encodeTarget(targetUrl)}/`;
}

export function toProxyRawUrl(baseUrl, targetUrl) {
  const base = normalizeProxyBaseUrl(baseUrl);
  if (!base) throw new TypeError("Configure a proxy base URL first.");
  return `${base}/raw/${encodeTarget(targetUrl)}/`;
}

export function normalizeProxyOption(value) {
  return Object.prototype.hasOwnProperty.call(NOTES_PROXY_OPTIONS, value)
    ? value
    : DEFAULT_NOTES_PROXY_OPTION;
}

export function toProxyOptionUrl(optionId, targetUrl) {
  const id = normalizeProxyOption(optionId);
  const option = NOTES_PROXY_OPTIONS[id];
  if (option.contract === "notes-proxy") {
    return toProxyDocumentUrl(option.baseUrl, targetUrl);
  }
  if (option.contract === "xylora-browser") {
    const target = new URL(targetUrl);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) {
      throw new TypeError("Only HTTP and HTTPS targets without credentials are supported.");
    }
    return `${option.baseUrl}#${encodeURIComponent(target.href)}`;
  }
  if (option.contract === "doge-service-worker") {
    const target = new URL(targetUrl);
    if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) {
      throw new TypeError("Only HTTP and HTTPS targets without credentials are supported.");
    }
    // This provider's public route codec uses a repeating key over UTF-8 bytes.
    const key = new TextEncoder().encode("2bj5SY0V");
    const encoded = Array.from(new TextEncoder().encode(target.href),
      (byte, index) => (byte ^ key[index % key.length]).toString(16).padStart(2, "0")).join("");
    return `${option.baseUrl}q/r/${encoded}`;
  }
  if (option.contract === "baked-route") {
    // Fixed routes open their configured destination, not the entered address.
    return option.baseUrl;
  }
  return `${option.baseUrl}/p/${encodeTarget(targetUrl)}/`;
}

async function readResponsePrefix(response, maxBytes = 32768) {
  if (!response.body?.getReader) {
    return (await response.clone().text()).slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (length < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, maxBytes - length);
      chunks.push(chunk);
      length += chunk.length;
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

export function isFuturnitureAppShell(contentType, bodyPrefix) {
  const html = /text\/html/i.test(String(contentType || "")) ||
    /^\s*(?:<!doctype html|<html\b)/i.test(String(bodyPrefix || ""));
  if (!html) return false;

  const body = String(bodyPrefix || "");
  return /<title>\s*Futurniture\b/i.test(body) &&
    (/\bid=["']app["']/i.test(body) || /(?:static-api\.js|assets\/index-[^"' ]+\.js)/i.test(body));
}

function isProxyErrorDocument(contentType, bodyPrefix) {
  const content = `${String(contentType || "")}\n${String(bodyPrefix || "")}`;
  return /<Code>\s*(?:AccessDenied|NoSuchKey)\s*<\/Code>|AccessDenied|NoSuchKey|Access Denied|Key not found/i.test(content);
}

export async function verifyProxyContract(baseUrl, fetchImpl = fetch) {
  const base = normalizeProxyBaseUrl(baseUrl);
  if (!base) throw new TypeError("Configure a proxy base URL first.");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const options = {
    mode: "cors",
    cache: "no-store",
    credentials: "omit",
    signal: controller.signal
  };

  try {
    const health = await fetchImpl(`${base}/ok`, options);
    if (health.status !== 204) {
      throw new Error(`Proxy health check returned HTTP ${health.status}; expected 204.`);
    }

    const probe = makeDocumentProbe();
    const document = await fetchImpl(
      `${base}/p/${encodeTarget(probe.url)}/`,
      options
    );
    if (!document.ok) {
      throw new Error(`Proxy document check returned HTTP ${document.status}.`);
    }

    const contentType = document.headers?.get("content-type") || "";
    const bodyPrefix = await readResponsePrefix(document);
    if (isProxyErrorDocument(contentType, bodyPrefix)) {
      throw new Error("The proxy document route returned an AccessDenied or missing-key error page.");
    }
    if (isFuturnitureAppShell(contentType, bodyPrefix)) {
      throw new Error("The proxy document route returned the Futurniture app shell, not the requested page.");
    }

    requireProbeMarker(bodyPrefix, probe.expected);
    return { baseUrl: base, contentType };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("The proxy check timed out after 5 seconds.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifyProxyOption(optionId, fetchImpl = fetch, targetUrl = NOTES_PROXY_TEST_URL) {
  const id = normalizeProxyOption(optionId);
  const option = NOTES_PROXY_OPTIONS[id];

  if (option.contract === "xylora-browser" || option.contract === "doge-service-worker") {
    // The browser runs in a cross-origin iframe, so Cosmic cannot verify the loaded destination.
    return { optionId: id, baseUrl: option.baseUrl, verification: "unverified" };
  }

  if (option.contract === "baked-route") {
    // angelfern/learnhive route directly to the embedded target; treat as opaque baked-route.
    return { optionId: id, baseUrl: option.baseUrl, contentType: "opaque baked-route proxy", verification: "opaque" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const probe = targetUrl === NOTES_PROXY_TEST_URL ? makeDocumentProbe() : null;
    const url = toProxyOptionUrl(id, probe?.url || targetUrl);
    let response;
    try {
      response = await fetchImpl(url, {
        mode: "cors",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });
    } catch (corsError) {
      if (corsError?.name === "AbortError") throw corsError;
      try {
        response = await fetchImpl(url, {
          mode: "no-cors",
          cache: "no-store",
          credentials: "omit",
          signal: controller.signal
        });
      } catch (opaqueError) {
        throw new Error(
          `${option.label} could not be reached. CORS probe: ${corsError.message} Opaque probe: ${opaqueError.message}`
        );
      }
    }

    if (response.type === "opaque") {
      if (probe && id === "futurniture") throw new Error("Option 1 responded, but its page could not be verified.");
      return {
        optionId: id,
        baseUrl: option.baseUrl,
        contentType: "opaque routed page",
        verification: "opaque"
      };
    }
    if (!response.ok) {
      throw new Error(`${option.label} endpoint returned HTTP ${response.status}.`);
    }

    const contentType = response.headers?.get("content-type") || "";
    const bodyPrefix = await readResponsePrefix(response);
    if (isProxyErrorDocument(contentType, bodyPrefix)) {
      throw new Error(`${option.label} returned an AccessDenied or missing-key error page.`);
    }
    if (isFuturnitureAppShell(contentType, bodyPrefix)) {
      throw new Error(`${option.label} returned the Futurniture app shell, not the requested page.`);
    }
    if (!contentType || /image\/gif/i.test(contentType)) {
      throw new Error(`${option.label} did not return a proxied document.`);
    }

    if (probe) requireProbeMarker(bodyPrefix, probe.expected);
    else if (/This domain is for use in documentation examples|<title>\s*Example Domain\s*<\/title>/i.test(bodyPrefix) &&
        !["example.com", "example.org", "example.net"].includes(new URL(targetUrl).hostname)) {
      throw new Error("The route returned a documentation placeholder instead of the requested page.");
    }
    return { optionId: id, baseUrl: option.baseUrl, contentType };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`${option.label} proxy check timed out after 5 seconds.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifyProxyOptions(preferredOption, fetchImpl = fetch) {
  const preferred = normalizeProxyOption(preferredOption);
  // Fixed destinations and browser shells may be explicitly selected, but
  // only target-aware document routes are suitable for automatic failover.
  const explicitOnly = new Set(["baked-route", "xylora-browser", "doge-service-worker"]);
  if (explicitOnly.has(NOTES_PROXY_OPTIONS[preferred].contract)) {
    const result = await verifyProxyOption(preferred, fetchImpl);
    return { ...result, attempted: [preferred], failures: [] };
  }
  const optionIds = Object.keys(NOTES_PROXY_OPTIONS).filter(id => !explicitOnly.has(NOTES_PROXY_OPTIONS[id].contract));
  const start = optionIds.indexOf(preferred);
  const orderedOptions = [
    ...optionIds.slice(start),
    ...optionIds.slice(0, start)
  ];
  const failures = [];

  for (const optionId of orderedOptions) {
    try {
      const result = await verifyProxyOption(optionId, fetchImpl);
      if (result.verification === "opaque") throw new Error("The provider response could not be verified.");
      return { ...result, attempted: orderedOptions.slice(0, failures.length + 1), failures };
    } catch (error) {
      failures.push(`${NOTES_PROXY_OPTIONS[optionId].label}: ${error.message}`);
    }
  }

  throw Object.assign(new Error(`All ${optionIds.length} document routes failed their availability checks. ${failures.join(" ")}`), {attempted: orderedOptions});
}
