import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildYouTubePrxyFallback } from "./cosmic-youtube-prxy-fallback.mjs";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
const youtubeScript = await readFile(new URL("../youtube/youtube.js", import.meta.url), "utf8");

assert.match(communityScript, /window\.location\.assign\(route\.url\)/,
  "Proxy fallback should navigate the top-level page, not put another iframe inside Cosmic");
const fullscreenCall = communityScript.indexOf("const fullscreenRequest=openPrxyFullscreen()");
const proxyNavigation = communityScript.indexOf("window.location.assign(route.url)");
assert.ok(fullscreenCall >= 0 && fullscreenCall < proxyNavigation,
  "Fullscreen should be attempted before navigating to the proxy watch page");
assert.match(communityScript, /function showPlayerFailure\(message\)/,
  "YouTube player errors should replace the failed embedded player with a readable notice");
assert.match(communityScript, /videoId:state\.current\?\.id/,
  "The player must load the selected video when it is recreated after an error");
assert.match(communityScript, /enablejsapi:1,origin:location\.origin/,
  "The direct YouTube player must identify Cosmic as its IFrame API origin");
assert.match(communityScript, /openPrxyFullscreen\(\)/,
  "The fallback should attempt fullscreen before top-level navigation");
assert.match(communityScript, /function buildPlayer\(\)[\s\S]*?new YT\.Player\('youtubePlayer'/,
  "Playback should use YouTube's direct IFrame Player API instead of a proxy wrapper");
assert.match(youtubeScript, /window\.CosmicYoutubeCommunity\?\.leave\?\.\(\)/,
  "YouTube navigation should clean up player state when leaving Watch");

const result = await buildYouTubePrxyFallback("WXPfcRnz9Z8", async (url) => {
  if (String(url).startsWith("https://proxy.ikunbeautiful.workers.dev/")) {
    return new Response("<!doctype html><title>YouTube</title>", {
      status: 200,
      headers: { "Content-Type": "text/html" }
    });
  }
  throw new Error("Unexpected proxy option was checked");
});
assert.equal(result.optionId, "query", "Top-level YouTube fallback should prefer the page proxy");
const proxyUrl = new URL(result.url);
const target = new URL(proxyUrl.searchParams.get("url"));
assert.equal(target.origin, "https://www.youtube.com");
assert.equal(target.pathname, "/watch", "Fallback should open the full watch page, not /embed");
assert.equal(target.searchParams.get("v"), "WXPfcRnz9Z8");
assert.equal(target.searchParams.get("autoplay"), "1");

const retry = await buildYouTubePrxyFallback("WXPfcRnz9Z8", async (url) => {
  const value = String(url);
  if (value.startsWith("https://proxy.ikunbeautiful.workers.dev/")) {
    return new Response("Unavailable", { status: 503 });
  }
  if (value === "https://cosmicpr0xy.v75ultimate.workers.dev/ok") {
    return new Response(null, { status: 204 });
  }
  if (value.startsWith("https://cosmicpr0xy.v75ultimate.workers.dev/p/")) {
    return new Response("<!doctype html><title>Proxy test</title>", {
      status: 200,
      headers: { "Content-Type": "text/html" }
    });
  }
  throw new Error(`Unexpected proxy option was checked: ${value}`);
});
assert.equal(retry.optionId, "cosmic", "The next available proxy option should be selected when Query fails");
assert.deepEqual(retry.attempted, ["query", "cosmic"]);

process.stdout.write("Cosmic YouTube embed error handling tests passed.\n");
