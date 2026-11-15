import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const communityScript = await readFile(new URL("./cosmic-youtube-community.js", import.meta.url), "utf8");
const youtubeScript = await readFile(new URL("../youtube/youtube.js", import.meta.url), "utf8");

assert.doesNotMatch(communityScript, /buildYouTubePrxyFallback|tryAutomaticPrxyFallback|cosmic-youtube-prxy-fallback/,
  "YouTube playback errors must not be sent through proxy wrappers that cause error 153");
assert.match(communityScript, /function showPlayerFailure\(message\)/,
  "YouTube player errors should replace the failed embedded player with a readable notice");
assert.match(communityScript, /videoId:state\.current\?\.id/,
  "The player must load the selected video when it is recreated after an error");
assert.match(communityScript, /enablejsapi:1,origin:location\.origin/,
  "The direct YouTube player must identify Cosmic as its IFrame API origin");
assert.match(communityScript, /client\/referrer identity was missing/i,
  "Error 153 should explain why proxy retry is disabled");
assert.match(communityScript, /video owner or network restrictions/,
  "Embed restrictions should be distinguished from transient proxy errors");
assert.match(communityScript, /function buildPlayer\(\)[\s\S]*?new YT\.Player\('youtubePlayer'/,
  "Playback should use YouTube's direct IFrame Player API instead of a proxy wrapper");
assert.match(youtubeScript, /window\.CosmicYoutubeCommunity\?\.leave\?\.\(\)/,
  "YouTube navigation should clean up player state when leaving Watch");
assert.doesNotMatch(youtubeScript, /PrxyFallback|prxy-fallback/i,
  "YouTube playback must not invoke automatic proxy fallback");

process.stdout.write("Cosmic YouTube embed error handling tests passed.\n");
