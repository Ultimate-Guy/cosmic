import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildYouTubePrxyFallback } from "./cosmic-youtube-prxy-fallback.mjs";
import { decodeToken } from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
const youtubeScript = await readFile(new URL("../youtube/youtube.js", import.meta.url), "utf8");
const youtubeHtml = await readFile(new URL("../youtube/youtube.html", import.meta.url), "utf8");

assert.match(communityScript, /panel\.classList\.remove\('hidden'\);[\s\S]*?frame\.src=route\.url/,
  "Proxy fallback should open inside the Cosmic player panel");
assert.match(communityScript, /function closePrxyFallback/,
  "The proxy player should have a close path that returns to Cosmic");
assert.match(communityScript, /function showPlayerFailure\(message\)/,
  "YouTube player errors should show a readable notice");
const playerFailure = communityScript.slice(
  communityScript.indexOf("function showPlayerFailure"),
  communityScript.indexOf("function closePrxyFallback")
);
assert.match(playerFailure, /player\.classList\.add\('is-failed'\)/,
  "Playback errors should preserve the player iframe for the next selected video");
assert.doesNotMatch(playerFailure, /player\.replaceWith|state\.player\.destroy/,
  "Showing a playback error must not permanently replace or destroy the reusable player");
assert.match(communityScript, /\$\('youtubePlayer'\)\?\.classList\.remove\('is-failed'\)/,
  "Selecting another video should restore the reusable player iframe");
assert.match(communityScript, /pendingVideoId=item\.id/,
  "A newly selected video should be queued when the YouTube player has not finished initializing");
assert.match(youtubeScript, /if\(!window\.CosmicYoutubeCommunity\?\.hasPlayer\?\.\(\)\)\$\('youtubePlayer'\)\.src=embedUrl\(item\.id\)/,
  "The selected video URL must be configured before the IFrame API attaches without resetting an existing player");
assert.match(youtubeScript, /enablejsapi=1&origin=\$\{encodeURIComponent\(location\.origin\)\}/,
  "The direct YouTube iframe URL must identify Cosmic as its IFrame API origin");
assert.match(communityScript, /playerFrame\.referrerPolicy='strict-origin-when-cross-origin'/,
  "The YouTube iframe must send a strict origin referrer for client identification");
assert.match(communityScript, /new YT\.Player\(playerFrame,\{events:/,
  "The IFrame API should attach to the preconfigured iframe instead of replacing its source settings");
assert.doesNotMatch(communityScript, /new YT\.Player\([^;]*videoId:/,
  "The IFrame API must not recreate the player without the configured iframe referrer policy");
assert.match(communityScript, /Use YouTube’s fullscreen control inside the player/,
  "The embedded Pr-xy page should use its own video fullscreen control");
assert.match(communityScript, /openShortThroughPrxy/,
  "Shorts should expose the same proxy fallback as standard videos");
assert.match(communityScript, /function attachShortPlayers\(\)[\s\S]*?onError:event=>/,
  "Shorts playback errors should automatically invoke the proxy fallback");
assert.match(youtubeScript, /data-short-proxy=/,
  "Each Short should expose a per-video proxy fallback action");
assert.match(communityScript, /\[5,101,150,151\]\.includes\(value\)/,
  "HTML5 playback failures should also trigger the proxy fallback");
assert.match(communityScript, /frame\.src='about:blank'/,
  "Closing or leaving the Watch view should stop and clear the previous proxy video");
assert.match(youtubeHtml, /id="youtubePrxyExit"/,
  "The proxy player should expose an Exit video control");
assert.match(youtubeHtml, /id="youtubePrxyFrame"[^>]*allowfullscreen/,
  "The Desync frame should allow the YouTube player to use its native fullscreen control");
assert.match(youtubeHtml, /<meta name="referrer" content="strict-origin-when-cross-origin">/,
  "The YouTube page should set a referrer policy that supplies client identification");
assert.match(youtubeHtml, /id="youtubePlayer"[^>]*referrerpolicy="strict-origin-when-cross-origin"/,
  "The primary iframe should explicitly retain the strict origin referrer policy");
assert.match(youtubeScript, /window\.CosmicYoutubeCommunity\?\.leave\?\.\(\)/,
  "YouTube navigation should clean up player state when leaving Watch");

const result = await buildYouTubePrxyFallback("WXPfcRnz9Z8", async (url, options) => {
  if (options.mode === "cors") throw new TypeError("CORS access denied");
  return { type: "opaque" };
});
assert.equal(result.optionId, "cosmic", "YouTube fallback should start with Cosmic (Option 11)");
assert.equal(result.optionLabel, "Option 11");
assert.equal(result.verification, "opaque",
  "A CORS-hidden fallback must not claim its provider response was verified");
const proxyUrl = new URL(result.url);
const token = proxyUrl.pathname.split("/").filter(Boolean).at(-1);
const target = new URL(decodeToken(token));
assert.equal(target.origin, "https://www.youtube-nocookie.com");
assert.equal(target.pathname, "/embed/WXPfcRnz9Z8",
  "Fallback should use YouTube's embeddable single-video route, not the frame-blocked watch page");
assert.equal(target.searchParams.get("autoplay"), "1");
assert.equal(target.searchParams.get("enablejsapi"), "1");
assert.equal(target.searchParams.get("origin"), "https://cosmicpr0xy.v75ultimate.workers.dev",
  "YouTube's IFrame API origin should match the selected proxy host");
const secondRoute = await buildYouTubePrxyFallback("WXPfcRnz9Z8", async (url, options) => {
  if (String(url).startsWith("https://cosmicpr0xy.v75ultimate.workers.dev/")) {
    throw new TypeError("Proxy host unreachable");
  }
  if (options.mode === "cors") throw new TypeError("CORS access denied");
  return { type: "opaque" };
});
assert.equal(secondRoute.optionId, "query",
  "Fallback should skip the removed route when the first is unreachable");
assert.equal(new URL(decodeToken(new URL(secondRoute.url).pathname.split("/").filter(Boolean).at(-1)))
  .searchParams.get("origin"), "https://proxy.ikunbeautiful.workers.dev");
await assert.rejects(() => buildYouTubePrxyFallback("bad-id"), /11-character/,
  "Fallback should reject invalid video identifiers");

process.stdout.write("Cosmic YouTube embed error handling tests passed.\n");
