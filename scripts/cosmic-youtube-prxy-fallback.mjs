import {
  NOTES_PROXY_OPTIONS,
  toProxyOptionUrl,
  verifyProxyOption
} from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_PROXY_OPTIONS = ["futurniture", "mnm", "dragin", "ayoni"];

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

  throw new Error(`All four Cosmic Pr-xy video routes failed. ${failures.join(" ")}`);
}
