(() => {
  'use strict';
  const VERSION='cosmicSiteTourV6';
  const STATE_KEY=VERSION+'State';
  const SESSION_KEY=VERSION+'Session';
  const MAX_OPENS=2;
  const WEEKLY_VERSION='2026-11-15-cosmic-safe-upgrades-tour-v1';
  const WEEKLY_STATE_KEY='cosmicWeeklyTourState';
  const base=location.hostname.endsWith('.github.io')?'/cosmic/':'/';

  const loadState=()=>{try{return JSON.parse(localStorage.getItem(STATE_KEY)||'null')}catch(_){return null}};
  const saveState=s=>{
    try{localStorage.setItem(STATE_KEY,JSON.stringify(s))}catch(_){}
    if(s?.mode==='weekly'){
      try{
        const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'{}');
        stored.active=!!s.active;
        stored.awaitingEntry=!!s.awaitingEntry;
        stored.step=Math.max(0,Number(s.step)||0);
        stored.version=WEEKLY_VERSION;
        stored.currentVersion=WEEKLY_VERSION;
        stored.week=stored.week||weekKey;
        stored.progressUpdatedAt=Date.now();
        localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));
      }catch(_){}
    }
  };
  const isNewSession=()=>{try{return !sessionStorage.getItem(SESSION_KEY)}catch(_){return true}};
  const markSession=()=>{try{sessionStorage.setItem(SESSION_KEY,'1')}catch(_){}};
  const path=location.pathname||'';
  const isCommandCenter=/\/(?:cosmic\/)?$/.test(path)||path.endsWith('/index.html');
  const isGames=/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(path);
  const tourParams=new URLSearchParams(location.search);
  const platformTourResumeRequested=isGames&&tourParams.get('cosmicResumePlatformTour')==='1';
  const platformTourIntentRequested=isGames&&(tourParams.get('cosmicPlatformTour')==='1'||(()=>{try{return sessionStorage.getItem('cosmicPlatformTourIntentV1')==='1'}catch(_){return false}})());
  const isSettings=/\/settings\/settings\.html$/i.test(path);
  const isGameShell=/\/pages\/lessons\/game-shell\.html$/i.test(path);
  const isStudio=/\/cosmic-studio\.html$/i.test(path);
  const isEmbeddedStudio=isStudio&&window.self!==window.top;
  const isFeatures=/\/cosmic-features\.html$/i.test(path);
  const isGameReportEntry=isStudio&&new URLSearchParams(location.search).get('source')==='game-report';
  // The tour needs to distinguish the normal Command Center from the cloaked shell.
  // Game pages are never treated as cloaked tour pages.
  const isCloakShell=isCommandCenter && document.documentElement?.dataset?.cosmicCloakShell === '1';

  const weeklyState=(()=>{try{return JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'null')}catch(_){return null}})();
  const weekKey=(()=>{const d=new Date();const day=d.getDay();const diff=(day+6)%7;d.setDate(d.getDate()-diff);return d.toISOString().slice(0,10)})();
  const weeklyAlreadyShown=weeklyState?.version===WEEKLY_VERSION&&weeklyState?.week===weekKey;
  const state=loadState()||{version:2,opens:0,active:false,step:0,awaitingEntry:false};
  if(isGameReportEntry){state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);}
  // General Platform tour is opt-in; Feature Center has its own onboarding guide.

  if(platformTourIntentRequested||platformTourResumeRequested)markSession();

  const weeklySteps=[
    {page:'command',selector:'.cc-actions [data-action="games"]',title:"Cosmic Platform · Find it after Cosmic Entry",text:"The Cosmic Platform launcher deliberately lives on the Games page, not the Command Center. Open Games, complete Cosmic Entry, and the floating ☄ Cosmic Platform button appears at the lower-right. The tour continues there after Entry.",update:false,highlight:false,autoScroll:false},
    {page:'games',selector:'#password-gate .password-card, #admin-password-gate .password-card, #cosmic-platform-launch',title:"Cosmic Entry · Unlock the platform tools",text:"Entry is the first gate. The Platform launcher stays hidden until the Games page accepts the Entry password. After Entry, choose an account or continue as a guest to browse; cloud profile sync, chat, and other account-backed actions still require a verified account.",update:false,highlight:false,autoScroll:false},
    {page:'games',selector:'#cosmic-platform-launch',title:"Cosmic Platform · Find the launcher",text:"Look for the floating ☄ Cosmic Platform button in the lower-right of the Games page. It is available only after Entry and does not appear on the Command Center. Click it to open or close the utility panel.",update:false,highlight:false,autoScroll:false},
    {page:'games',selector:'#cosmic-platform-panel h3',title:"Cosmic Platform · The floating panel",text:"This is Cosmic's compact control panel: move between Spaces, connect and sync an account, load an Arcade Network event, create or join a Room, open Studio, and inspect the Engineering & Reliability foundations. Scroll inside the panel to reach lower sections; the page itself remains open.",update:false,highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering',title:"Engineering & Reliability: where the eight ideas live",text:"This section groups eight reliability foundations. Each card links to a manifest, test corpus, export tool, or contract check and says what is genuinely implemented versus still foundational. The next eight short cards explain their purpose and current limits.",autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="canary"]',title:"01 · Canary Releases",text:"Candidate-release records and smoke-check evidence help compare a candidate with the current release; the manifest records what was built. Promotion remains manual, and automatic canary traffic splitting is not implemented. Use the rollback path only where the deployment evidence proves it is available.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="compatibility"]',title:"02 · Compatibility Corpus",text:"The curated corpus provides representative games and checks for loading, keyboard input, focus, resizing, and recovery. It is a repeatable test set—not proof that every catalog game works in every browser. The full game audit and this smaller compatibility corpus answer different questions.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="profiles"]',title:"03 · Cloud Profile Schema Migrations",text:"Versioned profile handling gives Cosmic a place to migrate older saved profile shapes and back up legacy records before transforming them. Use Show migration status to inspect the local backup count. This improves the existing cloud profile/save-sync system; it is not a second save vault.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="observatory"]',title:"04 · Regression Observatory",text:"Build-associated reports collect machine-readable validation evidence so a release can be checked against its commit. CI artifacts preserve the report for review; automatic historical failure-rate charts and a full trend dashboard are not part of this milestone.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="accessibility"]',title:"05 · Accessibility Compatibility",text:"The compatibility checks record expected keyboard, touch, focus, resize, and recovery behavior and support safer wrapper controls. Cosmic does not silently rewrite third-party or cross-origin game internals, so a listed expectation is not a guarantee that every game meets it.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="integrity"]',title:"06 · Asset Integrity",text:"The build produces SHA-256 hashes and sizes for a selected set of critical files and checks the expected assets during release preparation. That catches some missing or mismatched files, but the current manifest is a selected subset rather than a hash ledger for every game and asset.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="portability"]',title:"07 · Data Portability & Account Recovery",text:"Export local Cosmic data downloads supported browser-local settings and activity as JSON without exporting account tokens or passwords. Keep the file private because it can contain personal preferences and usage history. This is data portability groundwork, not a password reset or complete account-recovery service.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cp-engineering [data-capability="contracts"]',title:"08 · API Contract Tests",text:"Automated checks compare frontend expectations with Worker API behavior for areas such as accounts, profiles, passwords, exports, and activity. Open the linked test source to see the exact routes covered. Contracts catch mismatches, but do not prove every production request succeeds.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-close]',title:"Panel controls · Close and reopen",text:"Close hides the panel; it does not close your page, clear your library, or sign you out. Reopen it with the floating ☄ Cosmic Platform button. The panel scrolls independently so the Engineering section and lower tools can be reached without navigating away.",highlight:false,autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="games"]',title:"Cosmic Spaces · One window for each surface",text:"Spaces opens Cosmic surfaces in separate movable/resizable windows: Games, Cosmic YouTube, Apps, Studio, or the Current Page. A new window lets you switch surfaces without replacing the page you started from. Third-party content can still have its own browser and embedding restrictions.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel #cp-user',title:"Cloud Profile · Connect and sync",text:"Enter a username and use Create / Connect to verify or create the Cloud account; then use Sync Profile to send supported local profile data through the existing profile service. Read the status message to confirm success. A typed username alone is not authentication, and guest mode cannot perform account-only operations.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-events]',title:"Arcade Network · Events and progress",text:"Load Event asks the Arcade Network for current event information and displays the result or an empty/error state. It does not join an event or award a badge by itself. Event and leaderboard features depend on the server data and authorization available for that account.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel #cp-room',title:"Cosmic Rooms · Create or join",text:"Use the room name with Create Room to request a room and receive a join code. To join an existing room, enter its code and use Join Room; the service response confirms whether the membership succeeded. A code or locally typed player name alone is not proof of authorization, and a failed status means the action did not complete.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-space="studio"]',title:"Cosmic Studio · This is the Studio button",text:"This button opens Cosmic Studio, where the creator tools, Submission Inbox, Extension SDK, permissions, controller checks, and account tools live. You do not need to open Studio during this tour. Click Next to move on; use this button whenever you want to visit Studio yourself.",autoScroll:true},
    {page:'games',selector:'#cosmic-platform-panel [data-open-feature-center]',title:'Cosmic Feature Center · Explore the expanded tools',text:'This is the Open Feature Center button. Click Next and Cosmic will open the Feature Center and continue the tour through its tools.',autoScroll:true},
    {page:'features',selector:'#achievements',title:'Feature 1 of 30 · Achievements & XP',text:'Find your account progress, XP, levels, unlocks, and achievement list here. Refresh progress to reload your server-backed state. Game-reported scores are untrusted and do not automatically grant XP.',autoScroll:true},
    {page:'features',selector:'#accessibility',title:'Feature 2 of 30 · Accessibility Profiles',text:'Choose a game ID, set touch scale, high contrast, reduced motion, and supported key remaps, then use Save accessibility. These settings are stored per game; they cannot rewrite arbitrary cross-origin game internals. Cloud saving requires a signed-in account.',autoScroll:true},
    {page:'features',selector:'#quizzes',title:'Feature 3 of 30 · Community Quiz Packs',text:'Create an original quiz by entering a title, description, and questions JSON, then choose Save draft. Submit the draft for staff review; it is not published until approved. Staff can review pending packs in the owner tools.',autoScroll:true},
    {page:'features',selector:'#support',title:'Feature 4 of 30 · Support Tickets & Reports',text:'Choose Help request, Bug report, Content or safety report, or Feature suggestion. Add a subject and details, then Submit ticket. Open tickets appear below so you can reply and follow the status. Cloud account required.',autoScroll:true},
    {page:'features',selector:'#youtube-library',title:'Feature 5 of 30 · YouTube Library',text:'Save a video using its ID, title, channel, and YouTube URL. Select Watch later, History, or a playlist. You can create playlists, select one, open saved videos, and remove items. Cosmic YouTube’s Save and watch flow also syncs watchlist and history for signed-in accounts.',autoScroll:true},
    {page:'features',selector:'#sync-controls',title:'Feature 6 of 30 · Sync Preferences',text:'Choose the data categories you want included in the existing Cloud Profile sync flow, then click Save sync choices. These are preferences, not an automatic overwrite or merge. The Cloud Conflict Center separately lets you compare local and Cloud snapshots and explicitly choose which version to keep; stale choices are rejected and local-only device data is preserved.',autoScroll:true},
    {page:'features',selector:'#spaces-workspaces',title:'Feature 7 of 30 · Cosmic Spaces Workspaces',text:'Name a workspace and edit its layout JSON, then use Save workspace. Saved workspaces appear in the list; Stage in Spaces sends the layout to Cosmic Spaces, which validates and applies the surfaces. You can also share a saved workspace with an accepted friend as a read-only copy. Shares expire after 30 days and can be revoked here.',autoScroll:true},
    {page:'features',selector:'#public-profile',title:'Feature 8 of 30 · Public Profile',text:'Set a display name, bio, and avatar color. Profiles remain private until you turn on Enable public profile and save. When sharing is enabled, use the generated link to open or share the public view; never include sensitive information in a public bio.',autoScroll:true},
    {page:'features',selector:'#notifications',title:'Feature 9 of 30 · Notifications',text:'Refresh notifications to view supported account and review updates, see the unread count, and mark individual items as read. Clear read removes already-read notifications. Cloud account required.',autoScroll:true},
    {page:'features',selector:'#developer',title:'Feature 10 of 30 · Developer Dashboard',text:'The Developer Dashboard section appears here for everyone, but the controls are restricted to the Cosmic owner account. Owner tools include custom achievement definitions, feature flags, aggregate diagnostics, and moderation queues. The server independently rejects admin requests from regular accounts.',autoScroll:true},
    {page:'features',selector:'#feature-group-dms',title:'Feature 11 of 30 · Private Group Conversations',text:'Open Cosmic Chat from this card or use its Direct Messages control. Create a group with two to fourteen other members; invitations must be accepted before members can read or send messages. Existing one-to-one messages remain separate.',autoScroll:true},
    {page:'features',selector:'#quiz-attempts',title:'Feature 12 of 30 · Quiz Attempts & Score History',text:'Choose an approved quiz, answer its shuffled questions, and submit your attempt. Cosmic Cloud grades the answers and stores your result in quiz history. Creating a quiz pack remains a separate staff-reviewed publishing flow.',autoScroll:true},
    {page:'features',selector:'#game-guides',title:'Feature 13 of 30 · Community Game Guides',text:'Browse approved community guides, search by game, read a guide, or report content. You can write an original guide draft, flag spoilers, and submit it for moderation. You can invite an accepted friend to co-author an unpublished draft; revision checks help prevent overwrites, and only the guide owner can submit it for review.',autoScroll:true},
    {page:'features',selector:'#feature-ban-appeals',title:'Feature 14 of 30 · Permanent-Ban Appeals',text:'A permanently restricted member can request a review from the Request a review section on their restriction screen. The owner reviews appeals in Developer Dashboard. Submitting an appeal does not restore access; an overturned decision removes the related ban records.',autoScroll:true},
    {page:'features',selector:'#push-controls',title:'Feature 15 of 30 · Browser Push Notifications',text:'Enable browser notifications here and choose which event categories may reach your subscribed devices. This requires both VAPID keys to be configured on Cosmic Cloud and browser permission. In-app notifications continue to work if push is not configured.',autoScroll:true},
    {page:'features',selector:'#feature-ai-coach',title:'Feature 16 of 30 · AI Game Coach',text:'Open a game and use the AI Game Coach button in the game shell. Ask about rules, controls, strategy, or hints. The coach receives only the game title and your question; it cannot see or control the game screen. Account access and the configured AI service are required.',autoScroll:true},
    {page:'features',selector:'#feature-group-dms',title:'Feature 17 of 30 · Live Chat',text:'Cosmic Chat uses a live connection for messages, edits, reactions and typing indicators, reconnects automatically, and falls back to polling when needed. Private group conversations remain visible only to accepted members.',autoScroll:true},
    {page:'features',selector:'#youtube-community',title:'Feature 18 of 30 · Cosmic YouTube Discussions',text:'Open Cosmic YouTube and scroll below the player to join a first-party Cosmic discussion. Comments support replies, reactions, editing, deletion, reporting, and moderator review. They are separate from YouTube comments.',autoScroll:true},
    {page:'features',selector:'#continue-watching',title:'Feature 19 of 30 · Continue Watching',text:'For signed-in accounts, Cosmic YouTube stores playback position and duration in the existing Cloud library. Unfinished videos appear in Continue Watching and can resume from the last saved position on another device.',autoScroll:true},
    {page:'features',selector:'#social-activity',title:'Feature 20 of 30 · Friends Activity Feed',text:'Sharing is off by default. Choose whether accepted friends can see recently played games, achievements, and publications. Pause sharing, clear your history, or hide individual items.',autoScroll:true},
    {page:'features',selector:'#cosmic-hub-feed',title:'Feature 21 of 30 · Cosmic Hub + Apps Activity Feed',text:'The opt-in friends feed also appears in Cosmic Hub and Apps. You can see accepted friends’ updates there without opening the Feature Center. Sharing stays off until each person turns it on.',autoScroll:true},
    {page:'features',selector:'#quiz-duels',title:'Feature 22 of 30 · Quiz Duels',text:'Challenge an accepted friend to an approved quiz. Both players get the same shuffled questions and one server-graded attempt. Scores are shown after both players submit.',autoScroll:true},
    {page:'features',selector:'#account-export',title:'Feature 23 of 30 · Account Archive',text:'Cosmic Studio → Account Security & Data exports the existing cloud and local account data as a versioned JSON archive. It includes supported chats, relationships, quizzes, guides, YouTube, Spaces, accessibility, support, appeal and profile records. Studio follows 500-row pages until every collection is downloaded; credentials are redacted.',autoScroll:true},
    {page:'features',selector:'#creator-analytics',title:'Feature 24 of 30 · Creator Analytics',text:'Owners of approved extensions can open Studio Creator Analytics to see aggregate installs, active installations over 30 days, and version adoption. Installer identities are hashed and are not exposed to publishers.',autoScroll:true},
    {page:'features',selector:'#activity-journal',title:'Feature 25 of 30 · Scalable Activity Journal',text:'Large activity profiles are automatically moved to a per-account lazy journal at a size threshold. Existing stats and recent activity are preserved, records load as needed, and a storage failure keeps the original profile recoverable.',autoScroll:true},
    {page:'features',selector:'#feature-communities',title:'Feature 26 of 30 · Cosmic Communities',text:'Create a private, persistent text community from the YOUR COMMUNITIES section in Cosmic Chat. Invite accepted friends; they must accept before they can read channels. Owners and admins can manage channels and members.',autoScroll:true},
    {page:'features',selector:'#feature-audio-calls',title:'Feature 27 of 30 · Friend Audio Calls',text:'Open a one-to-one DM with an accepted friend to reveal the Audio call control. The other person must accept before microphone capture starts. Calls are audio-only, are not recorded by Cosmic, and use STUN without a TURN relay, so some networks may not connect.',autoScroll:true},
    {page:'features',selector:'#learning-paths',title:'Feature 28 of 30 · Cosmic Learning Paths',text:'Follow published paths that combine approved guides and quizzes with Cosmic catalog games. The current authoring flow is owner-only and no sample paths are seeded. Game and guide steps are acknowledged by the learner; quiz steps require a completed server-graded attempt.',autoScroll:true},
    {page:'features',selector:'#cloud-conflict-center',title:'Feature 29 of 30 · Cloud Conflict Resolution',text:'Review local and Cloud snapshots before choosing Keep this device or Apply Cloud version. Cosmic uses a compare-and-swap check to reject stale decisions and preserves local-only device keys when applying Cloud data.',autoScroll:true},
    {page:'features',selector:'#self-repair',title:'Feature 30 of 30 · Self-Repair Center',text:'Run privacy-safe diagnostics for the site, browser, storage, service worker, and Cloud account. The available recovery actions refresh the shell or revalidate the account; they do not clear saved data, unregister the service worker, or sign you out.',autoScroll:true},
    {page:'chat',selector:'#live-presence',title:'Feature 31 of 39 · Cosmic Live Presence — See What Friends Are Playing',text:'When a friend launches a Cosmic game, their status shows "Playing [Game Name]" in Chat and the Hub. Opt-in only, expires after 90 seconds without a heartbeat. Click to open the same game or join their Room if they\'re in one. Respects friend relationships and block checks.',autoScroll:true},
    {page:'features',selector:'#community-events',title:'Feature 32 of 39 · Cosmic Community Events — Calendar, RSVPs, and Game Nights',text:'Community owners and moderators can create events with title, description, start/end times, time zone, featured game, Room code, attendance limit, and RSVP options (Going/Maybe/Not Going). Members browse upcoming events, RSVP, get reminders, and see past events with attendance. Restricted to owners/mods with rate limits.',autoScroll:true},
    {page:'games',selector:'#discovery-engine',title:'Feature 33 of 39 · Cosmic Discovery Engine — Recommendations That Learn What You Like',text:'Personalized recommendation lanes: Because You Played (similar categories/tags), Something New (rarely visited categories), Quick Picks (short-session games), Play With Friends (friends\' interests), and Backlog Picks (Want to Play games). Each explains why it appeared. "Not interested" control. Uses existing profile and catalog data.',autoScroll:true},
    {page:'games',selector:'#playtime-insights',title:'Feature 34 of 39 · Cosmic Playtime Insights — Automatic Game Time and Weekly Recaps',text:'The game shell tracks active playtime only while the tab is visible and focused. Weekly/monthly summaries show most-played games, categories, and session counts. Automatic — no manual entry. Uses foreground time, periodic heartbeats, caps unreasonable intervals. Labels numbers as estimates.',autoScroll:true},
    {page:'features',selector:'#cosmic-handoff',title:'Feature 35 of 39 · Cosmic Handoff — Send a Game or Page to Another Device',text:'"Send to My Devices" on game cards, YouTube videos, Game Guides, Pr-xy address bar, and Spaces workspaces. Items appear in a Handoff inbox on other signed-in devices with title, source, expiration. Not full browser sync — just the specific link. Accepts only supported HTTPS URLs, shows destination domain, expires automatically.',autoScroll:true},
    {page:'chat',selector:'#community-polls',title:'Feature 36 of 39 · Community Polls — Let Communities Make Decisions',text:'Create polls with 2-8 options, single-choice voting, optional closing time, one vote per member, live results, closed state. Moderators can pin polls. Server-side membership checks and rate limits prevent spam and duplicate votes.',autoScroll:true},
    {page:'games',selector:'#quest-board',title:'Feature 37 of 39 · Cosmic Quest Board — Turn Static Missions Into Real Challenges',text:'Weekly board with short objectives: explore 3 categories, try a new game, attend an event, read a guide, complete a quiz. Progress updates on trusted Cosmic actions. Modest XP or cosmetic badges. No daily check-ins, no punishment for missing a week. Idempotent server-side progress updates.',autoScroll:true},
    {page:'features',selector:'#player-showcase',title:'Feature 38 of 39 · Player Showcase — Make Public Profiles More Meaningful',text:'Public profiles now feature: favorite games, earned badges, approved guides contributed, community contributions, intro and preferred categories. Each section has separate visibility control. Private by default, explicit opt-in. Verifies featured content is still approved and available.',autoScroll:true},
    {page:'features',selector:'#guide-companion',title:'Feature 39 of 39 · Game Guide Companion Mode — Play While Following a Guide',text:'"Play With Guide" opens the game in one Spaces window and the guide in another side-by-side. Guide panel has step navigator, spoiler-hidden hints, mark steps complete, collapse panel. Mobile fallback: collapsible panel. Validates game references, no cross-origin script injection.',autoScroll:true}
  ];
  const steps=[
    {page:'command',selector:'.cc-news',title:'Updates are now here',text:'All the new Cosmic update messages live in this Updates panel on the Command Center. Check here to see what changed without waiting for a separate popup.'},
    {page:'command',selector:'.cc-actions [data-action="warp"]',title:'Warp Me Somewhere',text:'Warp picks a game for you and launches it quickly. It is a fast way to discover something without searching the whole library.'},
    {page:'command',selector:'.cc-actions [data-action="quick"]',title:'Quick Actions',text:'Quick Actions puts common Cosmic tools in one place, including Games, Apps, Warp, Missions, your local profile, Performance, and Settings.'},
    {page:'command',selector:'.cc-actions [data-action="settings"]',title:'Settings',text:'Cosmic now has a full Settings area. You can customize Auto Cloak, Tab Cloak, crosshairs, backgrounds, music, panic shortcuts, and other local preferences.'},
    {page:'settings',selector:'#cloakGrid',title:'Tab Cloak',text:'Tab Cloak lets you choose a tab title and site favicon, including Classroom, Drive, Google, and Canvas presets. Your choice is saved locally in this browser.'},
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
    if(step.page==='features' && isFeatures)return true;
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
    // Entry/auth events can request a reposition even when no tour is running.
    // Never build a tooltip from a stale step unless the tour is active or awaiting Entry.
    if(!state.active&&!state.awaitingEntry){removeTour();return;}
    if(state.mode==='weekly'&&state.awaitingEntry){
      let unlocked=false;try{unlocked=sessionStorage.getItem('cosmicGamesUnlocked')==='1'}catch(_){}
      if(!unlocked){removeTour();return;}
    }
    const i=getCurrentStep();
    if(i<0){removeTour();return;}
    const tourSteps=state.mode==='weekly'?weeklySteps:onboardingSteps;
    const step=tourSteps[i];
    if(state.mode==='weekly'&&isGames&&String(step.selector||'').includes('#cosmic-platform-panel')&&!document.getElementById('cosmic-platform-panel')){
      const launcher=document.getElementById('cosmic-platform-launch');
      if(launcher&&!launcher.hidden){launcher.click();setTimeout(position,180);return;}
    }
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
    if(state.mode==='weekly'&&targetPage==='features'){
      // Keep the Platform tour resumable and explicitly start the dedicated
      // Feature Center guide after the page has loaded.
      state.step=next;state.active=true;state.awaitingEntry=false;saveState(state);
      const featureUrl=new URL(base+'cosmic-features.html',location.origin);
      featureUrl.searchParams.set('cosmicPlatformTour','1');
      location.href=featureUrl.href;
      return;
    }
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
    if((targetPage==='command'&&(!isCommandCenter||isCloakShell))||(targetPage==='cloak'&&!isCloakShell)||(targetPage==='settings'&&!isSettings)||(targetPage==='games'&&!isGames)||(targetPage==='game'&&!isGameShell)||(targetPage==='studio'&&!isStudio)||(targetPage==='features'&&!isFeatures)){
      state.step=next;state.active=true;saveState(state);
      if(targetPage==='cloak'){
        // Do not navigate directly into a cloak URL from the tour. The highlighted
        // About:Blank button is responsible for creating the real cloaked tab.
        return setTimeout(position,80);
      }
      const target=targetPage==='command'?base:targetPage==='settings'?base+'settings/settings.html':targetPage==='games'?base+'pages/lessons/lessons.html':targetPage==='studio'?base+'cosmic-studio.html':targetPage==='features'?base+'cosmic-features.html':base+'pages/lessons/game-shell.html';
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
  if(platformTourResumeRequested){
    // The URL handoff is authoritative: restore the intended bridge step even
    // if Studio's iframe had a stale/inactive in-memory tour instance.
    const resumeIndex=weeklySteps.findIndex(step=>step.title==='Cosmic Feature Center · Explore the expanded tools');
    if(resumeIndex>=0){
      state.mode='weekly';state.step=resumeIndex;state.active=true;state.awaitingEntry=false;
      state.opens=Math.max(Number(state.opens)||0,MAX_OPENS);
      saveState(state);
      try{
        const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'{}');
        stored.active=true;stored.step=resumeIndex;stored.version=WEEKLY_VERSION;
        stored.currentVersion=WEEKLY_VERSION;stored.week=weekKey;
        stored.returnedFromStudioAt=stored.returnedFromStudioAt||Date.now();
        stored.resumePending=false;
        delete stored.resumePendingAt;
        delete stored.resumeStep;
        delete stored.resumeOrigin;
        localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));
      }catch(_){}
      try{
        const clean=new URL(location.href);
        clean.searchParams.delete('cosmicResumePlatformTour');
        history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash);
      }catch(_){}
    }
  }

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
    // Explicitly started tours may continue as the visitor moves between Cosmic pages in this tab.
    markSession();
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

  function startFeatureCenterTour(){
    if(isFeatures){
      window.dispatchEvent(new CustomEvent('cosmic-feature-center-tour-start'));
      return true;
    }
    const index=weeklySteps.findIndex(step=>step.title==='Cosmic Feature Center · Explore the expanded tools');
    if(index<0)return false;
    startWeeklyTour(true,index);
    return true;
  }
  window.CosmicStartFeatureCenterTour=startFeatureCenterTour;

  function isPlatformTourResumeable(){
    const current=loadState()||state;
    if(current.mode==='weekly'&&(current.active||current.awaitingEntry))return true;
    try{
      const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'null')||{};
      if(stored.active===true)return true;
      return stored.resumePending===true&&Date.now()-Number(stored.resumePendingAt||0)<30*60*1000;
    }catch(_){return false}
  }

  function resumePlatformTourFromSurface(source){
    const bridgeIndex=weeklySteps.findIndex(step=>step.title==='Cosmic Feature Center · Explore the expanded tools');
    if(bridgeIndex<0)return false;
    state.step=bridgeIndex;
    state.active=true;
    state.awaitingEntry=false;
    state.mode='weekly';
    lastScrollTarget=null;
    saveState(state);
    markSession();
    try{
      const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'{}');
      stored.active=true;
      stored.awaitingEntry=false;
      stored.step=bridgeIndex;
      stored.version=WEEKLY_VERSION;
      stored.currentVersion=WEEKLY_VERSION;
      stored.week=weekKey;
      stored.returnedFromSurface=source;
      stored.returnedFromSurfaceAt=Date.now();
      stored.resumePending=false;
      delete stored.resumePendingAt;
      delete stored.resumeStep;
      delete stored.resumeOrigin;
      if(source==='studio')stored.returnedFromStudioAt=Date.now();
      localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));
    }catch(_){}
    try{sessionStorage.removeItem('cosmicPlatformTourIntentV1')}catch(_){}
    const target=new URL(base+'pages/lessons/lessons.html',location.origin);
    target.searchParams.set('cosmicResumePlatformTour','1');
    try{window.top.location.assign(target.href)}catch(_){location.assign(target.href)}
    return true;
  }

  function bindStudioTourReturn(){
    if(!isStudio)return;
    const link=document.getElementById('studio-home-link');
    if(!link || link.dataset.cosmicTourReturnBound==='1')return;
    link.dataset.cosmicTourReturnBound='1';
    link.addEventListener('click',event=>{
      if(!isPlatformTourResumeable())return;
      event.preventDefault();
      resumePlatformTourFromSurface('studio');
    });
  }

  function bindFeatureCenterTourReturn(){
    if(!isFeatures)return;
    const link=document.getElementById('back-games');
    if(!link || link.dataset.cosmicTourReturnBound==='1')return;
    link.dataset.cosmicTourReturnBound='1';
    link.addEventListener('click',event=>{
      // The dedicated Feature Center guide can temporarily replace the platform
      // overlay. Its resume marker keeps the larger tour recoverable from Games.
      if(!isPlatformTourResumeable())return;
      event.preventDefault();
      resumePlatformTourFromSurface('features');
    });
  }

  function start(){
    bindStudioTourReturn();
    bindFeatureCenterTourReturn();
    // Feature Center has its own ten-step guide; suppress the unrelated global
    // onboarding overlay there, while allowing a running weekly tour to continue.
    if(isFeatures&&state.mode!=='weekly')return;
    if(state.mode==='weekly'){
      // A saved tour mode is not permission to reopen an inactive or previous-session tour.
      if(!state.active&&!state.awaitingEntry){state.mode=null;saveState(state);removeTour();return;}
      if(isNewSession()&&!platformTourIntentRequested&&!platformTourResumeRequested){
        // A Cosmic Spaces iframe has its own sessionStorage. Never let that
        // iframe mark the parent's active tour as completed or inactive.
        if(isEmbeddedStudio){removeTour();return;}
        state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);removeTour();return;
      }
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

  window.addEventListener('cosmic-entry-ready',()=>{
    // A pending Command Center -> Entry -> Platform tour owns this handoff.
    // Do not briefly render an unrelated onboarding step before the Platform
    // launcher dispatches its exact requested tour step.
    if(state.mode==='platform-intent')return;
    if(state.mode==='weekly'&&state.awaitingEntry){state.awaitingEntry=false;state.active=true;saveState(state);}
    setTimeout(position,220);
  });
  window.addEventListener('cosmic-account-authenticated',()=>{
    if(state.mode==='platform-intent')return;
    setTimeout(position,140);
  });
  window.addEventListener('cosmic-platform-tour-request',event=>{
    const title=String(event.detail?.stepTitle||'');
    if(isFeatures&&state.mode!=='weekly'&&(!title||title.startsWith('Feature 1 of 10'))){startFeatureCenterTour();return;}
    const index=weeklySteps.findIndex(step=>step.title===title);
    startWeeklyTour(true,index>=0?index:0);
  });
  window.addEventListener('cosmic-feature-guide-start',()=>{
    const wasWeeklyFeatureStep=isFeatures&&state.mode==='weekly'&&state.active&&weeklySteps[state.step]?.page==='features';
    const bridgeIndex=weeklySteps.findIndex(step=>step.title==='Cosmic Feature Center · Explore the expanded tools');
    state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);removeTour();
    try{
      const stored=JSON.parse(localStorage.getItem(WEEKLY_STATE_KEY)||'null');
      if(stored&&typeof stored==='object'){
        stored.active=false;stored.exitedAt=Date.now();
        if(wasWeeklyFeatureStep&&bridgeIndex>=0){
          stored.resumePending=true;
          stored.resumeStep=bridgeIndex;
          stored.resumeOrigin='features';
          stored.resumePendingAt=Date.now();
        }
        localStorage.setItem(WEEKLY_STATE_KEY,JSON.stringify(stored));
      }
    }catch(_){}
  });
  addWeeklyLauncher();
  start();


})();