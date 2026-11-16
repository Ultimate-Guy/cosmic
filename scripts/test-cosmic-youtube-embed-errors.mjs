import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildYouTubePrxyFallback } from "./cosmic-youtube-prxy-fallback.mjs";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
const youtubeScript = await readFile(new URL("../youtube/youtube.js", import.meta.url), "utf8");
const youtubeHtml = await readFile(new URL("../youtube/youtube.html", import.meta.url), "utf8");

assert.match(communityScript, /panel\.classList\.remove\('hidden'\);[\s\S]*?frame\.src=route\.url/,
  "Proxy fallback should open inside the Cosmic player panel");
assert.match(communityScript, /function closePrxyFallback/,
  "The proxy player should have a close path that returns to Cosmic");
assert.match(communityScript, /function showPlayerFailure\(message\)/,
  "YouTube player errors should replace the failed embedded player with a readable notice");
assert.match(youtubeScript, /\$\('youtubePlayer'\)\.src=embedUrl\(item\.id\)/,
  "The selected video URL must be configured before the IFrame API attaches");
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

const result = await buildYouTubePrxyFallback("WXPfcRnz9Z8", async () => {
  return { type: "opaque", ok: false };
});
assert.equal(result.optionId, "desync", "YouTube fallback should use Desync Option 1");
const proxyUrl = new URL(result.url);
const target = new URL(decodeURIComponent(proxyUrl.hash.slice(1)));
assert.equal(target.origin, "https://www.youtube-nocookie.com");
assert.equal(target.pathname, "/embed/WXPfcRnz9Z8",
  "Fallback should use YouTube's embeddable single-video route, not the frame-blocked watch page");
assert.equal(target.searchParams.get("autoplay"), "1");
assert.equal(target.searchParams.get("enablejsapi"), "1");
assert.equal(target.searchParams.get("origin"), "https://s3.amazonaws.com",
  "YouTube's IFrame API origin should match the Desync shell that embeds it");

process.stdout.write("Cosmic YouTube embed error handling tests passed.\n");
