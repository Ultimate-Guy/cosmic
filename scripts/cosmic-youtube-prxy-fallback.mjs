import {
  NOTES_PROXY_OPTIONS,
  toProxyOptionUrl,
  verifyProxyOption
} from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_PROXY_OPTION = "desync";
const DESYNC_ORIGIN = new URL(NOTES_PROXY_OPTIONS[YOUTUBE_PROXY_OPTION].baseUrl).origin;

export async function buildYouTubePrxyFallback(videoId, fetchImpl = fetch) {
  const id = String(videoId || "").trim();
  if (!VIDEO_ID_PATTERN.test(id)) {
    throw new TypeError("A valid 11-character YouTube video ID is required.");
  }

  const result = await verifyProxyOption(YOUTUBE_PROXY_OPTION, fetchImpl);
  const target = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`);
  target.searchParams.set("autoplay", "1");
  target.searchParams.set("playsinline", "1");
  target.searchParams.set("enablejsapi", "1");
  target.searchParams.set("origin", DESYNC_ORIGIN);
  target.searchParams.set("rel", "0");

  return {
    ...result,
    optionId: YOUTUBE_PROXY_OPTION,
    url: toProxyOptionUrl(YOUTUBE_PROXY_OPTION, target.href),
    optionLabel: NOTES_PROXY_OPTIONS[YOUTUBE_PROXY_OPTION].label
  };
}
