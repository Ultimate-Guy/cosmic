(() => {
  'use strict';
  const VERSION='cosmicSiteTourV5';
  const STATE_KEY=VERSION+'State';
  const SESSION_KEY=VERSION+'Session';
  const MAX_OPENS=2;
  const WEEKLY_VERSION='2026-10-19-cosmic-entry-platform-tour-v5';
  const WEEKLY_STATE_KEY='cosmicWeeklyTourState';
  const base=location.hostname.endsWith('.github.io')?'/cosmic/':'/';

  const loadState=()=>{try{return JSON.parse(localStorage.getItem(STATE_KEY)||'null')}catch(_){return null}};
  const saveState=s=>{try{localStorage.setItem(STATE_KEY,JSON.stringify(s))}catch(_){}};
  const isNewSession=()=>{try{return !sessionStorage.getItem(SESSION_KEY)}catch(_){return true}};
  const markSession=()=>{try{sessionStorage.setItem(SESSION_KEY,'1')}catch(_){}};
  const path=location.pathname||'';
  const isCommandCenter=/\/(?:cosmic\/)?$/.test(path)||path.endsWith('/index.html');
  const isGames=/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(path);
  const platformTourIntentRequested=isGames&&(new URLSearchParams(location.search).get('cosmicPlatformTour')==='1'||(()=>{try{return sessionStorage.getItem('cosmicPlatformTourIntentV1')==='1'}catch(_){return false}})());
  const isSettings=/\/settings\/settings\.html$/i.test(path);
  const isGameShell=/\/pages\/lessons\/game-shell\.html$/i.test(path);
  const isStudio=/\/cosmic-studio\.html$/i.test(path);
  const isGameReportEntry=isStudio&&new URLSearchParams(location.search).get('source')==='game-report';
  // The tour needs to distinguish the normal Command Center from the cloaked shell.
  // Game pages are never treated as cloaked tour pages.
  const isCloakShell=isCommandCenter && document.documentElement?.dataset?.cosmicCloakShell === '1';

  const weeklyState=(()=>{try{return JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'null')}catch(_){return null}})();
  const weekKey=(()=>{const d=new Date();const day=d.getDay();const diff=(day+6)%7;d.setDate(d.getDate()-diff);return d.toISOString().slice(0,10)})();
  const weeklyAlreadyShown=weeklyState?.version===WEEKLY_VERSION&&weeklyState?.week===weekKey;
  const state=loadState()||{version:2,opens:0,active:false,step:0,awaitingEntry:false};
  if(isGameReportEntry){state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);}
  if(isNewSession() && !isGameReportEntry && !platformTourIntentRequested && state.opens<MAX_OPENS){
    state.opens+=1;
    state.active=true;
    state.step=0;
    state.awaitingEntry=false;
    saveState(state);
    markSession();
  }

  if(platformTourIntentRequested)markSession();

  const weeklySteps=[
    {page:'command',selector:'.cc-actions [data-action="games"]',title:"Cosmic Platform · Find it after Cosmic Entry",text:"The Cosmic Platform button is intentionally not on the Command Center. Open Games here. On the Games page, finish Cosmic Entry; after that the floating ☄ Cosmic Platform button appears at the lower-right. This tour continues there.",update:false,highlight:false,autoScroll:false},
    {page:'games',selector:'#password-gate .password-card, #admin-password-gate .password-card, #cosmic-platform-launch',title:"Cosmic Entry · Unlock the platform tools",text:"Complete Cosmic Entry first. The launcher is hidden until the Entry password is accepted, and then the platform tools become available. This button never appears on the Command Center.",update:false,highlight:false,autoScroll:false},
    {page:'games',selector:'#cosmic-platform-launch',title:"Cosmic Platform · Find the launcher",text:"After Entry, look at the lower-right corner of the Games page for the floating ☄ Cosmic Platform button. Click it to open the panel. It appears here only, not on the Command Center.",update:false,highlight:false,autoScroll:false},
    {page:'games',selector:'#cosmic-platform-panel h3',title:"Cosmic Platform · The floating panel",text:"The panel is a compact launcher and utility hub. It can be opened or hidden with the floating launcher; the panel scrolls independently when its contents exceed the available height. Cosmic Studio opens as a separate Cosmic Spaces window, so use that window's × to close it.",autoScroll:true},
    {page:'games',selector:'#cp-engineering',title:'Engineering & Reliability: where the eight ideas live',text:"Open Cosmic Platform and scroll to Engineering & Reliability near the top of the panel. This section is the home for all eight foundations, with links to each manifest or test corpus. The labels explain what is implemented today and what still needs more work.",autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="canary"]',title:"01 · Canary Releases",text:"Open the release manifest here. It records the candidate commit and critical files; production promotion is intentionally manual until preview and rollback have been independently proven.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="compatibility"]',title:"02 · Compatibility Corpus",text:"This is the curated eight-game test set. It stores expected input, focus, resize, and recovery checks. A listed game is a test fixture, not a claim that its gameplay has already passed every browser test.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="profiles"]',title:"03 · Cloud Profile Schema",text:"Schema v1 marks local profile migration. Use Show migration status to see how many local legacy records were backed up. Malformed data is preserved instead of being silently reset.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="observatory"]',title:"04 · Regression Observatory",text:"Open the latest build summary to see machine-readable validation evidence. Build evidence is retained as a CI artifact for 90 days; automatic failure-rate trend charts are not part of this first milestone.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="accessibility"]',title:"05 · Accessibility Compatibility",text:"The corpus records expected keyboard, touch, focus, resize, and recovery behavior. This is an audit foundation—Cosmic does not silently change the internals of cross-origin games.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="integrity"]',title:"06 · Asset Integrity",text:"Open the SHA-256 manifest to inspect hashes and sizes for selected critical files. The first milestone covers a representative subset, not every file in the whole game catalog.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="portability"]',title:"07 · Data Portability & Account Recovery",text:"Use Export local Cosmic data to download saved browser data without account credentials. This protects portability, but it is not a password reset or a complete account recovery system.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="portability"] [data-export-local]',title:"Export your local data",text:"Click Export local Cosmic data to download a JSON file. The export excludes account tokens, passwords, and sync metadata; keep the downloaded file private because it can contain your saved Cosmic activity and preferences.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="contracts"]',title:"08 · API Contract Tests",text:"The build checks frontend/Worker expectations for profile, account, password, export, and activity endpoints. Open the linked test source to see which route assumptions are being checked.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-close]',title:"Platform control · Close the panel",text:"Close hides the Cosmic Platform panel; it does not close the current page or sign you out. Reopen the panel using the floating ☄ Cosmic Platform button.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="games"]',title:"Cosmic Platform · Cosmic Spaces",text:"These buttons open Cosmic surfaces in their own movable/resizable Cosmic Spaces windows. Games opens the game library, YouTube opens Cosmic YouTube, Apps opens the app area, Studio opens creator/report/account tools, and Current Page opens a window for the page you are already viewing.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="games"]',title:"Cosmic Spaces · Games",text:"Games opens the Cosmic game library in a separate window. From there, launch a game, browse the registry, and use each game's own controls. Opening a window does not close the page you started from.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="youtube"]',title:"Cosmic Spaces · YouTube",text:"This opens Cosmic YouTube in its own window. It is separate from the game and app surfaces, so you can switch between windows instead of navigating away from your current page.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="apps"]',title:"Cosmic Spaces · Apps",text:"Apps opens Cosmic's app directory in a separate window. Use it to explore available web apps while keeping the original page open.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="current"]',title:"Cosmic Spaces · Current Page",text:"Current Page opens the exact page you're on in a Cosmic Spaces window. It uses the current URL and page title, which is handy when you want a second view without replacing the original tab.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="studio"]',title:"Cosmic Spaces · Open Cosmic Studio",text:"Cosmic Studio is the home for offline packs, source audits, recording, submissions, game reports, extensions, permissions, controller inspection, and account data. Press Next to open its actual Studio window; the tour will continue inside it and scroll to each control.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel #cp-user',title:"Cloud Profile · Username",text:"Enter any username for Cosmic Cloud account creation/connection. A non-empty password is required, with no minimum length rule. The current locally remembered username is prefilled when available. A username by itself is not proof of an authenticated Cloud session; Connect verifies or creates the account and then syncs your Cosmic data.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-account]',title:"Cloud Profile · Create / Connect",text:"This asks Cosmic Cloud to reserve or connect the chosen username. The status response underneath tells you whether it connected or why it failed. Use a username you control and follow the account prompts; don't share account credentials.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-sync]',title:"Cloud Profile · Sync Profile",text:"Sync submits the currently available local profile to the Cloud API. It requires a connected profile and a valid account token. A failed response is displayed in the status area; don't assume data synced just because the button was clicked.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-events]',title:"Arcade Network · Load Event",text:"Load Event asks the Arcade Network for the current event. If an event is active, the panel displays its details; if none is active or the request fails, you may see an empty/no-event state. This button doesn't join an event or award a badge by itself.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel #cp-room',title:"Game Rooms · Room name",text:"Enter the name for a room you want to create. If you leave it blank, Cosmic uses the default name Cosmic Room. Room membership is backed by Cosmic Rooms, so the create/join result is what confirms the room action.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-create-room]',title:"Game Rooms · Create Room",text:"Create Room generates a short join code and asks the Cosmic Rooms service to create the room. After success, the status area shows the room name, join code, member list, and a Leave Room control. If the request fails, read the status message.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel #cp-code',title:"Game Rooms · Join code",text:"Paste or type the room code shared by the host. Codes are normalized to uppercase when you join. Only use a code from a person or room you intend to join.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-join-room]',title:"Game Rooms · Join Room",text:"Join Room sends the entered code to Cosmic Rooms. When the join succeeds, the room status updates with its name, code, members, and Leave Room action. A code alone doesn't mean you're a member—the service must accept the join.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel #cp-entry',title:"Developer Tools · Source entry",text:"This developer-only input appears only when Cosmic recognizes the authorized developer account in this browser. Enter an HTML entry URL or path to inspect it with the developer actions below. Other users won't see these steps, and the tour skips them automatically.",optional:true,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-foundry]',title:"Developer Tools · Foundry Scan",text:"Foundry Scan runs the current Cosmic Foundry scanner on the entry you entered and prints its report. A scan helps inspect and normalize an import, but it is not a substitute for reviewing source ownership, dependencies, and actual runtime behavior.",optional:true,highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-shield]',title:"Developer Tools · Deployment Shield",text:"Deployment Shield runs the platform's available integrity checks and displays the result. Use it as a pre-release signal; a passing static check cannot prove every remote game works in every browser.",optional:true,highlight:false,autoScroll:true},

    {page:'studio',selector:'#offline',title:"Update 1 of 10 · Offline Game Packs",text:"This card manages optional local caching of supported Cosmic game entry files. Packs can reduce repeat network fetches and help with offline testing, but they do not guarantee that a game works offline if it still needs remote scripts, APIs, images, or services.",autoScroll:true},
    {page:'studio',selector:'#pack-game',title:"Offline packs · Choose a game",text:"Choose one of the local Cosmic games in the list. The selector is populated from the current local game registry; it is not the full external UGS catalogue. Select the exact game whose entry file you want cached.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#install-pack',title:"Offline packs · Install entry pack",text:"This fetches and stores the selected eligible entry file in the offline-pack cache. Cosmic measures the fetched entry size where supported and lists installed packs below. Installation is user initiated and can fail for remote/CORS-restricted sources.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#remove-packs',title:"Offline packs · Remove installed packs",text:"Remove installed packs clears the offline packs managed by this tool. It is separate from the main Cosmic shell cache, so removing packs should not uninstall Cosmic or erase cloud account data.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#pack-size',title:"Offline packs · Size, progress, and installed list",text:"The meter shows installation progress. The size text reports measured entry size where possible, and the list shows cached packs and their status. A cached HTML entry cannot make remote dependencies or server-driven game logic available offline.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#source-locks',title:"Update 2 of 10 · Game Source Lockfiles",text:"Lockfiles provide an auditable snapshot of game registry source URLs and pinned revisions. They help spot mutable branches and compare changes over time. A source snapshot or rollback proposal does not deploy or execute code.",autoScroll:true},
    {page:'studio',selector:'#build-lockfile',title:"Source lockfiles · Build source audit",text:"Build source audit reads the current game registry and produces a structured inventory with source/revision information and audit notes. Use the preview to inspect what is pinned and what still relies on mutable references.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#download-lockfile',title:"Source lockfiles · Download JSON",text:"Download JSON saves the generated audit as a file so it can be retained or compared outside Cosmic. Build the audit first; downloading is for review and archiving, not for installing game sources.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#track-lockfile',title:"Source lockfiles · Track snapshot in Cloud",text:"This sends a generated source snapshot to Cosmic Cloud for history/rollback proposal tracking. It requires a signed-in Cosmic Cloud account and server acceptance. Tracking a snapshot does not change the live game registry.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#load-lockfiles',title:"Source lockfiles · Load history",text:"Load history retrieves the snapshots previously saved to the Cloud account, if any. Compare timestamps and revision information to understand how the registry has changed.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#lock-preview',title:"Source lockfiles · Preview and history",text:"The preview shows the current audit result and source information; the list underneath displays loaded history. If no audit or saved history is available yet, build an audit or load the Cloud history first.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#capture',title:"Update 3 of 10 · Capture Studio",text:"Capture Studio records a tab only after you choose a source in the browser's screen-sharing prompt. Recording depends on browser support and user permission. Cosmic doesn't silently start recording, and the indicator shows whether a recording is active.",autoScroll:true},
    {page:'studio',selector:'#start-record',title:"Capture Studio · Start tab recording",text:"Start asks the browser to let you choose the tab or other permitted source to record. Review the browser's sharing picker carefully and choose only the surface you mean to record.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#stop-record',title:"Capture Studio · Stop and save",text:"When recording is active, Stop ends the recording and saves the resulting clip locally. This button is disabled until a recording is running; it does not upload a video to Cosmic Cloud.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#screenshot',title:"Capture Studio · Screenshot help",text:"Screenshot help explains browser/device screenshot options. It is a helper rather than an always-on screen capture; use your browser or operating system's capture permission flow.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#capture-indicator',title:"Capture Studio · Recording indicator",text:"This status shows whether capture is running. Stop recording before leaving the page if you want the clip finalized. Browser permission prompts and indicators are part of the safety boundary.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#submissions',title:"Update 4 of 10 · Suggestions & Submissions",text:"Submission Inbox is where you suggest a game or app for Cosmic. A suggestion includes the type, display name, source URL, and context about why it belongs. Server submissions go to moderation; a URL submission is not automatically executed or published.",autoScroll:true},
    {page:'studio',selector:'#submit-kind',title:"Submissions · Type",text:"Choose Game or App so moderators know which part of Cosmic the suggestion is intended for. Pick the closest category before submitting.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#submit-name',title:"Submissions · Name",text:"Enter the name that players should see in Cosmic. Use a clear name and avoid duplicates or misleading branding.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#submit-url',title:"Submissions · Source URL",text:"Enter the public HTTPS source or playable page URL. Include a source you have permission to share; Cosmic stores a submitted URL and review details, rather than silently importing its code.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#submit-notes',title:"Submissions · Explain the suggestion",text:"Describe why Cosmic should add it, its controls, dependencies, and source ownership/permission. The note helps a moderator understand whether it fits the project and can be reviewed safely.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#save-submission',title:"Submissions · Submit for review",text:"Submit sends the entry to Cosmic Cloud's moderation queue and requires a connected account. The status/queue area tells you if the server accepted it; accepted submissions remain pending until a moderator reviews them.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#save-submission-local',title:"Submissions · Save local draft",text:"Save local draft stores the unsent suggestion in this browser only. It is useful before signing in or while preparing notes; it is not visible to moderators until submitted.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#export-submissions',title:"Submissions · Export drafts",text:"Export drafts downloads the browser-local submission drafts so you can back them up or move them to another device. Exporting doesn't send them to the moderation queue.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#load-submissions',title:"Submissions · Refresh server queue",text:"Refresh server queue requests the current account's submissions from Cosmic Cloud. It requires sign-in and can show pending, approved, or rejected status. It doesn't automatically resubmit a draft.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#reviews',title:"Update 5 of 10 · Game Reports & Reviews",text:"This form accepts player ratings and structured reports about games, including broken-loading or control issues. In-game warning buttons can open this card with the game name filled in. Reports are account-backed and remain pending for moderator review until approved.",autoScroll:true},
    {page:'studio',selector:'#review-game',title:"Reports · Game name",text:"Enter the exact game name shown in Cosmic. When you arrive from an in-game warning icon, this is prefilled for you; check it before sending so the report is attached to the right game.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#review-rating',title:"Reports · Rating",text:"Choose a rating from 1 to 5. Use the rating to describe your experience, not just whether a single launch attempt worked; add details in the review field so moderators can interpret it correctly.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#review-result',title:"Reports · Play result",text:"Select Worked, Partly worked, or Did not work. This structured result helps separate successful gameplay from a partial or broken launch.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#review-text',title:"Reports · What happened",text:"Describe the observed problem or what worked well. Include the steps to reproduce a problem, browser/device details when relevant, and what you expected to happen. Avoid putting personal information in the report.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#save-review',title:"Reports · Submit for moderator review",text:"Submit sends the account-backed report to Cosmic Cloud. It remains pending until a moderator reviews it; submitting does not immediately change the game entry or publish the report.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#save-review-local',title:"Reports · Save local draft",text:"Save local draft keeps an unsent report in this browser. It doesn't notify moderators until you submit it through the account-backed path.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#load-public-reviews',title:"Reports · Load approved reviews",text:"This fetches reviews moderators have approved for display. Pending/private reports aren't meant to appear as public reviews. An empty list can simply mean there are no approved reviews yet.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#export-reviews',title:"Reports · Export reports",text:"Export reports saves the local report drafts/history available to this feature. Treat the file as personal data and store it somewhere private.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#extensions',title:"Update 6 of 10 · Sandboxed Extensions",text:"The Extension SDK can save manifests locally and run an HTTPS entry inside a strict sandbox only after you confirm. Extensions never get direct access to Cosmic's page, local storage, account token, or password; they only receive the capabilities you approve.",autoScroll:true},
    {page:'studio',selector:'#ext-name',title:"Extensions · Name and version",text:"Enter the extension's display name and version. Keep the name recognizable and use a numeric major.minor.patch version so a manifest can identify which release you reviewed.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#ext-url',title:"Extensions · Entry URL",text:"This is the HTML entry that will run inside the sandbox. Catalog publication requires a query-free jsDelivr URL pinned to the exact GitHub commit below; a saved local-only manifest can use another valid HTTPS host. Only run code you trust.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#ext-version',title:"Extensions · Version field",text:"Version distinguishes releases of the same extension. Update it when you change code, and ensure it matches the pinned source revision you intend to review.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#ext-source-repo',title:"Extensions · Public source repository",text:"For the public catalog, enter a public GitHub repository that contains the extension source. Cosmic uses it to verify the exact source commit; private repositories are not scanned through this workflow.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#ext-source-commit',title:"Extensions · Immutable commit SHA",text:"Paste the full 40-character commit SHA, not a branch such as main or latest. Pinning the commit makes the reviewed source revision reproducible. The entry URL must point to that same commit.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#audit-extension-source',title:"Extensions · Scan pinned source",text:"This asks the Worker to verify the GitHub commit and perform a bounded heuristic scan on source files without executing them. The findings can flag dynamic evaluation, cookie access, and suspicious network patterns, but a clean scan is not proof that code is safe.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#ext-perm-profile',title:"Extensions · Profile-read permission",text:"This optional capability returns only a minimal allowlisted profile snapshot cached in the current browser. It does not expose the password or account token, and should remain off unless the extension needs the information.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#ext-perm-navigation',title:"Extensions · User-confirmed navigation",text:"This optional capability lets an extension request an HTTPS link. Cosmic shows the destination and waits for you to approve it; the extension cannot automatically redirect the parent page.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#make-manifest',title:"Extensions · Generate manifest",text:"Generate manifest validates the name, version, HTTPS entry, requested capabilities, and sandbox settings. Review the preview before saving or launching anything.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#save-extension',title:"Extensions · Save locally",text:"Save extension locally stores its manifest metadata in this browser. Saving is not publishing to the community catalog and doesn't launch the extension.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#download-manifest',title:"Extensions · Download manifest",text:"Download manifest exports the validated manifest as JSON, useful for source control or another machine. It does not download or bundle the extension's JavaScript.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#run-extension',title:"Extensions · Run in sandbox",text:"Run asks you to confirm the extension name and origin, then loads the external entry in an iframe with scripts only. Incoming messages are tied to that iframe and a fresh per-load nonce; Stop removes the frame. Third-party scripts can still display deceptive content or make their own network requests, so only run code you trust.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#manifest-preview',title:"Extensions · Manifest preview",text:"The preview shows the exact name, version, entry URL, capabilities, and sandbox settings Cosmic intends to use. If any field is wrong, edit the inputs and generate the manifest again before saving or running.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#load-extension-catalog',title:"Update 7 of 10 · Extension Catalog & Source Scan",text:"The community catalog shows moderator-approved extension metadata, not a guarantee that third-party code is safe. Submission requires a public GitHub repository, immutable commit, and entry URL pinned to that same commit; moderators must acknowledge the exact source and record review notes before approving a listing.",autoScroll:true},
    {page:'studio',selector:'#extension-catalog-search',title:"Extension catalog · Search",text:"Search filters approved catalog entries by name, entry URL, or version. It doesn't run an extension. Use the pinned-source link to inspect the reviewed revision before you decide whether to load its manifest.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#load-extension-catalog',title:"Extension catalog · Refresh listings",text:"Refresh catalog loads approved metadata from Cosmic Cloud. The catalog is allowed to be empty until moderators approve a submission; it doesn't automatically install or execute a listing.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#submit-extension-catalog',title:"Extension catalog · Submit for review",text:"Submit current manifest for review sends the manifest plus pinned repository/commit for server-side verification and static scanning. New entries remain pending; a moderator must manually acknowledge that exact commit before approval.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#extension-catalog-list',title:"Extension catalog · Listing details",text:"Each approved listing shows the entry URL, requested capabilities, source repository/commit, and static-scan findings. A heuristic scan can miss malicious behavior and produce false positives, so the catalog intentionally says the code is not independently audited.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#installed-extensions',title:"Extensions · Saved on this device",text:"This list contains locally saved manifests. Run sandboxed starts a chosen extension only after confirmation; Remove deletes that manifest from this browser. No extension is enabled automatically just because it is saved or catalog-approved.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#permissions',title:"Update 8 of 10 · Per-Game Permissions",text:"The permission editor stores a profile keyed to a game name or ID and applies it at the next eligible game launch. It cannot override the browser's sandbox rules, and changes may not affect an iframe that's already running.",autoScroll:true},
    {page:'studio',selector:'#permission-game',title:"Permissions · Choose the game",text:"Enter the game's name or identifier that the saved profile should apply to. Match the entry you launch so a different game doesn't inherit the wrong settings.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#perm-fullscreen',title:"Permissions · Fullscreen",text:"When enabled, Cosmic may grant the iframe fullscreen capability. The game still has to request fullscreen and the browser may require a user gesture.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#perm-autoplay',title:"Permissions · Autoplay",text:"When enabled, Cosmic includes autoplay capability where the browser supports it. Browsers can still block audio or playback based on their own rules.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#perm-clipboard',title:"Permissions · Clipboard",text:"This checkbox requests clipboard access for the game iframe. Clipboard access remains browser-controlled and may require permission or a user action; enable it only if the game needs it.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#perm-gamepad',title:"Permissions · Gamepad",text:"When enabled, the iframe may receive the browser's gamepad capability. It doesn't create a controller and can't make an incompatible game read controller input.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#save-permissions',title:"Permissions · Save profile",text:"Save profile records the current checkbox choices for the specified game. Those choices apply on a subsequent eligible launch rather than retroactively changing every running game.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#show-permissions',title:"Permissions · Show saved profiles",text:"This lists the permission profiles you've stored. Use it to verify the saved game's identifier and permissions before changing them.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#controller',title:"Update 9 of 10 · Controller & Touch Hub",text:"This card inspects gamepads using the browser Gamepad API. The separate on-screen D-pad is available in the game shell, but synthetic keyboard injection is restricted to same-origin game frames and some games may ignore it. This hub doesn't bypass those browser restrictions.",autoScroll:true},
    {page:'studio',selector:'#scan-gamepad',title:"Controller Hub · Scan controllers",text:"Scan asks the browser for connected controllers and displays detected devices, buttons, and axes. Some browsers expose a controller only after you press a physical button or grant focus/permission.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#calibrate-gamepad',title:"Controller Hub · Calibrate neutral",text:"Calibrate neutral records the controller's resting axis position so tiny drift is easier to distinguish from intentional input. Keep sticks centered while calibrating.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#gamepad-list',title:"Controller Hub · Buttons and axes",text:"The list shows the devices and readings found by the latest scan. Press buttons or move a stick to see whether the browser reports the expected input.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#gamepad-meter',title:"Controller Hub · Activity meter",text:"The meter summarizes observed controller activity. If the device isn't listed, reconnect it and run Scan controllers again; a browser or device limitation can also prevent detection.",highlight:false,autoScroll:true},

    {page:'studio',selector:'#account',title:"Update 10 of 10 · Account Security & Data",text:"Account Center separates the browser's local data from cloud records. Inspect and export before making changes. Session revocation rotates the Cloud account token, while account deletion permanently removes server-side records and cannot be undone.",autoScroll:true},
    {page:'studio',selector:'#refresh-account',title:"Account Center · Inspect account",text:"Inspect account fetches cloud data when an authenticated account is available, then combines it with browser-local data for review. If the server request fails, Cosmic reports that and falls back to local-only data.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#export-account',title:"Account Center · Export cloud + local data",text:"Export downloads the available cloud and local data for backup or migration. Account tokens and password material are intentionally omitted; if the cloud export fails, the status explains that only local data was exported.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#revoke-sessions',title:"Account Center · Revoke other sessions",text:"This rotates the account token so other devices using the previous token must sign in again. Read the confirmation carefully: it affects the other sessions and is not the same as deleting your account.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#delete-account',title:"Account Center · Delete account data",text:"This is destructive: it asks for the exact username and further confirmation, then requests permanent Cloud account deletion. Do not press it during the tour unless you intentionally want the account and its server-side records removed.",highlight:false,autoScroll:true},
    {page:'studio',selector:'#account-preview',title:"Account Center · Review results",text:"The preview displays the data returned by Inspect account or Export. Check the status text to tell whether the view includes cloud data or only local data; secrets are deliberately omitted.",highlight:false,autoScroll:true}
  ];
  const steps=[
    {page:'command',selector:'.cc-news',title:'Updates are now here',text:'All the new Cosmic update messages live in this Updates panel on the Command Center. Check here to see what changed without waiting for a separate popup.'},
    {page:'command',selector:'.cc-actions [data-action="warp"]',title:'Warp Me Somewhere',text:'Warp picks a game for you and launches it quickly. It is a fast way to discover something without searching the whole library.'},
    {page:'command',selector:'.cc-actions [data-action="quick"]',title:'Quick Actions',text:'Quick Actions puts common Cosmic tools in one place, including Games, Apps, Warp, Missions, your local profile, Performance, and Settings.'},
    {page:'command',selector:'.cc-actions [data-action="settings"]',title:'Settings',text:'Cosmic now has a full Settings area. You can customize Auto Cloak, Tab Cloak, crosshairs, backgrounds, music, panic shortcuts, and other local preferences.'},
    {page:'settings',selector:'#cloakGrid',title:'Tab Cloak',text:'Tab Cloak lets you choose a Cosmic-made tab title/icon preset. Auto Cloak is also available above it when you want Cosmic to automatically use a cloak on future visits.'},
    {page:'settings',selector:'#crosshair-style-select',title:'Custom Crosshair',text:'Pick a different crosshair style for Cosmic pages and games. This setting is saved locally.'},
    {page:'settings',selector:'#panicKeyInput',title:'Panic Shortcut',text:'Set a keyboard key and destination for a quick navigation shortcut. Make sure you can remember the key and destination you choose.'},
    {page:'settings',selector:'#backButton',title:'Back to the rest of the tour',text:'Use Cosmic’s real Back button to return to the previous page. The tour will remember where you were and continue with the other new features.'},
    {page:'command',selector:'#cc-blank',title:'Open the Cosmic Cloak',text:'Click About:Blank Cloak to continue the tour in a cloaked Command Center. When the cloaked tab opens, the next tour step will point to the big Cosmic Dashboard button.'},
    {page:'cloak',selector:'#cc-dashboard',title:'Cosmic Dashboard',text:'Click Cosmic Dashboard. This takes you to the Cosmic entry screen in the same cloaked tab. The tour will reappear there and explain the password.'},
        {page:'games',selector:'#pass-field',title:'Cosmic Entry',text:'This is the Cosmic entry password. Make sure you can remember your password so you can get back into the games area when you need it.'},
    {page:'games',selector:'#cosmic-account',title:'Cosmic Accounts',text:'After entering Cosmic, this account button opens your local profile tools. You can create or log in to an account here. Make sure you can remember your account password.'},
    {page:'games',selector:'#cosmic-daily-quest',title:'Cosmic Daily Quest',text:'Daily Quest gives you a rotating reason to come back, such as trying a game you have not opened or improving a previous run.'},
    {page:'games',selector:'#cosmic-smart-pick',title:'Pick for Me',text:'Pick for Me uses local history, favorites, and your recent activity to recommend something to play so the library feels easier to explore.'},
    {page:'games',selector:'.play-btn',title:'Play a game',text:'Click Play on a game to launch it. Blank opens the game directly in a new tab, while Play uses Cosmic’s game shell with the extra in-game controls.'},
    {page:'game',selector:'#home',title:'Home button',text:'This Home button takes you back to the Cosmic Games page after a game session.'},
    {page:'game',selector:'#cosmic-wrapper-controls',title:'In-game controls',text:'The top-right control bar gives you Fullscreen, Reload, Pop out, and Report. The whole bar can be dragged so it stays out of your way.'},
    {page:'game',selector:'#cosmic-wrapper-controls button:last-child',title:'Report a game',text:'Use the warning button to report a broken or problematic game. Cosmic fills the report with the current game name when it can.'},
    {page:'games',selector:'.cosmic-preview-drawer,#cosmic-preview-drawer',title:'Game previews and favorites',text:'Game cards can expose more information before launch, and Cosmic can remember favorites and recent launches locally so you can pick up where you left off.'},
  ];

  // New users always learn the latest feature set first; returning users use the separate weekly tour.
  const onboardingSteps=[...weeklySteps,...steps];
  const findStepForPage=step=>{
    if(step.page==='command' && isCommandCenter && !isCloakShell)return true;
    if(step.page==='cloak' && isCloakShell)return true;
    if(step.page==='settings' && isSettings)return true;
    if(step.page==='games' && isGames)return true;
    if(step.page==='game' && isGameShell)return true;
    if(step.page==='studio' && isStudio)return true;
    return false;
  };

  function stepIndex(title){return steps.findIndex(s=>s.title===title);}
  function getCurrentStep(){
    const tourSteps=state.mode==='weekly'?weeklySteps:onboardingSteps;
    let i=Math.max(0,Math.min(tourSteps.length-1,Number(state.step)||0));
    if(state.mode==='weekly'){
      // Weekly tour steps are page-specific. Hide the parent tour while the Studio
      // page is active inside Cosmic Spaces; the matching Studio frame resumes it
      // from the same shared localStorage step. Hidden developer-only stops are skipped.
      while(i<tourSteps.length&&tourSteps[i].optional&&findStepForPage(tourSteps[i])&&!resolveTarget(tourSteps[i]))i++;
      return findStepForPage(tourSteps[i])?i:-1;
    }
    for(let n=0;n<tourSteps.length;n++){
      if(findStepForPage(tourSteps[i]))return i;
      i=(i+1)%tourSteps.length;
    }
    return -1;
  }

  function resolveTarget(step){
    const selectors=String(step.selector||'').split(',');
    for(const selector of selectors){
      try{
        const el=document.querySelector(selector.trim());
        if(!el)continue;
        // offsetParent is legitimately null for position:fixed controls (including
        // the Cosmic Platform launcher), so determine visibility from computed style
        // and the real rendered rectangle instead.
        const css=getComputedStyle(el),rect=el.getBoundingClientRect();
        if(css.display!=='none'&&css.visibility!=='hidden'&&Number(css.opacity)!==0&&rect.width>0&&rect.height>0){
          return el;
        }
      }catch(_){}
    }
    return null;
  }

  let overlay=null,box=null,arrow=null,resizeTimer=null,lastScrollTarget=null,highlightedTarget=null;
  function clearHighlight(){
    if(highlightedTarget)highlightedTarget.classList.remove('cst-tour-target');
    highlightedTarget=null;
  }

  function removeTour(){
    clearHighlight();lastScrollTarget=null;
    overlay?.remove();overlay=null;box=null;arrow=null;
  }

  function build(){
    if(overlay)return;
    let highlightStyle=document.getElementById('cst-tour-highlight-style');
    if(!highlightStyle){highlightStyle=document.createElement('style');highlightStyle.id='cst-tour-highlight-style';highlightStyle.textContent='.cst-tour-target{outline:3px solid #2dccff!important;outline-offset:5px!important;box-shadow:0 0 0 7px rgba(45,204,255,.24),0 0 26px rgba(45,204,255,.3)!important;scroll-margin-block:120px!important;position:relative;z-index:35}';document.head.appendChild(highlightStyle);}
    overlay=document.createElement('div');
    overlay.id='cosmic-site-tour-overlay';
    overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    box=document.createElement('div');
    box.id='cosmic-site-tour-box';
    box.style.cssText='position:fixed;width:min(360px,calc(100vw - 28px));padding:16px;border:1px solid #2dccff;border-radius:15px;background:rgba(5,12,18,.98);color:#f2f7fa;box-shadow:0 22px 70px rgba(0,0,0,.65);pointer-events:auto;font:14px system-ui,sans-serif;';
    box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:10px;font-weight:900;letter-spacing:.12em;color:#2dccff;text-transform:uppercase"><span>COSMIC TOUR</span><span id="cst-counter" style="color:#9fb8c5;letter-spacing:0"></span></div><h2 id="cst-title" style="margin:6px 0 8px;font-size:18px;color:#f5fcff"></h2><p id="cst-text" style="margin:0;color:#b9cbd5;font-size:13px;line-height:1.5"></p><div id="cst-actions" style="display:flex;justify-content:space-between;gap:8px;margin-top:14px"><button id="cst-back" type="button" style="border:1px solid rgba(45,204,255,.35);border-radius:9px;padding:8px 10px;background:transparent;color:#9feaff;cursor:pointer">Back</button><button id="cst-exit" type="button" style="border:1px solid #49616d;border-radius:9px;padding:8px 10px;background:#142630;color:#d9e5eb;cursor:pointer">Exit tour</button><button id="cst-next" type="button" style="border:1px solid #2dccff;border-radius:9px;padding:8px 12px;background:#2dccff;color:#031721;font-weight:800;cursor:pointer">Next</button></div>';
    arrow=document.createElement('div');
    arrow.id='cst-arrow';
    arrow.style.cssText='position:fixed;width:15px;height:15px;background:#07131a;border-left:1px solid #2dccff;border-top:1px solid #2dccff;transform:rotate(45deg);pointer-events:none;';
    overlay.append(box,arrow);
    document.body.appendChild(overlay);

    box.querySelector('#cst-back').onclick=()=>move(-1);
    box.querySelector('#cst-next').onclick=()=>move(1);
    box.querySelector('#cst-exit').onclick=()=>{
      const wasWeekly=state.mode==='weekly';
      state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);removeTour();
      if(wasWeekly){
        try{const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'{}');stored.active=false;stored.exitedAt=Date.now();stored.version=WEEKLY_VERSION;stored.week=weekKey;stored.history=weeklyHistory();localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));}catch(_){}
      }
    };
  }

  function position(){
    if(state.mode==='weekly'&&state.awaitingEntry){
      let unlocked=false;try{unlocked=sessionStorage.getItem('cosmicGamesUnlocked')==='1'}catch(_){}
      if(!unlocked){removeTour();return;}
    }
    const i=getCurrentStep();
    if(i<0){removeTour();return;}
    const tourSteps=state.mode==='weekly'?weeklySteps:onboardingSteps;
    const step=tourSteps[i];
    const target=resolveTarget(step);
    if(!target){
      setTimeout(position,350);
      return;
    }
    build();
    if(target!==highlightedTarget){clearHighlight();highlightedTarget=target;target.classList.add('cst-tour-target');}
    if(step.autoScroll&&lastScrollTarget!==target){
      lastScrollTarget=target;
      try{target.scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center',inline:'nearest'});}catch(_){target.scrollIntoView?.();}
      setTimeout(position,420);
      return;
    }
    box.querySelector('#cst-title').textContent=step.title;
    box.querySelector('#cst-text').textContent=step.text;
    box.querySelector('#cst-counter').textContent='Step '+(i+1)+' of '+tourSteps.length;
    const backButton=box.querySelector('#cst-back'),priorStep=tourSteps[i-1];
    const previousStepIsInPlatform=state.mode==='weekly'&&isStudio&&step.page==='studio'&&priorStep?.page==='command';
    backButton.disabled=!!previousStepIsInPlatform;
    backButton.title=previousStepIsInPlatform?'The Platform steps are in the parent window. Exit and restart the tour to revisit them.':'Go to the previous tour step.';
    backButton.style.opacity=previousStepIsInPlatform?'.45':'1';
    const rect=target.getBoundingClientRect();
    const bw=box.offsetWidth,bh=box.offsetHeight;
    const margin=14;
    let left=rect.right+margin,top=rect.top;
    let side='right';
    if(left+bw>innerWidth-10){left=rect.left-bw-margin;side='left';}
    if(left<10){left=Math.max(10,(innerWidth-bw)/2);top=rect.bottom+margin;side='bottom';}
    if(top+bh>innerHeight-10)top=Math.max(10,rect.top-bh-margin);
    box.style.left=Math.max(10,Math.min(innerWidth-bw-10,left))+'px';
    box.style.top=Math.max(10,Math.min(innerHeight-bh-10,top))+'px';

    let ax=rect.left+rect.width/2-7.5,ay=rect.top+rect.height/2-7.5;
    if(side==='right'){ax=left-7.5;ay=Math.max(16,Math.min(innerHeight-30,rect.top+rect.height/2-7.5));arrow.style.transform='rotate(45deg)';}
    else if(side==='left'){ax=left+bw-7.5;ay=Math.max(16,Math.min(innerHeight-30,rect.top+rect.height/2-7.5));arrow.style.transform='rotate(225deg)';}
    else {ax=Math.max(16,Math.min(innerWidth-30,rect.left+rect.width/2-7.5));ay=top-7.5;arrow.style.transform='rotate(45deg)';}
    arrow.style.left=ax+'px';arrow.style.top=ay+'px';
  }

  function setStep(next){
    const tourSteps=state.mode==='weekly'?weeklySteps:onboardingSteps;
    state.step=Math.max(0,Math.min(tourSteps.length-1,next));
    state.active=true;
    state.awaitingEntry=false;
    lastScrollTarget=null;
    saveState(state);
    removeTour();
    setTimeout(position,80);
  }

  function move(delta){
    const current=getCurrentStep();
    const tourSteps=state.mode==='weekly'?weeklySteps:onboardingSteps;
    if(current<0)return;
    let next=current+delta;
    if(next<0){next=0;}
    if(next>=tourSteps.length){
      state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);removeTour();
      if(tourSteps===weeklySteps){
        try{const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'{}');stored.active=false;stored.completedAt=Date.now();stored.version=WEEKLY_VERSION;stored.week=weekKey;stored.history=weeklyHistory();localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));}catch(_){}
      }
      return;
    }
    if(delta>0){
      while(next<tourSteps.length&&tourSteps[next].optional&&findStepForPage(tourSteps[next])&&!resolveTarget(tourSteps[next]))next++;
    }
    if(next>=tourSteps.length){
      state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);removeTour();
      if(tourSteps===weeklySteps){try{const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'{}');stored.active=false;stored.completedAt=Date.now();stored.version=WEEKLY_VERSION;stored.week=weekKey;stored.history=weeklyHistory();localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));}catch(_){}}
      return;
    }
    const nextStep=tourSteps[next];
    const targetPage=nextStep.page;
    if(state.mode==='weekly'&&targetPage==='games'&&nextStep.title==='Cosmic Platform · Find the launcher'){
      let unlocked=false;try{unlocked=sessionStorage.getItem('cosmicGamesUnlocked')==='1'}catch(_){}
      if(!unlocked){
        state.step=next;state.active=false;state.awaitingEntry=true;saveState(state);removeTour();return;
      }
    }
    if(state.mode==='weekly'&&['command','games'].includes(targetPage)&&String(nextStep.selector||'').includes('#cosmic-platform-panel')&&!document.getElementById('cosmic-platform-panel')){
      // Open the real floating panel before trying to highlight any of its controls.
      const launcher=document.getElementById('cosmic-platform-launch');
      if(launcher){launcher.click();setStep(next);return;}
    }
    if(state.mode==='weekly'&&targetPage==='studio'&&isCommandCenter){
      // Cosmic Spaces opens Studio in a same-origin iframe. If a user closed the
      // panel mid-tour, reopen it; then invoke the actual Studio button and let the
      // Studio copy of the tour resume from the shared stored step.
      if(!document.getElementById('cosmic-platform-panel'))document.getElementById('cosmic-platform-launch')?.click();
      state.step=next;state.active=true;lastScrollTarget=null;saveState(state);removeTour();
      const studioButton=document.querySelector('#cosmic-platform-panel [data-space="studio"]');
      if(studioButton){studioButton.click();return;}
      // Keep a usable fallback if the platform menu couldn't render for some reason.
      location.href=base+'cosmic-studio.html';
      return;
    }
    if((targetPage==='command'&&(!isCommandCenter||isCloakShell))||(targetPage==='cloak'&&!isCloakShell)||(targetPage==='settings'&&!isSettings)||(targetPage==='games'&&!isGames)||(targetPage==='game'&&!isGameShell)||(targetPage==='studio'&&!isStudio)){
      state.step=next;state.active=true;saveState(state);
      if(targetPage==='cloak'){
        // Do not navigate directly into a cloak URL from the tour. The highlighted
        // About:Blank button is responsible for creating the real cloaked tab.
        return setTimeout(position,80);
      }
      const target=targetPage==='command'?base:targetPage==='settings'?base+'settings/settings.html':targetPage==='games'?base+'pages/lessons/lessons.html':targetPage==='studio'?base+'cosmic-studio.html':base+'pages/lessons/game-shell.html';
      location.href=target;
      return;
    }
    setStep(next);
  }

  function bindSpecialClicks(){
    document.addEventListener('click',event=>{
      if(!state.active)return;
      const target=event.target.closest?.('#cc-dashboard,#cc-blank,[data-action="settings"],#backButton,.play-btn');
      if(!target)return;

      if(target.id==='cc-dashboard'){
        state.awaitingEntry=true;
        state.step=stepIndex('Cosmic Entry');
        state.active=true;
        saveState(state);
        removeTour();
        return;
      }

      if(target.id==='cc-blank'){
        state.step=stepIndex('Cosmic Dashboard');
        state.active=true;
        state.awaitingEntry=false;
        saveState(state);
        removeTour();
        return;
      }

      if(target.matches('[data-action="settings"]')){
        const settingsIndex=stepIndex('Tab Cloak');
        if(settingsIndex>=0){state.step=settingsIndex;state.active=true;saveState(state);}
        return;
      }

      if(target.id==='backButton' && isSettings){
        // Let Settings' own Back handler restore the exact page the user came from.
        // The tour state is set to the cloaked Dashboard step before navigation.
        state.step=stepIndex('Cosmic Dashboard');
        state.active=true;
        state.awaitingEntry=false;
        saveState(state);
        return;
      }

      if(target.classList.contains('play-btn') && isGames){
        const gameIndex=stepIndex('Home button');
        if(gameIndex>=0){state.step=gameIndex;state.active=true;saveState(state);}
      }
    },true);

    window.addEventListener('cosmic-entry-ready',()=>{
      if(state.awaitingEntry){
        state.awaitingEntry=false;
        if(state.mode==='weekly'){
          state.active=true;
          saveState(state);
          setTimeout(position,220);
          return;
        }
        state.step=stepIndex('Cosmic Accounts');
        state.active=true;
        saveState(state);
        setTimeout(position,200);
      }
    });
  }

  const weeklyHighlights=weeklySteps.filter(step=>step.update!==false&&step.highlight!==false).map(step=>({title:step.title,text:step.text}));
  const previousCurrentWeeklyHighlights=[
    {title:'Cosmic Spaces',text:'The Command Center connects Cosmic Games, Apps, YouTube, Settings, and the other platform surfaces.'},
    {title:'Cosmic Cloud Profiles',text:'Supported profile data can include favorites, recent games, missions, playlists, statistics, settings, and dashboards.'},
    {title:'Cosmic Foundry',text:'Inspect, normalize, wrap, validate, and preview game sources before importing them.'},
    {title:'Compatibility Engine',text:'Runtime adapters help legacy games handle paths, scripts, resize, focus, and launch differences.'},
    {title:'Deployment Shield',text:'Pre-publish checks inspect core files, registries, mirrors, shell behavior, and representative launches.'},
    {title:'Cosmic Arcade Network',text:'Scheduled events, progress, leaderboards, featured games, announcements, and badges.'},
    {title:'Cosmic Game Rooms',text:'Rooms support join codes, shared queues, room status, announcements, and host controls.'},
    {title:'Cosmic Universal Runtime',text:'A shared launch model for controls, permissions, fullscreen, recovery, and activity tracking.'}
  ];
  const previousExpandedWeeklyHighlights=[
    {title:'Offline Game Packs',text:'Cache a supported game entry file locally; games that need remote assets or services may still not work offline.'},
    {title:'Game Source Lockfiles',text:'Create and download source audits and track pinned source snapshots in Cosmic Cloud for review.'},
    {title:'Capture Studio',text:'Record a browser-approved tab after selecting a source; stop recording to save the clip locally.'},
    {title:'Submission Inbox',text:'Send game or app suggestions to the server-backed moderation queue or save a local draft.'},
    {title:'Reviews & Play Reports',text:'Submit account-backed ratings and structured problem reports for moderator review.'},
    {title:'Sandboxed Extensions',text:'Create local extension manifests and run an extension only after explicit confirmation in a strict sandbox.'},
    {title:'Extension Catalog & Source Scan',text:'Browse approved metadata and submit pinned GitHub source revisions for heuristic static scanning and manual review.'},
    {title:'Per-Game Permissions',text:'Save fullscreen, autoplay, clipboard, and gamepad settings for a specific game.'},
    {title:'Controller & Touch Hub',text:'Inspect browser gamepad readings and learn the limitations of the same-origin touch overlay.'},
    {title:'Account Security & Data',text:'Inspect/export local and cloud data, revoke other sessions, or permanently delete cloud account data.'}
  ];
  const previousWeeklyHighlights=[
    {title:'Cosmic Spaces',text:'The Command Center connects Cosmic Games, Apps, YouTube, Settings, and the other platform surfaces.'},
    {title:'Cosmic Cloud Profiles',text:'Supported profile data can include favorites, recent games, missions, playlists, statistics, settings, and dashboards.'},
    {title:'Cosmic Foundry',text:'Inspect, normalize, wrap, validate, and preview game sources before importing them.'},
    {title:'Compatibility Engine',text:'Runtime adapters help legacy games handle paths, scripts, resize, focus, and launch differences.'},
    {title:'Deployment Shield',text:'Pre-publish checks inspect core files, registries, mirrors, shell behavior, and representative launches.'},
    {title:'Cosmic Arcade Network',text:'Scheduled events, progress, leaderboards, featured games, announcements, and badges.'},
    {title:'Cosmic Game Rooms',text:'Rooms support join codes, shared queues, room status, announcements, and host controls.'},
    {title:'Cosmic Universal Runtime',text:'A shared launch model for controls, permissions, fullscreen, recovery, and activity tracking.'}
  ];

  if(platformTourIntentRequested){state.active=false;state.awaitingEntry=false;state.mode='platform-intent';state.step=0;saveState(state)}

  function weeklyHistory(){
    try{
      const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'null')||{};
      let history=Array.isArray(stored.history)?stored.history:[];
      if(!history.some(entry=>entry.version==='2026-10-06-8-features')){
        history.unshift({version:'2026-10-06-8-features',week:'2026-10-06',title:'Previous weekly feature tour',highlights:previousWeeklyHighlights});
      }
      if(!history.some(entry=>entry.version==='2026-10-09-cosmic-platform-tour-v1')){
        history.unshift({version:'2026-10-09-cosmic-platform-tour-v1',week:'2026-10-09',title:'Previous Cosmic Platform weekly tour',highlights:previousCurrentWeeklyHighlights});
      }
      if(!history.some(entry=>entry.version==='2026-10-11-cosmic-platform-tour-v2')){
        history.unshift({version:'2026-10-11-cosmic-platform-tour-v2',week:'2026-10-11',title:'Previous Cosmic Platform + 10 New Updates tour',highlights:previousExpandedWeeklyHighlights});
      }
      if(!history.some(entry=>entry.version===WEEKLY_VERSION)){
        history.unshift({version:WEEKLY_VERSION,week:weekKey,title:'Cosmic Platform & Studio Deep Dive',highlights:weeklyHighlights});
      }
      history=history.slice(0,12);
      const updated={...stored,version:stored.version||WEEKLY_VERSION,week:stored.week||weekKey,history};
      localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(updated));
      return history;
    }catch(_){return [{version:WEEKLY_VERSION,week:weekKey,title:'Cosmic Platform Tour',highlights:weeklyHighlights}]}
  }

  function beginPlatformTourJourney(){
    if(!isCommandCenter||isCloakShell){startWeeklyTour(true);return}
    try{sessionStorage.setItem('cosmicPlatformTourIntentV1','1')}catch(_){}
    removeTour();
    state.active=false;state.awaitingEntry=false;state.mode='platform-intent';saveState(state);
    const target=new URL(base+'pages/lessons/lessons.html',location.origin);
    target.searchParams.set('cosmicPlatformTour','1');
    location.href=target.href;
  }

  function mountWeeklyPanel(){
    if(!isCommandCenter||isCloakShell)return;
    const shell=document.querySelector('#cc-root .cc-shell');
    const main=shell?.querySelector('main.cc-layout');
    if(!shell||!main||document.getElementById('cosmic-weekly-highlights'))return false;
    weeklyHistory();
    const panel=document.createElement('section');
    panel.id='cosmic-weekly-highlights';
    panel.setAttribute('aria-labelledby','cosmic-weekly-title');
    panel.style.cssText='display:flex;flex-direction:column;gap:12px;margin:0 auto 14px;width:min(1400px,calc(100% - 24px));padding:clamp(16px,2.3vw,24px);border:2px solid rgba(45,204,255,.8);border-radius:18px;background:radial-gradient(ellipse at 0 0,rgba(45,204,255,.2),transparent 58%),linear-gradient(135deg,rgba(7,25,37,.99),rgba(9,18,33,.99));box-shadow:0 0 0 4px rgba(45,204,255,.12),0 18px 46px rgba(0,0,0,.32);position:relative;z-index:30;';
    panel.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div style="min-width:220px;flex:1"><span style="font-size:11px;letter-spacing:.16em;font-weight:900;color:#2dccff">COSMIC PLATFORM · FEATURE GUIDE</span><h2 id="cosmic-weekly-title" style="margin:6px 0;font-size:clamp(20px,3vw,28px);color:#f3fcff">What’s new in Cosmic</h2><p style="margin:0;color:#b8d0db;line-height:1.5">Explore platform features with a guided tour. This panel stays here, and previous weekly highlights remain available below.</p></div><button id="cosmic-weekly-tour-open" type="button" style="border:0;border-radius:12px;padding:13px 18px;background:#2dccff;color:#031721;font-size:14px;font-weight:900;cursor:pointer;box-shadow:0 0 24px rgba(45,204,255,.22)">✦ Start platform tour</button></div><details id="cosmic-weekly-history" style="border-top:1px solid rgba(45,204,255,.25);padding-top:10px"><summary style="cursor:pointer;color:#8fe8ff;font-weight:800">Previous highlights · kept for later</summary><div id="cosmic-weekly-history-list" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px;margin-top:12px"></div></details>';
    const history=weeklyHistory();
    const list=panel.querySelector('#cosmic-weekly-history-list');
    list.innerHTML=history.map(entry=>'<article style="padding:12px;border:1px solid rgba(45,204,255,.25);border-radius:12px;background:rgba(1,10,17,.45)"><b style="display:block;color:#eafaff;margin-bottom:8px">'+escapeHtml(entry.title||entry.version)+'</b><span style="display:block;color:#7196a7;font-size:11px;margin-bottom:8px">'+escapeHtml(entry.week||'Previous release')+'</span><ul style="margin:0;padding-left:18px;color:#bfd3dc;font-size:12px;line-height:1.55">'+(entry.highlights||[]).map(h=>'<li><b>'+escapeHtml(h.title)+'</b> — '+escapeHtml(h.text)+'</li>').join('')+'</ul></article>').join('');
    main.parentNode.insertBefore(panel,main);
    panel.querySelector('#cosmic-weekly-tour-open').addEventListener('click',beginPlatformTourJourney);
    return true;
  }

  function escapeHtml(value){
    return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }

  function addWeeklyLauncher(){
    if(!isCommandCenter||isCloakShell)return;
    if(mountWeeklyPanel())return;
    if(!window.__COSMIC_WEEKLY_PANEL_OBSERVER__){
      window.__COSMIC_WEEKLY_PANEL_OBSERVER__=true;
      const observer=new MutationObserver(()=>{
        if(mountWeeklyPanel())observer.disconnect();
      });
      observer.observe(document.getElementById('cc-root')||document.body,{childList:true,subtree:true});
    }
  }

  function startWeeklyTour(manual=false,startAt=0){
    if(weeklyAlreadyShown&&!manual)return;
    // Dismiss any stale onboarding tooltip so the weekly tour always gets a clean
    // overlay. The Start button remains usable even after a previous completed tour.
    removeTour();
    const history=weeklyHistory();
    const stored=(()=>{try{return JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'null')||{}}catch(_){return {}}})();
    const firstStep=Math.max(0,Math.min(weeklySteps.length-1,Number(startAt)||0));
    stored.active=true;stored.step=firstStep;stored.version=WEEKLY_VERSION;stored.currentVersion=WEEKLY_VERSION;stored.week=weekKey;stored.startedAt=Date.now();stored.history=history;
    try{localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored))}catch(_){}
    state.active=true;state.mode='weekly';state.step=firstStep;state.awaitingEntry=false;state.opens=Math.max(state.opens,MAX_OPENS);
    saveState(state);
    setTimeout(position,250);
    if(!window.__COSMIC_WEEKLY_TOUR_RESIZE_BOUND__){
      window.__COSMIC_WEEKLY_TOUR_RESIZE_BOUND__=true;
      window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(position,80)});
      window.addEventListener('scroll',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(position,80)},{passive:true});
    }
  }



  function start(){
    if(state.mode==='weekly'){
      if(!window.__COSMIC_WEEKLY_TOUR_RESIZE_BOUND__){
        window.__COSMIC_WEEKLY_TOUR_RESIZE_BOUND__=true;
        window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(position,80)});
        window.addEventListener('scroll',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(position,80)},{passive:true});
      }
      setTimeout(position,250);
      return;
    }
    if(state.opens>=MAX_OPENS && !state.active)return;
    if(!state.active && !state.awaitingEntry)return;
    bindSpecialClicks();

    if(isGames && state.active && state.step===9 && document.body.dataset.cosmicTourBound!=='1'){
      document.body.dataset.cosmicTourBound='1';
    }

    setTimeout(position,250);
    window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(position,80)});
    window.addEventListener('scroll',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(position,80)},{passive:true});
  }

  // If the user has not yet entered Cosmic, show the password step while the gate is visible.
  if(isGames && state.awaitingEntry){
    if(state.mode==='weekly'){
      let unlocked=false;try{unlocked=sessionStorage.getItem('cosmicGamesUnlocked')==='1'}catch(_){}
      state.active=unlocked;
      if(unlocked)state.awaitingEntry=false;
    }else{
      state.step=stepIndex('Cosmic Entry');
      state.active=true;
    }
    saveState(state);
  }

  window.addEventListener('cosmic-entry-ready',()=>{if(state.mode==='weekly'&&state.awaitingEntry){state.awaitingEntry=false;state.active=true;saveState(state);}setTimeout(position,220)});
  window.addEventListener('cosmic-account-authenticated',()=>setTimeout(position,140));
  window.addEventListener('cosmic-platform-tour-request',event=>{
    const title=String(event.detail?.stepTitle||'');
    const index=weeklySteps.findIndex(step=>step.title===title);
    startWeeklyTour(true,index>=0?index:0);
  });
  addWeeklyLauncher();
  if(isCommandCenter && !isCloakShell && !isGameReportEntry && !weeklyAlreadyShown && !state.active && state.opens>=MAX_OPENS){
    startWeeklyTour();
  }else{
    start();
  }
})();