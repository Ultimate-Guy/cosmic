export const NOTES_PROXY_OPTION_STORAGE_KEY = "cosmicPrxyProxyOptionV1";
export const DEFAULT_NOTES_PROXY_OPTION = "cloudfront";
export const NOTES_PROXY_OPTIONS = Object.freeze({
  cloudfront: {
    label: "Option 1",
    baseUrl: "https://d3v9i36n9qwn0t.cloudfront.net/m/6bg2pkjz/dpam3o2p",
    contract: "route-proxy",
    referrerPolicy: "strict-origin"
  },
  rookclass: {
    label: "Option 2",
    baseUrl: "https://s3.amazonaws.com/rookclass/m/l91ikrro/tanietu2",
    contract: "route-proxy"
  },
  rookclassVirtual: {
    label: "Option 3",
    baseUrl: "https://rookclass.s3.amazonaws.com/m/4nxbtpv1/4863hgdk",
    contract: "route-proxy"
  },
  ulw: {
    label: "Option 4",
    baseUrl: "https://ulw-app.fly.dev/~/sj/mb3suat4/hm2f3mlf",
    contract: "route-proxy"
  },
  azionMonster: {
    label: "Option 5",
    baseUrl: "https://aokjezxu6bq.map.azionedge.net/~/sj/v1dpukbu/m1jy4jnn",
    contract: "route-proxy",
    referrerPolicy: "strict-origin"
  },
  azionDrive: {
    label: "Option 6",
    baseUrl: "https://judg0kzqjeu.map.azionedge.net/~/sj/6dhq77l0/0mg5wdal",
    contract: "route-proxy"
  },
  azionDriveAlt: {
    label: "Option 7",
    baseUrl: "https://2rimjouwuyw.map.azionedge.net/~/sj/oetr4o8c/248fybdy",
    contract: "route-proxy"
  },
  desync: {
    label: "Option 8",
    baseUrl: "https://s3.amazonaws.com/desynctutoring/s?cosmic=1",
    contract: "desync-browser"
  },
  math: {
    label: "Option 9",
    baseUrl: "https://s3.amazonaws.com/math/s?cosmic=1",
    contract: "desync-browser"
  },
  query: {
    label: "Option 10",
    baseUrl: "https://proxy.ikunbeautiful.workers.dev"
  },
  cosmic: {
    label: "Option 11",
    baseUrl: "https://cosmicpr0xy.v75ultimate.workers.dev"
  }
});
export const NOTES_PROXY_TEST_URL = "https://example.com";

export function encodeTarget(value) {
  const target = String(value);
  const parsed = new URL(target);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new TypeError("Only HTTP and HTTPS target URLs are supported.");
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
  if (value === "ikun") return "query";
  if (value === "cosmic") return "cosmic";
  return Object.prototype.hasOwnProperty.call(NOTES_PROXY_OPTIONS, value)
    ? value
    : DEFAULT_NOTES_PROXY_OPTION;
}

export function toProxyOptionUrl(optionId, targetUrl) {
  const id = normalizeProxyOption(optionId);
  const option = NOTES_PROXY_OPTIONS[id];
  if (id === "cosmic") return toProxyDocumentUrl(option.baseUrl, targetUrl);
  if (option.contract === "route-proxy") {
    const target = new URL(String(targetUrl));
    if (target.protocol !== "https:" && target.protocol !== "http:") {
      throw new TypeError("Only HTTP and HTTPS target URLs are supported.");
    }
    if (target.username || target.password) {
      throw new TypeError("Targets with embedded credentials are not allowed.");
    }

    const parameters = new URLSearchParams();
    if (option.referrerPolicy) parameters.set("$rfp", option.referrerPolicy);
    if (id !== "ulw") parameters.set("$io", target.origin);
    const query = parameters.toString();
    return `${option.baseUrl}/${encodeURIComponent(target.href)}${query ? `?${query}` : ""}`;
  }
  if (option.contract === "desync-browser") {
    const rawTarget = String(targetUrl);
    const target = new URL(rawTarget);
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      throw new TypeError("Only HTTP and HTTPS target URLs are supported.");
    }
    return `${option.baseUrl}#${encodeURIComponent(rawTarget)}`;
  }

  const url = new URL(option.baseUrl);
  url.searchParams.set("url", String(targetUrl));
  return url.href;
}

