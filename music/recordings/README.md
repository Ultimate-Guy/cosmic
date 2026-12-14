# Supplying recordings to Cosmic

Cosmic's download catalog syncs **approved audio files** from the `main` branch of `Ultimate-Guy/music`. The fork's Monochrome searches, listening history, app downloads, and remote provider catalog are not Git files and are not synced. The folder below belongs **in the music fork**; don't check large audio files into the Cosmic code repository.

1. Add your recordings to `cosmic-music/audio/` in the music fork. Use ordinary Git audio files, not Git LFS pointers or URLs, and only add originals you have permission to redistribute, public-domain works, or recordings with a suitable redistribution license. Use simple ASCII filenames. Maximum size is 96 MiB per track; smaller files are recommended.
2. Add `cosmic-music/manifest.json` in that fork:

   ```json
   {
     "tracks": [
       {
         "id": "my-recording",
         "file": "cosmic-music/audio/my-recording.flac",
         "title": "My recording",
         "artist": "Your name",
         "license": "CC-BY-4.0",
         "credit": "Recorded by Your name; licensed CC BY 4.0"
       }
     ]
   }
   ```

   Keep each ID stable. Supported licenses: `original-with-permission`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `public-domain`. Include proper attribution and any notices in `credit`. The whole catalog can contain up to 256 entries. Removing a track from the manifest removes it from the catalog on the next publish; use `{ "tracks": [] }` to retire the whole catalog.
3. After Cosmic’s changes are deployed, wait for the scheduled hosted-source sync or run **Actions → Sync game catalogs → Run workflow → master → sync-hosted-sources**. It validates the manifest against the fork commit, compares the approved recordings to the deployed catalog, and skips the music deployment if nothing changed. It does not run code from the music fork or fetch copies of every song in CI. The music source serves approved bytes on request from the pinned revision.
4. In Cosmic Music, search **Browse music** by title or artist and press **Play**. Cosmic downloads and saves the full track before playing it in the built-in player. Select multiple songs and choose **Save selected offline** to save them without playing them. Cosmic stores the complete audio files in this browser, in the same library as manually imported downloads. Saved packs are also available from **Offline Packs**, even without contacting the source again. There is no embedded Monochrome client or live-streaming mode.
