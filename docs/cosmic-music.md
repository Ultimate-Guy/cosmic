# Cosmic Music

The Listening Room plays tracks already saved in Cosmic Studio music packs on this browser. Type a track or pack name at any time to search across saved music, regardless of the current view. You can combine words from a track and its pack. Escape or the search field's clear button returns to the previous view. Submitting an unmatched search opens the Online Streaming catalog with the same query. Favorites, Recently played and Queue are local. Import audio through **Add music in Studio**.

**Online Streaming** searches the live track catalog and shows public artwork and track details in Cosmic. **Open track in music panel** opens the corresponding track on the synced fork inside a bounded frame, not in a new tab. The fork's sidebar is hidden in this view. Cosmic's page navigation stays available, and **Close music panel** unloads the frame and returns focus. If the published source isn't ready, the frame shows an unavailable message rather than redirecting to Monochrome.

[`Ultimate-Guy/music`](https://github.com/Ultimate-Guy/music) contains a client, not a copy of the songs. The shared **Sync game catalogs** workflow publishes the fork frontend to a separate origin, with only its panel routes framable by Cosmic. The catalog metadata and recording service are still operated by Monochrome; deploying or embedding this frontend does not authorize that origin for the full recording stream. Saved Music and the bounded YouTube player are independent options. The YouTube player needs an embeddable video URL.

## Mini player and background playback

Signed-in Cosmic pages served by the Worker have a draggable **Music** button, including the Listening Room, settings, mail, and game wrappers. The public Math page and the ban screen do not load the player; neither do the external sites reached from Cosmic. The popup plays audio from the same saved packs as the Listening Room. It shows the current track and what’s next in the saved pack, with play/pause, previous/next, seek and volume. Browser and operating-system media controls can also show and control the saved track when supported.

Turn on **Settings → Cosmic Music Playback → Continue saved music across Cosmic pages** to keep a per-tab checkpoint. Music keeps playing when you switch browser tabs while the Cosmic page remains open. A full Cosmic page navigation reloads the audio and tries to resume; a browser that blocks autoplay requires **Play** once in the popup. The feature does not request playback on external sites or hide the browser’s audio indicator. It takes priority over the separate single-MP3 Background Music setting. New tabs or windows don’t act as remote controls for another tab’s player.

## Song source and update behavior

Reviewed [`Ultimate-Guy/music`](https://github.com/Ultimate-Guy/music/tree/b91486b5872a5c1da28b98fba029f3023b41bf37) at `b91486b`. The repository contains an application, not a song library:

- `js/music-api.js` delegates song discovery to `TracksStreamerAPI`. `js/tracks-api.js` requests the public Monochrome catalog, normalizes track and release records, and uses the catalog track ID to resolve a recording. Cosmic reads the same public track-search endpoint and accepts both the current typed IDs and older numerical IDs. The in-page details show duration, album, and available public artwork. Cover art loads on visible search results and in the details panel, without cross-origin credentials or a referrer.
- Audio is a different flow. The player resolves a recording to the Monochrome playback service; `js/playback-session.js` performs the provider's verification and obtains a short-lived playback session. The repo isn't an audio license or a supported way to run that backend on another origin. Cosmic does not reuse playback sessions or relay audio.
- Song metadata updates as Monochrome publishes catalog changes, without a Cosmic release. The standalone frontend follows the fork after the next scheduled (05:07, 13:07 or 21:07 UTC) or manual `sync-hosted-sources` run; the native Cosmic catalog UI is its own client. Publishing the frontend does not give it access to the official streaming backend.
