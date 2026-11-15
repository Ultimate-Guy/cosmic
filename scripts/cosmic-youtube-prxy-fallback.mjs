import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTIONS,
  NOTES_PROXY_OPTION_STORAGE_KEY,
  normalizeProxyOption,
  toProxyOptionUrl,
  verifyProxyOptions
} from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
export const YOUTUBE_PRXY_FALLBACK_ERROR_CODES = Object.freeze([5, 101, 150, 151, 152, 153]);

export function shouldFallbackForYouTubeError(code) {
  return YOUTUBE_PRXY_FALLBACK_ERROR_CODES.includes(Number(code));
}

export function youtubeProxyEmbedUrl(videoId, optionId) {
  const id = String(videoId || "").trim();
  if (!VIDEO_ID_PATTERN.test(id)) {
    throw new TypeError("A valid 11-character YouTube video ID is required.");
  }

  const option = NOTES_PROXY_OPTIONS[normalizeProxyOption(optionId)];
  const origin = new URL(option.baseUrl).origin;
  const url = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`);
  url.searchParams.set("rel", "0");
  url.searchParams.set("playsinline", "1");
  url.searchParams.set("controls", "1");
  url.searchParams.set("enablejsapi", "1");
  url.searchParams.set("origin", origin);
  return url.href;
}

export async function buildYouTubePrxyFallback(videoId, options = {}) {
  const id = String(videoId || "").trim();
  if (!VIDEO_ID_PATTERN.test(id)) {
    throw new TypeError("A valid 11-character YouTube video ID is required.");
  }

  const storage = options.storage ?? globalThis.localStorage;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  if (typeof fetchImpl !== "function") {
    throw new TypeError("Fetch is not available for the Cosmic Pr-xy connection check.");
  }

  let storedOption = DEFAULT_NOTES_PROXY_OPTION;
  try {
    storedOption = storage?.getItem(NOTES_PROXY_OPTION_STORAGE_KEY) || DEFAULT_NOTES_PROXY_OPTION;
  } catch {
    // A blocked localStorage read should not prevent the default proxy from being tried.
  }

  const preferredOption = normalizeProxyOption(storedOption);
  const result = await verifyProxyOptions(preferredOption, fetchImpl);

  try {
    storage?.setItem(NOTES_PROXY_OPTION_STORAGE_KEY, result.optionId);
  } catch {
    // The route can still be used for this video even if the preference cannot be saved.
  }

  const target = youtubeProxyEmbedUrl(id, result.optionId);
  return {
    url: toProxyOptionUrl(result.optionId, target),
    optionId: result.optionId,
    optionLabel: NOTES_PROXY_OPTIONS[result.optionId]?.label || "Cosmic Pr-xy"
  };
}
