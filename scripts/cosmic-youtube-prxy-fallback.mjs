import {
  NOTES_PROXY_OPTIONS,
  toProxyOptionUrl,
  verifyProxyOption
} from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs?v=cosmic-prxy-v22";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_PROXY_OPTIONS = ["futurniture", "cosmic", "query"];

export async function buildYouTubePrxyFallback(videoId, fetchImpl = fetch) {
  const id = String(videoId || "").trim();
  if (!VIDEO_ID_PATTERN.test(id)) {
    throw new TypeError("A valid 11-character YouTube video ID is required.");
  }

  const target = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`);
  target.searchParams.set("autoplay", "1");
  target.searchParams.set("playsinline", "1");
  target.searchParams.set("enablejsapi", "1");
  target.searchParams.set("rel", "0");

  const failures = [];
  for (const optionId of YOUTUBE_PROXY_OPTIONS) {
    const option = NOTES_PROXY_OPTIONS[optionId];
    if (!option) continue;
    target.searchParams.set("origin", new URL(option.baseUrl).origin);
    try {
      const result = await verifyProxyOption(optionId, fetchImpl, target.href);
      return {
        ...result,
        optionId,
        url: toProxyOptionUrl(optionId, target.href),
        optionLabel: option.label
      };
    } catch (error) {
      failures.push(`${option.label}: ${error.message}`);
    }
  }

  throw new Error(`All Cosmic Pr-xy video routes failed. ${failures.join(" ")}`);
}

export async function buildYouTubeWatchPrxyFallback(videoId, fetchImpl = fetch) {
  const id = String(videoId || "").trim();
  if (!VIDEO_ID_PATTERN.test(id)) {
    throw new TypeError("A valid 11-character YouTube video ID is required.");
  }

  const targetUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  const failures = [];
  for (const optionId of YOUTUBE_PROXY_OPTIONS) {
    const option = NOTES_PROXY_OPTIONS[optionId];
    if (!option) continue;
    try {
      const result = await verifyProxyOption(optionId, fetchImpl, targetUrl);
      return {
        ...result,
        optionId,
        url: toProxyOptionUrl(optionId, targetUrl),
        optionLabel: option.label
      };
    } catch (error) {
      failures.push(`${option.label}: ${error.message}`);
    }
  }

  throw new Error(`All Cosmic Pr-xy watch routes failed. ${failures.join(" ")}`);
}