async function readResponsePrefix(response, maxBytes = 32768) {
  if (!response.body?.getReader) {
    return (await response.clone().text()).slice(0, maxBytes);
  }

  const reader = response.clone().body.getReader();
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
    await reader.cancel().catch(() => {});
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

export async function verifyProxyContract(baseUrl, fetchImpl = fetch) {
  const base = normalizeProxyBaseUrl(baseUrl);
  if (!base) throw new TypeError("Configure a proxy base URL first.");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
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

    const document = await fetchImpl(
      `${base}/p/${encodeTarget(NOTES_PROXY_TEST_URL)}/`,
      options
    );
    if (!document.ok) {
      throw new Error(`Proxy document check returned HTTP ${document.status}.`);
    }

    const contentType = document.headers?.get("content-type") || "";
    const bodyPrefix = await readResponsePrefix(document);
    if (isFuturnitureAppShell(contentType, bodyPrefix)) {
      throw new Error("The proxy document route returned the Futurniture app shell, not the requested page.");
    }

    return { baseUrl: base, contentType };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("The proxy check timed out after 12 seconds.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifyProxyOption(optionId, fetchImpl = fetch) {
  const id = normalizeProxyOption(optionId);
  const option = NOTES_PROXY_OPTIONS[id];
  if (id === "cosmic") return verifyProxyContract(option.baseUrl, fetchImpl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    if (option.contract === "route-proxy") {
      const response = await fetchImpl(toProxyOptionUrl(id, NOTES_PROXY_TEST_URL), {
        mode: "no-cors",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });
      if (response.type !== "opaque" && !response.ok) {
        throw new Error(`${option.label} endpoint returned HTTP ${response.status}.`);
      }
      return { optionId: id, baseUrl: option.baseUrl, contentType: "opaque routed page" };
    }

    if (option.contract === "desync-browser") {
      const response = await fetchImpl(toProxyOptionUrl(id, NOTES_PROXY_TEST_URL), {
        mode: "no-cors",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });
      if (response.type !== "opaque" && !response.ok) {
        throw new Error(`${option.label} endpoint returned HTTP ${response.status}.`);
      }
      return { optionId: id, baseUrl: option.baseUrl, contentType: "opaque Desync browser page" };
    }

    const response = await fetchImpl(
      toProxyOptionUrl(id, NOTES_PROXY_TEST_URL),
      {
        mode: "cors",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      }
    );
    if (!response.ok) {
      throw new Error(`${option.label} proxy check returned HTTP ${response.status}.`);
    }

    const contentType = response.headers?.get("content-type") || "";
    const bodyPrefix = await readResponsePrefix(response);
    if (isFuturnitureAppShell(contentType, bodyPrefix)) {
      throw new Error(`${option.label} returned the Futurniture app shell, not the requested page.`);
    }
    if (!contentType || /image\/gif/i.test(contentType)) {
      throw new Error(`${option.label} did not return a proxied document.`);
    }

    return { optionId: id, baseUrl: option.baseUrl, contentType };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`${option.label} proxy check timed out after 12 seconds.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifyProxyOptions(preferredOption, fetchImpl = fetch) {
  const preferred = normalizeProxyOption(preferredOption);
  const optionIds = Object.keys(NOTES_PROXY_OPTIONS);
  const start = optionIds.indexOf(preferred);
  const orderedOptions = [
    ...optionIds.slice(start),
    ...optionIds.slice(0, start)
  ];
  const failures = [];

  for (const optionId of orderedOptions) {
    try {
      const result = await verifyProxyOption(optionId, fetchImpl);
      return { ...result, attempted: orderedOptions.slice(0, failures.length + 1), failures };
    } catch (error) {
      failures.push(`${NOTES_PROXY_OPTIONS[optionId].label}: ${error.message}`);
    }
  }

  throw new Error(`All ${optionIds.length} proxy options failed their availability checks. ${failures.join(" ")}`);
}
