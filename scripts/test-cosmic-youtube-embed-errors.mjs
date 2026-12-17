import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildYouTubePrxyFallback } from "./cosmic-youtube-prxy-fallback.mjs";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
const youtubeScript = await readFile(new URL("../youtube/youtube.js", import.meta.url), "utf8");
const youtubeHtml = await readFile(new URL("../youtube/youtube.html", import.meta.url), "utf8");

assert.match(communityScript, /input\.value=route\.videoUrl;link\.href=route\.launchUrl/);
assert.match(communityScript, /target="_blank" rel="noopener"/);
assert.doesNotMatch(communityScript, /frame\.src=route|window\.open\(/);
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
assert.match(communityScript, /openShortThroughPrxy/,
  "Shorts should expose the same proxy fallback as standard videos");
assert.match(communityScript, /function attachShortPlayers\(\)[\s\S]*?onError:event=>/,
  "Shorts playback errors should automatically invoke the proxy fallback");
assert.match(youtubeScript, /data-short-proxy=/,
  "Each Short should expose a per-video proxy fallback action");
assert.match(communityScript, /\[5,101,150,151,153\]\.includes\(value\)/,
  "HTML5 playback failures should also trigger the proxy fallback");
assert.match(youtubeHtml, /id="youtubePrxyFallback" hidden/);
assert.match(youtubeHtml, /id="shortPrxyFallback" hidden/);
assert.doesNotMatch(youtubeHtml, /id="youtubePrxyFrame"/);
assert.match(youtubeHtml, /<meta name="referrer" content="strict-origin-when-cross-origin">/,
  "The YouTube page should set a referrer policy that supplies client identification");
assert.match(youtubeHtml, /id="youtubePlayer"[^>]*referrerpolicy="strict-origin-when-cross-origin"/,
  "The primary iframe should explicitly retain the strict origin referrer policy");
assert.match(youtubeScript, /window\.CosmicYoutubeCommunity\?\.leave\?\.\(\)/,
  "YouTube navigation should clean up player state when leaving Watch");

const origin = "https://cosmicv2.v75ultimate.workers.dev";
const registry = JSON.parse(await readFile(new URL("../apps/apps.json", import.meta.url), "utf8"));
const dogehub = registry.find(app => app.name === "Cosmic Pr-xy").path;
assert.match(dogehub, /@[a-f0-9]{40}\/index\.svg$/);
const launcher = origin + "/apps/app.html?" + new URLSearchParams({url:dogehub,name:"Cosmic Pr-xy"});
for(const page of [origin+"/youtube/youtube.html","https://ultimate-guy.github.io/cosmic/youtube/youtube.html"]){
  assert.deepEqual(buildYouTubePrxyFallback("WXPfcRnz9Z8",page),{launchUrl:launcher,videoUrl:"https://www.youtube.com/watch?v=WXPfcRnz9Z8"});
  assert.deepEqual(buildYouTubePrxyFallback("WXPfcRnz9Z8",page,{shorts:true}),{launchUrl:launcher,videoUrl:"https://www.youtube.com/shorts/WXPfcRnz9Z8"});
}
assert.throws(()=>buildYouTubePrxyFallback("bad-id",origin),/11-character/);
console.log("Cosmic YouTube pinned DogeHub handoff and embed error handling passed.");
