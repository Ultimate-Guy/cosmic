export const NOTES_PROXY_OPTION_STORAGE_KEY = "cosmicPrxyProxyOptionV3";
export const DEFAULT_NOTES_PROXY_OPTION = "futurniture";
export const NOTES_PROXY_OPTIONS = Object.freeze({
  futurniture: {
    label: "Option 1",
    baseUrl: "https://futurniture.site/api/notes",
    contract: "notes-proxy"
  },
  mnm: {
    label: "Option 2",
    baseUrl: "https://mnm.business/api/notes",
    contract: "notes-proxy"
  },
  ayoni: {
    label: "Option 3",
    baseUrl: "https://f.ayoni.net/api/notes",
    contract: "notes-proxy"
  },
  cloudfront: {
    label: "Option 4",
    baseUrl: "https://d3v9i36n9qwn0t.cloudfront.net/m/n4b4odf1/h2focqrd",
    contract: "route-proxy",
    referrerPolicy: "strict-origin"
  },
  angelfern: {
    label: "Option 5",
    baseUrl: "https://s3.amazonaws.com/angelfern/index.html?route=%2Fsearch%3Fquery%3DaHR0cHM6Ly95b3V0dWJlLmNvbQ%253D%253D%26v%3D%25221%2522"
  },
  learnhive: {
    label: "Option 6",
    baseUrl: "https://learnhive.us-lax-4.linodeobjects.com/q/r/05380e224063435f092509315c2b085e0e23177d5d30180202"
  },
  s3proxy7: {
    label: "Option 7",
    baseUrl: "https://s3.amazonaws.com/rookclass/m/iztznhj5/wdx64v5a",
    contract: "route-proxy"
  },
  s3proxy8: {
    label: "Option 8",
    baseUrl: "https://rookclass.s3.amazonaws.com/m/4nxbtpv1/4863hgdk",
    contract: "route-proxy"
  },
  s3proxy9: {
    label: "Option 9",
    baseUrl: "https://aokjezxu6bq.map.azionedge.net/~/sj/ovrpwoz1/yzgdaa9b",
    contract: "route-proxy",
    referrerPolicy: "strict-origin"
  },
  s3proxy10: {
    label: "Option 10",
    baseUrl: "https://judg0kzqjeu.map.azionedge.net/~/sj/72bg4evz/bm5imork",
    contract: "route-proxy"
  },
  s3proxy11: {
    label: "Option 11",
    baseUrl: "https://2rimjouwuyw.map.azionedge.net/~/sj/0hy02myz/bbpub6lc",
    contract: "route-proxy"
  },
  s3proxy12: {
    label: "Option 12",
    baseUrl: "https://s3.amazonaws.com/desynctutoring/s?cosmic=1",
    contract: "desync-browser"
  },
  s3proxy13: {
    label: "Option 13",
    baseUrl: "https://s3.amazonaws.com/math/s?cosmic=1",
    contract: "desync-browser"
  }
});
export const NOTES_PROXY_TEST_URL = "https://example.com";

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
  if (option.contract === "notes-proxy") {
    return toProxyDocumentUrl(option.baseUrl, targetUrl);
  }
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
    parameters.set("$io", target.origin);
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

function isProxyErrorDocument(contentType, bodyPrefix) {
  const content = `${String(contentType || "")}\n${String(bodyPrefix || "")}`;
  return /<Code>\s*(?:AccessDenied|NoSuchKey)\s*<\/Code>|AccessDenied|NoSuchKey|Access Denied|Key not found/i.test(content);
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
    if (isProxyErrorDocument(contentType, bodyPrefix)) {
      throw new Error("The proxy document route returned an AccessDenied or missing-key error page.");
    }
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

export async function verifyProxyOption(optionId, fetchImpl = fetch, targetUrl = NOTES_PROXY_TEST_URL) {
  const id = normalizeProxyOption(optionId);
  const option = NOTES_PROXY_OPTIONS[id];
  if (id === "cosmic") return verifyProxyContract(option.baseUrl, fetchImpl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    if (option.contract === "route-proxy" || option.contract === "notes-proxy") {
      const url = toProxyOptionUrl(id, targetUrl);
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
      return { optionId: id, baseUrl: option.baseUrl, contentType, verification: "verified" };
    }

    if (option.contract === "desync-browser") {
      const response = await fetchImpl(toProxyOptionUrl(id, targetUrl), {
        mode: "no-cors",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });
      if (response.type !== "opaque" && !response.ok) {
        throw new Error(`${option.label} endpoint returned HTTP ${response.status}.`);
      }
      return {
        optionId: id,
        baseUrl: option.baseUrl,
        contentType: "opaque Desync browser page",
        verification: "opaque"
      };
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
    if (isProxyErrorDocument(contentType, bodyPrefix)) {
      throw new Error(`${option.label} returned an AccessDenied or missing-key error page.`);
    }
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
