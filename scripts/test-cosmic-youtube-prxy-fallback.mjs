import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  buildYouTubePrxyFallback,
  shouldFallbackForYouTubeError,
  YOUTUBE_PRXY_FALLBACK_ERROR_CODES
} from "./cosmic-youtube-prxy-fallback.mjs";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
assert.match(communityScript, /shouldFallbackForYouTubeError\(value\)/,
  "The live YouTube player handler should use the shared tested error-code policy");
assert.doesNotMatch(communityScript, /\[5,101,150,153\]\.includes\(value\)/,
  "The player handler must not retain a stale duplicate error-code list");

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
assert.match(result.url, /^https:\/\/s3\.amazonaws\.com\/desynctutoring\/s\?cosmic=1#https%3A%2F%2Fwww\.youtube\.com%2Fwatch%3Fv%3DdQw4w9WgXcQ$/);
assert.equal(storage.getItem("cosmicPrxyProxyOptionV1"), "desync");

await assert.rejects(
  () => buildYouTubePrxyFallback("not-a-video-id", { storage, fetchImpl }),
  /valid 11-character YouTube video ID/
);

process.stdout.write("Cosmic YouTube Pr-xy fallback tests passed.\n");
