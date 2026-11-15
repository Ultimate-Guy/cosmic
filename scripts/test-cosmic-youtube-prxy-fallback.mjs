import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildYouTubePrxyFallback,
  shouldFallbackForYouTubeError,
  youtubeProxyEmbedUrl,
  YOUTUBE_PRXY_FALLBACK_ERROR_CODES
} from "./cosmic-youtube-prxy-fallback.mjs";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
assert.match(communityScript, /shouldFallbackForYouTubeError\(value\)/,
  "The live YouTube player handler should use the shared tested error-code policy");
assert.doesNotMatch(communityScript, /\[5,101,150,153\]\.includes\(value\)/,
  "The player handler must not retain a stale duplicate error-code list");
assert.match(communityScript, /prxy-shell-fallback/,
  "The Desync and Math fallback shell chrome should be hidden in the player");
assert.match(communityScript, /function leave\(\)\{clearPlayerTimers\(\);clearPrxyFallback\(\);\}/,
  "Leaving the video view should remove the active proxy iframe");
assert.match(communityScript, /style\.transform='translateY\(-88px\)'/,
  "The Desync and Math shell toolbar should be cropped even if stylesheet rules are cached");
const youtubeScript = await readFile(new URL("../youtube/youtube.js", import.meta.url), "utf8");
assert.match(youtubeScript, /name!=='watch'\)window\.CosmicYoutubeCommunity\?\.leave\?\.\(\)/,
  "YouTube navigation should notify the fallback player when the user leaves Watch");

for (const code of YOUTUBE_PRXY_FALLBACK_ERROR_CODES) {
  assert.equal(shouldFallbackForYouTubeError(code), true, `error ${code} should trigger fallback`);
}
for (const code of [151, 152]) {
  assert.equal(shouldFallbackForYouTubeError(code), true, `error ${code} should try Cosmic Pr-xy`);
}
for (const code of [0, 2, 100, 1010, NaN]) {
  assert.equal(shouldFallbackForYouTubeError(code), false, `error ${code} should not trigger fallback`);
}

const storage = {
  values: new Map(),
  getItem(key) { return this.values.get(key) ?? null; },
  setItem(key, value) { this.values.set(key, String(value)); }
};
let checkedUrl = "";
const fetchImpl = async (url, options) => {
  checkedUrl = String(url);
  assert.equal(options.mode, "no-cors");
  return { type: "opaque", ok: false, status: 0 };
};

const result = await buildYouTubePrxyFallback("dQw4w9WgXcQ", { storage, fetchImpl });
assert.match(checkedUrl, /^https:\/\/s3\.amazonaws\.com\/desynctutoring\/s\?cosmic=1#/);
assert.equal(result.optionId, "desync");
assert.equal(result.optionLabel, "Option 1");
const target = new URL(decodeURIComponent(new URL(result.url).hash.slice(1)));
assert.equal(target.origin, "https://www.youtube-nocookie.com");
assert.equal(target.pathname, "/embed/dQw4w9WgXcQ");
assert.equal(target.searchParams.get("enablejsapi"), "1");
assert.equal(target.searchParams.get("origin"), "https://s3.amazonaws.com",
  "The proxy URL should identify the selected wrapper origin to the YouTube player");
for (const [option, expectedOrigin] of [
  ["desync", "https://s3.amazonaws.com"],
  ["math", "https://s3.amazonaws.com"],
  ["query", "https://proxy.ikunbeautiful.workers.dev"],
  ["cosmic", "https://cosmicpr0xy.v75ultimate.workers.dev"]
]) {
  assert.equal(
    new URL(youtubeProxyEmbedUrl("dQw4w9WgXcQ", option)).searchParams.get("origin"),
    expectedOrigin,
    `The YouTube origin should match the ${option} proxy wrapper`
  );
}
assert.equal(storage.getItem("cosmicPrxyProxyOptionV1"), "desync");

await assert.rejects(
  () => buildYouTubePrxyFallback("not-a-video-id", { storage, fetchImpl }),
  /valid 11-character YouTube video ID/
);

process.stdout.write("Cosmic YouTube Pr-xy fallback tests passed.\n");
