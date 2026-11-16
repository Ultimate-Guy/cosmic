import {
  NOTES_PROXY_OPTIONS,
  toProxyOptionUrl,
  verifyProxyOptions
} from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_PROXY_PREFERENCE = "query";

export async function buildYouTubePrxyFallback(videoId, fetchImpl = fetch) {
  const id = String(videoId || "").trim();
  if (!VIDEO_ID_PATTERN.test(id)) {
    throw new TypeError("A valid 11-character YouTube video ID is required.");
  }

  const result = await verifyProxyOptions(YOUTUBE_PROXY_PREFERENCE, fetchImpl);
  const target = new URL("https://www.youtube.com/watch");
  target.searchParams.set("v", id);
  target.searchParams.set("autoplay", "1");
  const optionId = result.optionId || result.attempted?.at(-1) || YOUTUBE_PROXY_PREFERENCE;

  return {
    ...result,
    optionId,
    url: toProxyOptionUrl(optionId, target.href),
    optionLabel: NOTES_PROXY_OPTIONS[optionId].label
  };
}
