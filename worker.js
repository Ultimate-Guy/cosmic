function validatePinnedExtensionEntry(entryUrl, owner, repository, commitSha) {
  let entry;
  try { entry=new URL(String(entryUrl||'')); }
  catch (_) { return {ok:false,error:'pinned-jsdelivr-entry-required'}; }
  if(entry.protocol!=='https:'||entry.hostname!=='cdn.jsdelivr.net'||entry.username||entry.password||entry.search||entry.hash) {
    return {ok:false,error:'pinned-jsdelivr-entry-required'};
  }
  const match=entry.pathname.match(/^\/gh\/([^/]+)\/([^/]+)@([a-f0-9]{40})\/(.+)$/i);
  if(!match) return {ok:false,error:'pinned-jsdelivr-entry-required'};
  let entryOwner,entryRepository,entryPath;
  try {
    entryOwner=decodeURIComponent(match[1]);
    entryRepository=decodeURIComponent(match[2]);
    entryPath=decodeURIComponent(match[4]);
  } catch (_) { return {ok:false,error:'invalid-pinned-entry-path'}; }
  if(entryOwner.toLowerCase()!==String(owner).toLowerCase()||
     entryRepository.replace(/\.git$/i,'').toLowerCase()!==String(repository).toLowerCase()||
     match[3].toLowerCase()!==String(commitSha).toLowerCase()||
     !/\.html?$/i.test(entryPath)||
     entryPath.split('/').some(part=>!part||part==='.'||part==='..')) {
    return {ok:false,error:'extension-entry-not-pinned-to-audited-source'};
  }
  return {ok:true,entry,entryPath};
}


const COSMIC_SAVE_SLOT_PREFIX='cosmicSaveSlotV1:';
const COSMIC_BROWSER_ONLY_SNAPSHOT_KEYS=new Set(['nullmail.vault.v1','cosmicPrxySessionV1']);
function filterCosmicProfileSnapshot(profile,accountKey){
  const bundle=profile?.syncBundle;
  if(!bundle||typeof bundle!=='object'||Array.isArray(bundle))return profile;
  const prefix=COSMIC_SAVE_SLOT_PREFIX+encodeURIComponent(accountKey)+':';
  const syncBundle=Object.fromEntries(Object.entries(bundle).filter(([key])=>
    !COSMIC_BROWSER_ONLY_SNAPSHOT_KEYS.has(key)&&(!key.startsWith(COSMIC_SAVE_SLOT_PREFIX)||key.startsWith(prefix))));
  return {...profile,syncBundle};
}
function preserveCosmicSaveSlots(profile,previous,accountKey){
  const clean=filterCosmicProfileSnapshot(profile,accountKey);
  const prior=filterCosmicProfileSnapshot(previous,accountKey)?.syncBundle||{};
  const retained=Object.fromEntries(Object.entries(prior).filter(([key])=>key.startsWith(COSMIC_SAVE_SLOT_PREFIX)));
  // Absence is not deletion. Older clients and manual profile backups may
  // omit slots created by newer clients; persist an explicit empty save instead.
  if(!Object.keys(retained).length)return clean;
  return {...clean,syncBundle:{...retained,...(clean.syncBundle||{})}};
}

function cosmicChatMessageReward(channel,peer='') {
  const canonical=String(channel||'');
  const hasPeer=!!String(peer||'').trim();
  const isPrivate=hasPeer||canonical.startsWith('group:');
  const isGeneral=canonical==='general'&&!hasPeer;
  return {levelXp:isGeneral?1:0,chatMessageAchievement:isGeneral?1:0,dmMessageAchievement:isPrivate?1:0};
}
function cosmicChatStreakState(profile,today,yesterday) {
  const lastDay=String(profile?.last_message_day||'');
  const stored=Math.max(0,Math.floor(Number(profile?.streak_days)||0));
  const current=(lastDay===today||lastDay===yesterday)?stored:0;
  const claimed=String(profile?.streak_claim_day||'')===today;
  const next=lastDay===today?Math.max(1,stored):lastDay===yesterday?Math.max(1,stored+1):1;
  return {streak_days:current,claimed_today:claimed,can_claim:!claimed,next_streak_days:next,advances_streak:lastDay!==today};
}
function cosmicAchievementXpAward(triggerType,xp) {
  return triggerType==='dm_message'?0:Math.max(0,Number(xp)||0);
}

const COSMIC_CHAT_OWNER = 'thedevilangel';
const COSMIC_CHAT_CHANNELS = [
  {id:'general',name:'general',category:'WELCOME',description:'The main Cosmic community chat.'},
  {id:'announcements',name:'announcements',category:'WELCOME',description:'Updates from Cosmic staff.'},
  {id:'gaming',name:'gaming',category:'COMMUNITY',description:'Games, discoveries, and what you are playing.'},
  {id:'help',name:'help',category:'COMMUNITY',description:'Ask questions and help other members.'},
  {id:'memes',name:'memes',category:'COMMUNITY',description:'Keep it friendly; links are not previews.'},
  {id:'art',name:'art-and-creations',category:'COMMUNITY',description:'Show off your projects and creations.'},
  {id:'mod-chat',name:'mod-chat',category:'STAFF',description:'Private staff discussion.'}
];
const COSMIC_CHAT_BADGES = [
  {id:'cosmic_star',name:'Cosmic Star',icon:'⭐',description:'A standout member of the Cosmic community.'},
  {id:'early_cosmonaut',name:'Early Cosmonaut',icon:'🚀',description:'Recognized for being here early.'},
  {id:'helper',name:'Helpful Cosmonaut',icon:'💫',description:'A community helper.'},
  {id:'bug_hunter',name:'Bug Hunter',icon:'🐛',description:'Helped find and report a bug.'},
  {id:'artist',name:'Cosmic Artist',icon:'🎨',description:'Shared creative work with the community.'},
  {id:'game_master',name:'Game Master',icon:'🎮',description:'A gaming standout.'},
  {id:'cosmic_legend',name:'Cosmic Legend',icon:'🌌',description:'A special owner-awarded honor.'},
  {id:'community_vip',name:'Community VIP',icon:'💎',description:'An owner-awarded community recognition.'},
  {id:'streak_keeper',name:'Streak Keeper',icon:'🔥',description:'A consistent positive presence.'},
  {id:'founder_friend',name:'Founder’s Friend',icon:'🛰️',description:'A special badge awarded by the owner.'},
  {id:'good_sport',name:'Good Sport',icon:'🏅',description:'Recognized for good sportsmanship.'},
  {id:'trailblazer',name:'Trailblazer',icon:'✨',description:'Recognized for bringing new ideas.'}
];
const COSMIC_CHAT_REACTIONS = new Set(['👍','❤️','😂','🎉','🔥','💀','👀','🤝']);
const COSMIC_CHAT_PROFANITY = [
  /\b(?:fuck|fucking|fucked|fucker|shit|shitty|bitch|bitches|asshole|assholes|dick|dicks|cunt|cunts|pussy|slut|sluts|whore|whores|retard|retarded|retards)\b/gi
];
function cosmicChatFilter(value) {
  let content=String(value||'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').slice(0,1500);
  for(const pattern of COSMIC_CHAT_PROFANITY) content=content.replace(pattern,match=>match.replace(/[^\s]/g,'*'));
  return content;
}
// Keep the serialized image plus message metadata below the SQLite row limit.
function cosmicChatAttachmentError(suppliedAttachment) {
  const maxBytes=1024*1024, maxDataUrl=4*Math.ceil(maxBytes/3)+32;
  if(typeof suppliedAttachment!=='string'||suppliedAttachment.length>maxDataUrl)return 'image-too-large';
  const match=suppliedAttachment.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!match)return 'invalid-image';
  const mime=match[1],encoded=match[2],padding=encoded.endsWith('==')?2:encoded.endsWith('=')?1:0;
  if(encoded.length%4)return 'invalid-image';
  const byteLength=Math.floor(encoded.length*3/4)-padding;
  if(byteLength<12||byteLength>maxBytes)return 'image-too-large';
  let signature='';
  try{signature=atob(encoded.slice(0,24));}catch(_){return 'invalid-image';}
  const jpeg=signature.charCodeAt(0)===0xff&&signature.charCodeAt(1)===0xd8&&signature.charCodeAt(2)===0xff;
  const png=signature.slice(0,8)===String.fromCharCode(137,80,78,71,13,10,26,10);
  const webp=signature.slice(0,4)==='RIFF'&&signature.slice(8,12)==='WEBP';
  const gif=signature.startsWith('GIF87a')||signature.startsWith('GIF89a');
  if(!(mime==='image/jpeg'&&jpeg)&&!(mime==='image/png'&&png)&&!(mime==='image/webp'&&webp)&&!(mime==='image/gif'&&gif))return 'invalid-image';
  return null;
}
function cosmicChatRoleBadge(role) {
  if(role==='owner')return {id:'owner_crown',name:'Owner',icon:'👑',kind:'owner'};
  if(role==='admin')return {id:'admin_shield',name:'Admin',icon:'🛡️',kind:'admin'};
  if(role==='mod')return {id:'moderator_shield',name:'Mod',icon:'🛡️',kind:'mod'};
  if(role==='temp_mod')return {id:'temp_mod_shield',name:'Temp Mod',icon:'⏳🛡️',kind:'temp-mod'};
  return null;
}
function cosmicChatStaff(role){return ['owner','admin','mod','temp_mod'].includes(role);}
function cosmicChatAdmin(role){return role==='owner'||role==='admin';}
function cosmicChatLevel(xp){const progress=cosmicLevelForXp(xp);return {...progress,xp_into_level:progress.level_xp,xp_to_next:Math.max(0,progress.level_required-progress.level_xp)};}
function cosmicChatDuration(raw, fallbackMs=10*60*1000, maxMs=30*24*60*60*1000) {
  if(!raw)return fallbackMs;
  const match=String(raw).trim().match(/^(\d{1,5})(s|m|h|d)$/i);
  if(!match)return null;
  const unit={s:1000,m:60000,h:3600000,d:86400000}[match[2].toLowerCase()];
  const value=Number(match[1])*unit;
  return Number.isFinite(value)&&value>=60000&&value<=maxMs?value:null;
}

function normalizeCosmicUsername(value) {
  return (typeof value === 'string' ? value : '').normalize('NFC').trim();
}
function isValidCosmicUsername(value) {
  const username = normalizeCosmicUsername(value);
  const length = Array.from(username).length;
  // Accept spaces, punctuation, symbols, emoji, and non-Latin scripts.
  // Keep only a generous storage/UI safety bound; there is no 3–24 or
  // alphanumeric-only username rule.
  return length >= 1 && length <= 128 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(username);
}
function cosmicUsernameKey(value) {
  return normalizeCosmicUsername(value).toLowerCase();
}

const COSMIC_TEST_ACCOUNT = 'testuser';

const COSMIC_ACHIEVEMENTS = [
  {
    "id": "first_contact",
    "title": "First Contact",
    "description": "Open the achievement center.",
    "xp": 20,
    "trigger_type": "visit",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "hello_cosmic",
    "title": "Hello, Cosmic",
    "description": "Send your first Cosmic Chat message.",
    "xp": 20,
    "trigger_type": "chat_message",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "conversation_starter",
    "title": "Conversation Starter",
    "description": "Send 10 messages in Cosmic Chat.",
    "xp": 35,
    "trigger_type": "chat_message",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "chatterbox",
    "title": "Getting Chatty",
    "description": "Send 50 messages in Cosmic Chat.",
    "xp": 50,
    "trigger_type": "chat_message",
    "threshold": 50,
    "secret": false
  },
  {
    "id": "orbit_regular",
    "title": "Orbit Regular",
    "description": "Send 100 messages in Cosmic Chat.",
    "xp": 80,
    "trigger_type": "chat_message",
    "threshold": 100,
    "secret": false
  },
  {
    "id": "cosmic_voice",
    "title": "Cosmic Voice",
    "description": "Send 250 messages in Cosmic Chat.",
    "xp": 120,
    "trigger_type": "chat_message",
    "threshold": 250,
    "secret": false
  },
  {
    "id": "signal_broadcaster",
    "title": "Signal Broadcaster",
    "description": "Send 500 messages in Cosmic Chat.",
    "xp": 180,
    "trigger_type": "chat_message",
    "threshold": 500,
    "secret": false
  },
  {
    "id": "cosmic_chatter",
    "title": "Cosmic Chatterbox",
    "description": "Send 1,000 messages in Cosmic Chat.",
    "xp": 300,
    "trigger_type": "chat_message",
    "threshold": 1000,
    "secret": false
  },
  {
    "id": "first_game",
    "title": "First Launch",
    "description": "Launch your first game through Cosmic.",
    "xp": 20,
    "trigger_type": "game_open",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "warmup_round",
    "title": "Warm-up Round",
    "description": "Launch 5 games.",
    "xp": 25,
    "trigger_type": "game_open",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "curious_player",
    "title": "Curious Player",
    "description": "Launch 25 games.",
    "xp": 50,
    "trigger_type": "game_open",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "game_explorer",
    "title": "Game Explorer",
    "description": "Launch 100 games.",
    "xp": 100,
    "trigger_type": "game_open",
    "threshold": 100,
    "secret": false
  },
  {
    "id": "star_player",
    "title": "Star Player",
    "description": "Launch 500 games.",
    "xp": 250,
    "trigger_type": "game_open",
    "threshold": 500,
    "secret": false
  },
  {
    "id": "universe_hopper",
    "title": "Universe Hopper",
    "description": "Try 5 different games.",
    "xp": 40,
    "trigger_type": "unique_game",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "game_historian",
    "title": "Game Historian",
    "description": "Try 25 different games.",
    "xp": 100,
    "trigger_type": "unique_game",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "world_traveler",
    "title": "World Traveler",
    "description": "Try 100 different games.",
    "xp": 250,
    "trigger_type": "unique_game",
    "threshold": 100,
    "secret": false
  },
  {
    "id": "first_favorite",
    "title": "A New Star",
    "description": "Star your first game.",
    "xp": 15,
    "trigger_type": "favorite",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "favorites_five",
    "title": "Five-Star Shelf",
    "description": "Star 5 games.",
    "xp": 30,
    "trigger_type": "favorite",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "starry_sky",
    "title": "Starry Sky",
    "description": "Star 10 games.",
    "xp": 45,
    "trigger_type": "favorite",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "favorite_collector",
    "title": "Favorite Collector",
    "description": "Star 25 games.",
    "xp": 90,
    "trigger_type": "favorite",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "first_bookmark",
    "title": "Keep This",
    "description": "Bookmark a useful chat message.",
    "xp": 15,
    "trigger_type": "bookmark",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "memory_keeper",
    "title": "Memory Keeper",
    "description": "Save 10 chat bookmarks.",
    "xp": 40,
    "trigger_type": "bookmark",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "cosmic_search",
    "title": "Signal Finder",
    "description": "Search chat history for the first time.",
    "xp": 10,
    "trigger_type": "search",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "chat_detective",
    "title": "Chat Detective",
    "description": "Run 10 chat-history searches.",
    "xp": 30,
    "trigger_type": "search",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "public_profile",
    "title": "Cosmic Identity",
    "description": "Save your Cosmic profile card.",
    "xp": 20,
    "trigger_type": "profile_saved",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "face_of_cosmic",
    "title": "Face of Cosmic",
    "description": "Enable your public profile card.",
    "xp": 50,
    "trigger_type": "profile_public",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "profile_polish",
    "title": "Profile in Orbit",
    "description": "Complete your display name and bio.",
    "xp": 35,
    "trigger_type": "profile_complete",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "cloud_sync",
    "title": "Cloud Nine",
    "description": "Complete your first successful Cloud sync.",
    "xp": 20,
    "trigger_type": "cloud_sync",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "cloud_regular",
    "title": "Cloud Regular",
    "description": "Complete 5 successful Cloud syncs.",
    "xp": 75,
    "trigger_type": "cloud_sync",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "helpful_report",
    "title": "Helpful Report",
    "description": "Submit a game report for review.",
    "xp": 25,
    "trigger_type": "report",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "quality_guard",
    "title": "Quality Guard",
    "description": "Submit 5 game reports.",
    "xp": 65,
    "trigger_type": "report",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "first_workspace",
    "title": "New Workspace",
    "description": "Save a named Cosmic Spaces workspace.",
    "xp": 20,
    "trigger_type": "workspace",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "workspace_architect",
    "title": "Workspace Architect",
    "description": "Save 3 named workspaces.",
    "xp": 60,
    "trigger_type": "workspace",
    "threshold": 3,
    "secret": false
  },
  {
    "id": "first_reaction",
    "title": "React to the Moment",
    "description": "React to a chat message.",
    "xp": 10,
    "trigger_type": "chat_reaction",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "reaction_rhythm",
    "title": "Reaction Rhythm",
    "description": "Leave 25 chat reactions.",
    "xp": 40,
    "trigger_type": "chat_reaction",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "first_dm",
    "title": "Private Signal",
    "description": "Send a first direct message.",
    "xp": 15,
    "trigger_type": "dm_message",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "private_conversation",
    "title": "Good Conversation",
    "description": "Send 10 direct messages.",
    "xp": 30,
    "trigger_type": "dm_message",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "inbox_check",
    "title": "Inbox Check",
    "description": "Read a Cosmic notification.",
    "xp": 10,
    "trigger_type": "notification_read",
    "threshold": 1,
    "secret": false
  },
  {
    "id": "inbox_regular",
    "title": "Caught Up",
    "description": "Read 10 Cosmic notifications.",
    "xp": 35,
    "trigger_type": "notification_read",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "steady_signal",
    "title": "Steady Signal",
    "description": "Open achievements 5 times.",
    "xp": 20,
    "trigger_type": "visit",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "community_regular",
    "title": "Community Regular",
    "description": "Open achievements 20 times.",
    "xp": 55,
    "trigger_type": "visit",
    "threshold": 20,
    "secret": false
  },
  {
    "id": "secret_first_word",
    "title": "A Little Mystery",
    "description": "Send a third chat message and keep exploring.",
    "xp": 25,
    "trigger_type": "chat_message",
    "threshold": 3,
    "secret": true
  },
  {
    "id": "secret_game_thirteen",
    "title": "Unlucky? Lucky!",
    "description": "Launch 13 games.",
    "xp": 35,
    "trigger_type": "game_open",
    "threshold": 13,
    "secret": true
  },
  {
    "id": "secret_stargazer",
    "title": "Stargazer",
    "description": "Star 3 games.",
    "xp": 25,
    "trigger_type": "favorite",
    "threshold": 3,
    "secret": true
  },
  {
    "id": "secret_page_turner",
    "title": "Page Turner",
    "description": "Keep 3 chat bookmarks.",
    "xp": 25,
    "trigger_type": "bookmark",
    "threshold": 3,
    "secret": true
  },
  {
    "id": "secret_pathfinder",
    "title": "Off the Beaten Path",
    "description": "Search chat history 5 times.",
    "xp": 20,
    "trigger_type": "search",
    "threshold": 5,
    "secret": true
  },
  {
    "id": "secret_dm_friend",
    "title": "Private Frequency",
    "description": "Send 3 direct messages.",
    "xp": 20,
    "trigger_type": "dm_message",
    "threshold": 3,
    "secret": true
  },
  {
    "id": "secret_workspace",
    "title": "Secret Base",
    "description": "Save 2 workspaces.",
    "xp": 35,
    "trigger_type": "workspace",
    "threshold": 2,
    "secret": true
  },
  {
    "id": "secret_reactor",
    "title": "Orbiting Reactions",
    "description": "Leave 7 chat reactions.",
    "xp": 20,
    "trigger_type": "chat_reaction",
    "threshold": 7,
    "secret": true
  },
  {
    "id": "secret_cloud",
    "title": "Backup Beacon",
    "description": "Complete 3 Cloud syncs.",
    "xp": 35,
    "trigger_type": "cloud_sync",
    "threshold": 3,
    "secret": true
  },
  {
    "id": "secret_profile",
    "title": "A Face in the Stars",
    "description": "Set a public display name and avatar color.",
    "xp": 30,
    "trigger_type": "profile_complete",
    "threshold": 1,
    "secret": true
  },
  {
    "id": "game_scout",
    "title": "Game Scout",
    "description": "Try 10 different games.",
    "xp": 55,
    "trigger_type": "unique_game",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "game_collector",
    "title": "Game Collector",
    "description": "Try 50 different games.",
    "xp": 150,
    "trigger_type": "unique_game",
    "threshold": 50,
    "secret": false
  },
  {
    "id": "launch_expert",
    "title": "Launch Expert",
    "description": "Launch 50 games through Cosmic.",
    "xp": 90,
    "trigger_type": "game_open",
    "threshold": 50,
    "secret": false
  },
  {
    "id": "game_marathon",
    "title": "Game Marathon",
    "description": "Launch 250 games through Cosmic.",
    "xp": 180,
    "trigger_type": "game_open",
    "threshold": 250,
    "secret": false
  },
  {
    "id": "conversation_builder",
    "title": "Conversation Builder",
    "description": "Send 25 messages in Cosmic Chat.",
    "xp": 55,
    "trigger_type": "chat_message",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "cosmic_conversationalist",
    "title": "Cosmic Conversationalist",
    "description": "Send 2,000 messages in Cosmic Chat.",
    "xp": 350,
    "trigger_type": "chat_message",
    "threshold": 2000,
    "secret": false
  },
  {
    "id": "bookmark_curator",
    "title": "Bookmark Curator",
    "description": "Save 25 chat bookmarks.",
    "xp": 95,
    "trigger_type": "bookmark",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "search_cartographer",
    "title": "Search Cartographer",
    "description": "Search chat history 25 times.",
    "xp": 85,
    "trigger_type": "search",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "profile_author",
    "title": "Profile Author",
    "description": "Save your profile 10 times.",
    "xp": 65,
    "trigger_type": "profile_saved",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "dm_regular",
    "title": "Private Conversationist",
    "description": "Send 25 direct messages.",
    "xp": 90,
    "trigger_type": "dm_message",
    "threshold": 25,
    "secret": false
  },
  {
    "id": "inbox_master",
    "title": "Inbox Master",
    "description": "Read 50 Cosmic notifications.",
    "xp": 70,
    "trigger_type": "notification_read",
    "threshold": 50,
    "secret": false
  },
  {
    "id": "cloud_guardian",
    "title": "Cloud Guardian",
    "description": "Complete 10 Cloud syncs.",
    "xp": 100,
    "trigger_type": "cloud_sync",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "helpful_guide",
    "title": "Helpful Guide",
    "description": "Submit 10 helpful reports.",
    "xp": 120,
    "trigger_type": "report",
    "threshold": 10,
    "secret": false
  },
  {
    "id": "workspace_designer",
    "title": "Workspace Designer",
    "description": "Save 5 Cosmic Spaces workspaces.",
    "xp": 110,
    "trigger_type": "workspace",
    "threshold": 5,
    "secret": false
  },
  {
    "id": "reaction_specialist",
    "title": "Reaction Specialist",
    "description": "Leave 50 chat reactions.",
    "xp": 90,
    "trigger_type": "chat_reaction",
    "threshold": 50,
    "secret": false
  }
];
const COSMIC_ACHIEVEMENT_TRIGGERS = new Set(["visit","chat_message","game_open","unique_game","favorite","bookmark","search","profile_saved","profile_public","profile_complete","cloud_sync","report","workspace","chat_reaction","dm_message","notification_read","moderator_role"]);
function cosmicAchievementTitleKey(value) {
  return String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
}
function cosmicUniqueCustomAchievements(rows) {
  const seen=new Set();
  return [...(Array.isArray(rows)?rows:[])].sort((a,b)=>(Number(a.created_at)||0)-(Number(b.created_at)||0)||String(a.id||'').localeCompare(String(b.id||''))).filter(row=>{
    const key=cosmicAchievementTitleKey(row?.title);
    if(!key||seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
function cosmicLevelForXp(rawXp) {
  const xp=Math.max(0,Math.floor(Number(rawXp)||0));
  let level=1,spent=0;
  while(level<10000){const required=100+(level-1)*50;if(xp-spent<required)return {level,xp,level_xp:xp-spent,level_required:required,progress:Math.max(0,Math.min(1,(xp-spent)/required))};spent+=required;level++;}
  return {level,xp,level_xp:0,level_required:0,progress:1};
}
function cosmicChatEffectiveXp(profileXp,achievementXp=0,adjustmentXp=0){
  const total=Math.floor(Number(profileXp)||0)+Math.floor(Number(achievementXp)||0)+Math.floor(Number(adjustmentXp)||0);
  return Math.max(0,total);
}


function normalizeCosmicPrivateName(value) {
  if(value===undefined||value===null||value==='')return '';
  if(typeof value!=='string')return null;
  const name=value.normalize('NFC').trim();
  if(!name)return '';
  if(Array.from(name).length>60||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(name))return null;
  return name;
}

// Explicitly scoped, persistent Cloud records. Session tokens, rate limits,
// presence, third-party provider data and engine-specific game saves are not
// included. Adding a table requires a reviewed key and backup migration.
const COSMIC_CLOUD_BACKUP_TABLES = Object.freeze({
  usernames:['username'], accounts:['username'], profiles:['username'], activity:['username','game_key'],
  cosmic_private_identity:['username'], cosmic_account_requests:['id'],
  cosmic_user_counters:['username','event'], cosmic_user_achievements:['username','achievement_id'],
  cosmic_custom_achievements:['id'], cosmic_custom_achievement_progress:['username','achievement_id'],
  cosmic_profile_public:['username'], cosmic_feature_favorites:['username','item_id'],
  cosmic_spaces_workspaces:['username','workspace_id'], cosmic_accessibility_profiles:['username','game_id'],
  cosmic_sync_preferences:['username'], cosmic_quiz_packs:['id'], cosmic_quiz_attempts:['id'],
  cosmic_game_guides:['id'], cosmic_support_tickets:['id'], cosmic_youtube_playlists:['id'],
  cosmic_youtube_items:['username','video_id','kind','playlist_id'], cosmic_youtube_comments:['id'],
  cosmic_youtube_comment_reports:['comment_id','reporter'], cosmic_youtube_comment_reactions:['comment_id','username','emoji'],
  cosmic_social_preferences:['username'], cosmic_social_activity:['id'], cosmic_social_hidden_items:['username','activity_id'],
  cosmic_notifications:['id'], cosmic_chat_messages:['id'], cosmic_chat_profiles:['username'], cosmic_chat_roles:['username'],
  cosmic_chat_groups:['id'], cosmic_chat_group_members:['group_id','username'], cosmic_chat_communities:['id'],
  cosmic_chat_community_members:['community_id','username'], cosmic_chat_community_channels:['community_id','channel_id'],
  cosmic_chat_community_invites:['id'], cosmic_chat_community_join_requests:['id'], cosmic_chat_community_qa:['id'],
  cosmic_chat_community_qa_answers:['id'], cosmic_chat_community_qa_votes:['answer_id','voter'],
  cosmic_community_events:['id'], cosmic_community_event_rsvps:['event_id','username'], cosmic_community_polls:['id'],
  cosmic_community_poll_votes:['poll_id','username'], cosmic_chat_bookmarks:['username','message_id'],
  cosmic_chat_nicknames:['owner_username','target_username'], cosmic_chat_friends:['user_a','user_b'],
  cosmic_chat_friend_requests:['sender','recipient'], cosmic_chat_profile_likes:['username','liked_username'],
  cosmic_chat_mention_reads:['username','message_id'], cosmic_chat_badges:['username','badge_id'],
  cosmic_chat_reactions:['message_id','username','emoji'], cosmic_chat_blocks:['username','blocked_username'],
  cosmic_chat_warnings:['id'], cosmic_chat_bans:['username'], cosmic_chat_site_bans:['username'],
  cosmic_chat_mutes:['username'], cosmic_chat_role_suspensions:['username'], cosmic_chat_mod_log:['id'],
  cosmic_chat_reports:['id'], cosmic_chat_settings:['key'], cosmic_player_showcase:['username'],
  cosmic_learning_paths:['id'], cosmic_learning_path_steps:['id'], cosmic_learning_enrollments:['path_id','username'],
  cosmic_learning_progress:['path_id','step_id','username'], cosmic_learning_groups:['id'],
  cosmic_learning_group_members:['group_id','username'], cosmic_quest_board:['id'],
  cosmic_quest_progress:['username','quest_id','objective_id'], cosmic_game_guide_revisions:['guide_id','revision'],
  cosmic_game_guide_reports:['guide_id','username'], cosmic_game_guide_collaborators:['guide_id','collaborator_username'],
  cosmic_quiz_challenges:['id'], cosmic_push_preferences:['username'], cosmic_feature_flags:['flag_key'],
  cosmic_feature_visits:['username','visit_date'], cosmic_spaces_workspace_shares:['id'], cosmic_chat_xp_adjustments:['id'],
  cosmic_chat_ip_bans:['visitor_key'], cosmic_chat_device_bans:['device_key'],
  community_submissions:['id'], community_reviews:['game_key','username'], source_lockfiles:['id']
});

class UsernameRegistry {
  constructor(state, env) {
    this.state = state;
    this.env = env || {};
    this.state.blockConcurrencyWhile(async () => {
      // Startup is best-effort: one bad migration statement must never take
      // the whole registry offline (a throw in blockConcurrencyWhile makes
      // every Cloud API 500 on each wake). On failure we log and store the
      // error for /api/developer/do-health; already-created tables keep
      // serving. A clean pass clears the stored error again.
      try {
      await this.state.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS usernames (username TEXT PRIMARY KEY, created_at INTEGER NOT NULL)'
      );
      await this.state.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS accounts (username TEXT PRIMARY KEY, created_at INTEGER NOT NULL, account_token TEXT NOT NULL)'
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_private_identity (username TEXT PRIMARY KEY, preferred_name TEXT NOT NULL DEFAULT '', dismissed_at INTEGER, updated_at INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_account_requests (id TEXT PRIMARY KEY, request_token_hash TEXT NOT NULL, username TEXT NOT NULL, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, preferred_name TEXT NOT NULL DEFAULT '', private_name_prompted INTEGER NOT NULL DEFAULT 0, request_message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, reviewed_at INTEGER, reviewed_by TEXT NOT NULL DEFAULT '', review_started_at INTEGER NOT NULL DEFAULT 0, device_key TEXT NOT NULL DEFAULT '')");
      try { await this.state.storage.sql.exec("ALTER TABLE cosmic_account_requests ADD COLUMN review_started_at INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
      try { await this.state.storage.sql.exec("ALTER TABLE cosmic_account_requests ADD COLUMN device_key TEXT NOT NULL DEFAULT ''"); } catch (_) {}
      // Do not make this lookup index unique: existing request rows may contain
      // legacy duplicates from pre-index releases. A failed CREATE UNIQUE INDEX
      // inside blockConcurrencyWhile would terminate the whole Durable Object,
      // making every Cloud API return 503 on every wake, even after quota resets.
      // reserve() performs duplicate checks before and after password hashing.
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_account_requests_pending_username_lookup ON cosmic_account_requests(username,status,created_at)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_account_requests_status_created ON cosmic_account_requests(status,created_at)");
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS account_sessions (id TEXT PRIMARY KEY, username TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, device_label TEXT NOT NULL DEFAULT 'Web browser', user_agent TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, revoked_at INTEGER)"
      );
      await this.state.storage.sql.exec(
        'CREATE INDEX IF NOT EXISTS account_sessions_owner_created ON account_sessions(username, created_at)'
      );
      await this.state.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS activity (username TEXT NOT NULL, game_key TEXT NOT NULL, game_name TEXT NOT NULL, opens INTEGER NOT NULL DEFAULT 0, last_opened INTEGER NOT NULL, PRIMARY KEY (username, game_key))'
      );
      await this.state.storage.sql.exec('CREATE TABLE IF NOT EXISTS profiles (username TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)');
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_user_counters (username TEXT NOT NULL, event TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY(username,event))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_user_achievements (username TEXT NOT NULL, achievement_id TEXT NOT NULL, unlocked_at INTEGER NOT NULL, xp_awarded INTEGER NOT NULL, PRIMARY KEY(username,achievement_id))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_xp_adjustments (id TEXT PRIMARY KEY, username TEXT NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec('CREATE INDEX IF NOT EXISTS cosmic_chat_xp_adjustments_user_created ON cosmic_chat_xp_adjustments(username,created_at)');
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_custom_achievements (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, xp INTEGER NOT NULL, trigger_type TEXT NOT NULL, threshold INTEGER NOT NULL, secret INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, ai_polished INTEGER NOT NULL DEFAULT 0)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_custom_achievement_progress (username TEXT NOT NULL, achievement_id TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, source_count INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY(username,achievement_id))");
      const customProgressColumns=await this.state.storage.sql.exec('PRAGMA table_info(cosmic_custom_achievement_progress)').toArray();
      if(!customProgressColumns.some(column=>column.name==='source_count'))await this.state.storage.sql.exec("ALTER TABLE cosmic_custom_achievement_progress ADD COLUMN source_count INTEGER NOT NULL DEFAULT 0");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_custom_achievement_progress_user ON cosmic_custom_achievement_progress(username,achievement_id)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_notifications (id TEXT PRIMARY KEY, username TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, href TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, read_at INTEGER)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_notifications_user_created ON cosmic_notifications(username, created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_bookmarks (username TEXT NOT NULL, message_id TEXT NOT NULL, channel TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(username,message_id))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_profile_public (username TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, display_name TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', avatar_color TEXT NOT NULL DEFAULT '#2dccff', selected_badges TEXT NOT NULL DEFAULT '[]', show_favorites INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_feature_favorites (username TEXT NOT NULL, item_id TEXT NOT NULL, item_name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'game', created_at INTEGER NOT NULL, PRIMARY KEY(username,item_id))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_spaces_workspaces (username TEXT NOT NULL, workspace_id TEXT NOT NULL, name TEXT NOT NULL, layout TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(username,workspace_id))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_spaces_workspaces_user ON cosmic_spaces_workspaces(username,updated_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_accessibility_profiles (username TEXT NOT NULL, game_id TEXT NOT NULL, value TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(username,game_id))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_sync_preferences (username TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_quiz_packs (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, questions TEXT NOT NULL, created_by TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, reviewed_by TEXT, reviewed_at INTEGER)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_quiz_packs_status_updated ON cosmic_quiz_packs(status, updated_at)");
      try { await this.state.storage.sql.exec("ALTER TABLE cosmic_quiz_packs ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'normal'"); } catch (_) {}
      try { await this.state.storage.sql.exec("ALTER TABLE cosmic_quiz_packs ADD COLUMN category TEXT NOT NULL DEFAULT 'General'"); } catch (_) {}
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_support_tickets (id TEXT PRIMARY KEY, username TEXT NOT NULL, type TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', messages TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, assigned_to TEXT)");

      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_group_members (group_id TEXT NOT NULL, username TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', status TEXT NOT NULL, invited_by TEXT NOT NULL, invited_at INTEGER NOT NULL, joined_at INTEGER, left_at INTEGER, PRIMARY KEY(group_id,username))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_group_members_user ON cosmic_chat_group_members(username,status)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_communities (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', visibility TEXT NOT NULL DEFAULT 'private', created_by TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_members (community_id TEXT NOT NULL, username TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', status TEXT NOT NULL, invited_by TEXT NOT NULL, invited_at INTEGER NOT NULL, joined_at INTEGER, PRIMARY KEY(community_id,username))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_community_members_user ON cosmic_chat_community_members(username,status)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_channels (community_id TEXT NOT NULL, channel_id TEXT NOT NULL, name TEXT NOT NULL, topic TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, permission TEXT NOT NULL DEFAULT 'general', created_at INTEGER NOT NULL, PRIMARY KEY(community_id,channel_id))");
      try { await this.state.storage.sql.exec("ALTER TABLE cosmic_chat_community_channels ADD COLUMN permission TEXT NOT NULL DEFAULT 'general'"); } catch(_) {}
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_community_channels_order ON cosmic_chat_community_channels(community_id,position)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_invites (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, invitee TEXT NOT NULL, invited_by TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_join_requests (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, requester TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, decided_at INTEGER, decided_by TEXT NOT NULL DEFAULT '')");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_community_join_requests_comm ON cosmic_chat_community_join_requests(community_id,status,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_qa (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, author TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', accepted_answer_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_community_qa_comm ON cosmic_chat_community_qa(community_id,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_qa_answers (id TEXT PRIMARY KEY, qa_id TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, upvotes INTEGER NOT NULL DEFAULT 0, accepted INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_community_qa_answers_qa ON cosmic_chat_community_qa_answers(qa_id,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_community_qa_votes (qa_id TEXT NOT NULL, answer_id TEXT NOT NULL, voter TEXT NOT NULL, PRIMARY KEY(answer_id,voter))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_community_invites_user ON cosmic_chat_community_invites(invitee,status,created_at)");
      
      // Community Events
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_community_events (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, created_by TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', start_time INTEGER NOT NULL, end_time INTEGER, time_zone TEXT NOT NULL DEFAULT 'UTC', featured_game_id TEXT, featured_game_name TEXT, room_code TEXT, attendance_limit INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_community_events_community ON cosmic_community_events(community_id,start_time)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_community_events_time ON cosmic_community_events(start_time)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_community_event_rsvps (event_id TEXT NOT NULL, username TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(event_id,username))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_community_event_rsvps_status ON cosmic_community_event_rsvps(event_id,status)");
      
      // Community Polls
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_community_polls (id TEXT PRIMARY KEY, community_id TEXT NOT NULL, created_by TEXT NOT NULL, question TEXT NOT NULL, options TEXT NOT NULL, closes_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open')");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_community_polls_community ON cosmic_community_polls(community_id,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_community_poll_votes (poll_id TEXT NOT NULL, username TEXT NOT NULL, option_index INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(poll_id,username))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_community_poll_votes_poll ON cosmic_community_poll_votes(poll_id,option_index)");
      
      // Cosmic Handoff
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_handoff (id TEXT PRIMARY KEY, username TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, type TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, read_at INTEGER)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_handoff_user ON cosmic_handoff(username,expires_at)");
      
      // Cosmic Quest Board
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_quest_board (id TEXT PRIMARY KEY, week_start INTEGER NOT NULL, objectives TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_quest_board_week ON cosmic_quest_board(week_start)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_quest_progress (username TEXT NOT NULL, quest_id TEXT NOT NULL, objective_id TEXT NOT NULL, current INTEGER NOT NULL DEFAULT 0, completed INTEGER NOT NULL DEFAULT 0, completed_at INTEGER, week_start INTEGER NOT NULL, PRIMARY KEY(username,quest_id,objective_id))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_quest_progress_user_week ON cosmic_quest_progress(username,week_start)");
      
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_voice_calls (id TEXT PRIMARY KEY, caller TEXT NOT NULL, callee TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_voice_calls_people ON cosmic_voice_calls(caller,callee,status,expires_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_voice_signals (id TEXT PRIMARY KEY, call_id TEXT NOT NULL, sender TEXT NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_voice_signals_call ON cosmic_voice_signals(call_id,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_learning_paths (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, difficulty TEXT NOT NULL, created_by TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_learning_paths_status ON cosmic_learning_paths(status,updated_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_learning_path_steps (id TEXT PRIMARY KEY, path_id TEXT NOT NULL, position INTEGER NOT NULL, step_type TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', reference_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_learning_path_steps_order ON cosmic_learning_path_steps(path_id,position)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_learning_enrollments (path_id TEXT NOT NULL, username TEXT NOT NULL, started_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, completed_at INTEGER, PRIMARY KEY(path_id,username))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_learning_progress (path_id TEXT NOT NULL, step_id TEXT NOT NULL, username TEXT NOT NULL, status TEXT NOT NULL, completed_at INTEGER, proof TEXT NOT NULL DEFAULT '', PRIMARY KEY(path_id,step_id,username))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_learning_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, path_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_learning_groups_path ON cosmic_learning_groups(path_id,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_learning_group_members (group_id TEXT NOT NULL, username TEXT NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY(group_id,username))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_learning_group_members_user ON cosmic_learning_group_members(username)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_spaces_workspace_shares (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, owner_username TEXT NOT NULL, recipient_username TEXT NOT NULL, name TEXT NOT NULL, layout TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_spaces_shares_recipient ON cosmic_spaces_workspace_shares(recipient_username,status,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_game_guide_collaborators (guide_id TEXT NOT NULL, owner_username TEXT NOT NULL, collaborator_username TEXT NOT NULL, status TEXT NOT NULL, invited_at INTEGER NOT NULL, accepted_at INTEGER, PRIMARY KEY(guide_id,collaborator_username))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_game_guide_collaborators_user ON cosmic_game_guide_collaborators(collaborator_username,status)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_quiz_attempts (id TEXT PRIMARY KEY, pack_id TEXT NOT NULL, username TEXT NOT NULL, question_order TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '{}', score INTEGER, total INTEGER NOT NULL, started_at INTEGER NOT NULL, completed_at INTEGER, time_limit_seconds INTEGER NOT NULL DEFAULT 0)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_quiz_attempts_user ON cosmic_quiz_attempts(username,started_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_game_guides (id TEXT PRIMARY KEY, username TEXT NOT NULL, game_key TEXT NOT NULL, game_name TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, spoiler INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft', revision INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, reviewed_at INTEGER, reviewer TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '')");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_game_guides_game_status ON cosmic_game_guides(game_key,status,updated_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_game_guide_revisions (guide_id TEXT NOT NULL, revision INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, spoiler INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY(guide_id,revision))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_game_guide_reports (guide_id TEXT NOT NULL, username TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(guide_id,username))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_site_ban_appeals (id TEXT PRIMARY KEY, username TEXT NOT NULL, ban_created_at INTEGER NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewer TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, reviewed_at INTEGER, UNIQUE(username,ban_created_at))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_site_ban_appeals_status ON cosmic_site_ban_appeals(status,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_push_subscriptions (id TEXT PRIMARY KEY, username TEXT NOT NULL, endpoint TEXT NOT NULL UNIQUE, subscription TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_push_subscriptions_user ON cosmic_push_subscriptions(username)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_push_preferences (username TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_support_tickets_user_updated ON cosmic_support_tickets(username, updated_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_youtube_playlists (id TEXT PRIMARY KEY, username TEXT NOT NULL, title TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_youtube_items (username TEXT NOT NULL, video_id TEXT NOT NULL, title TEXT NOT NULL, channel TEXT NOT NULL DEFAULT '', url TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'watchlist', playlist_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, position INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(username, video_id, kind, playlist_id))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_youtube_items_user_kind ON cosmic_youtube_items(username, kind, created_at)");
      for(const [column,definition] of [['playback_seconds','REAL NOT NULL DEFAULT 0'],['duration_seconds','REAL NOT NULL DEFAULT 0'],['completed_at','INTEGER']]){
        try{await this.state.storage.sql.exec('ALTER TABLE cosmic_youtube_items ADD COLUMN '+column+' '+definition)}catch(_){}
      }
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_youtube_comments (id TEXT PRIMARY KEY, video_id TEXT NOT NULL, username TEXT NOT NULL, parent_id TEXT NOT NULL DEFAULT '', content TEXT NOT NULL, created_at INTEGER NOT NULL, edited_at INTEGER, deleted_at INTEGER, pinned INTEGER NOT NULL DEFAULT 0)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_youtube_comments_video ON cosmic_youtube_comments(video_id,created_at,id)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_youtube_comment_reports (comment_id TEXT NOT NULL, reporter TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, handled_by TEXT NOT NULL DEFAULT '', handled_at INTEGER, PRIMARY KEY(comment_id,reporter))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_youtube_comment_reports_status ON cosmic_youtube_comment_reports(status,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_youtube_comment_reactions (comment_id TEXT NOT NULL, username TEXT NOT NULL, emoji TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(comment_id,username,emoji))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_social_preferences (username TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_social_activity (id TEXT PRIMARY KEY, username TEXT NOT NULL, event_type TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_social_activity_user_time ON cosmic_social_activity(username,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_social_hidden_items (username TEXT NOT NULL, activity_id TEXT NOT NULL, hidden_at INTEGER NOT NULL, PRIMARY KEY(username,activity_id))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_social_hidden_user ON cosmic_social_hidden_items(username,hidden_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_quiz_challenges (id TEXT PRIMARY KEY, pack_id TEXT NOT NULL, challenger TEXT NOT NULL, opponent TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', question_order TEXT NOT NULL, challenger_answers TEXT, opponent_answers TEXT, challenger_score INTEGER, opponent_score INTEGER, created_at INTEGER NOT NULL, accepted_at INTEGER, completed_at INTEGER)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_quiz_challenges_people ON cosmic_quiz_challenges(challenger,opponent,status,created_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_extension_install_metrics (extension_id TEXT NOT NULL, installer_hash TEXT NOT NULL, installed_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, version TEXT NOT NULL DEFAULT '', PRIMARY KEY(extension_id,installer_hash))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_extension_install_metrics_seen ON cosmic_extension_install_metrics(extension_id,last_seen_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_feature_flags (flag_key TEXT PRIMARY KEY, enabled INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_mail_accounts (address TEXT PRIMARY KEY, mailbox_secret_hash TEXT NOT NULL, display_name TEXT NOT NULL DEFAULT '', owner_username TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_mail_messages (id TEXT PRIMARY KEY, owner_address TEXT NOT NULL, folder TEXT NOT NULL DEFAULT 'inbox', thread_id TEXT NOT NULL, from_address TEXT NOT NULL, from_name TEXT NOT NULL DEFAULT '', to_addresses TEXT NOT NULL DEFAULT '[]', cc_addresses TEXT NOT NULL DEFAULT '[]', bcc_addresses TEXT NOT NULL DEFAULT '[]', subject TEXT NOT NULL DEFAULT '', text_body TEXT NOT NULL DEFAULT '', html_body TEXT NOT NULL DEFAULT '', attachments TEXT NOT NULL DEFAULT '[]', is_read INTEGER NOT NULL DEFAULT 0, is_starred INTEGER NOT NULL DEFAULT 0, external_status TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_mail_agentmail_quota (day TEXT PRIMARY KEY, recipients INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_mail_messages_owner_folder ON cosmic_mail_messages(owner_address, folder, created_at)");
      // Do not silently swallow a failed credential-column migration: signup
      // approval and login both require these two columns.
      let accountColumns=await this.state.storage.sql.exec('PRAGMA table_info(accounts)').toArray();
      if(!accountColumns.some(column=>column.name==='password_salt')){
        await this.state.storage.sql.exec('ALTER TABLE accounts ADD COLUMN password_salt TEXT');
      }
      accountColumns=await this.state.storage.sql.exec('PRAGMA table_info(accounts)').toArray();
      if(!accountColumns.some(column=>column.name==='password_hash')){
        await this.state.storage.sql.exec('ALTER TABLE accounts ADD COLUMN password_hash TEXT');
      }
      accountColumns=await this.state.storage.sql.exec('PRAGMA table_info(accounts)').toArray();
      if(!accountColumns.some(column=>column.name==='password_salt')||!accountColumns.some(column=>column.name==='password_hash')){
        throw new Error('Cosmic account credential schema migration failed.');
      }
      await this.state.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS site_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS community_submissions (id TEXT PRIMARY KEY, username TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, source_url TEXT NOT NULL, url_key TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, reviewed_at INTEGER, reviewer TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '')"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS community_submissions_status_created ON community_submissions(status, created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS community_submissions_owner_created ON community_submissions(username, created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS community_reviews (game_key TEXT NOT NULL, username TEXT NOT NULL, game_name TEXT NOT NULL, rating INTEGER NOT NULL, result TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, reviewed_at INTEGER, reviewer TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '', PRIMARY KEY(game_key, username))"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS community_reviews_status_created ON community_reviews(status, created_at)"
      );
      this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS community_report_receipts (username TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(username, id))"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS source_lockfiles (id TEXT PRIMARY KEY, username TEXT NOT NULL, label TEXT NOT NULL, status TEXT NOT NULL, value TEXT NOT NULL, parent_id TEXT, created_at INTEGER NOT NULL, reviewed_at INTEGER, reviewer TEXT NOT NULL DEFAULT '', review_note TEXT NOT NULL DEFAULT '')"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS source_lockfiles_owner_created ON source_lockfiles(username, created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS api_rate_limits (bucket TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_messages (id TEXT PRIMARY KEY, channel TEXT NOT NULL, username TEXT NOT NULL, recipient TEXT NOT NULL DEFAULT '', content TEXT NOT NULL, created_at INTEGER NOT NULL, edited_at INTEGER, deleted_at INTEGER, pinned INTEGER NOT NULL DEFAULT 0, reply_to TEXT NOT NULL DEFAULT '', is_system INTEGER NOT NULL DEFAULT 0, attachment TEXT)"
      );
      const chatMessageColumns=await this.state.storage.sql.exec('PRAGMA table_info(cosmic_chat_messages)').toArray();
      if(!chatMessageColumns.some(column=>column.name==='attachment')){
        await this.state.storage.sql.exec('ALTER TABLE cosmic_chat_messages ADD COLUMN attachment TEXT');
      }
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS cosmic_chat_channel_created ON cosmic_chat_messages(channel, created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS cosmic_chat_dm_pair ON cosmic_chat_messages(username, recipient, created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_roles (username TEXT PRIMARY KEY, role TEXT NOT NULL, expires_at INTEGER, assigned_by TEXT NOT NULL, updated_at INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_profiles (username TEXT PRIMARY KEY, display_name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', avatar_data TEXT NOT NULL DEFAULT '', name_color TEXT NOT NULL DEFAULT '#c52ac5', title TEXT NOT NULL DEFAULT '', theme TEXT NOT NULL DEFAULT 'light', font_family TEXT NOT NULL DEFAULT 'system', message_size TEXT NOT NULL DEFAULT 'medium', dm_policy TEXT NOT NULL DEFAULT 'everyone', friend_policy TEXT NOT NULL DEFAULT 'everyone', xp INTEGER NOT NULL DEFAULT 0, messages_sent INTEGER NOT NULL DEFAULT 0, streak_days INTEGER NOT NULL DEFAULT 0, last_message_day TEXT NOT NULL DEFAULT '', streak_claim_day TEXT NOT NULL DEFAULT '', profile_views INTEGER NOT NULL DEFAULT 0, joined_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)");
      const chatProfileColumns=await this.state.storage.sql.exec('PRAGMA table_info(cosmic_chat_profiles)').toArray();
      if(!chatProfileColumns.some(column=>column.name==='streak_claim_day'))await this.state.storage.sql.exec("ALTER TABLE cosmic_chat_profiles ADD COLUMN streak_claim_day TEXT NOT NULL DEFAULT ''");
      if(!chatProfileColumns.some(column=>column.name==='presence_settings'))await this.state.storage.sql.exec("ALTER TABLE cosmic_chat_profiles ADD COLUMN presence_settings TEXT NOT NULL DEFAULT '{}'");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_nicknames (owner_username TEXT NOT NULL, target_username TEXT NOT NULL, nickname TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(owner_username,target_username))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_friends (user_a TEXT NOT NULL, user_b TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_a,user_b))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_friend_requests (sender TEXT NOT NULL, recipient TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(sender,recipient))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_profile_likes (username TEXT NOT NULL, liked_username TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(username,liked_username))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_role_suspensions (username TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, suspended_by TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_site_bans (username TEXT PRIMARY KEY, banned_by TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_ip_bans (visitor_key TEXT PRIMARY KEY, username TEXT NOT NULL, banned_by TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_visitor_sessions (username TEXT NOT NULL, visitor_key TEXT NOT NULL, last_seen_at INTEGER NOT NULL, PRIMARY KEY(username,visitor_key))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_device_sessions (username TEXT NOT NULL, device_key TEXT NOT NULL, last_seen_at INTEGER NOT NULL, PRIMARY KEY(username,device_key))");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_device_sessions_key ON cosmic_chat_device_sessions(device_key,last_seen_at)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_device_login_requests (id TEXT PRIMARY KEY, request_token_hash TEXT NOT NULL, username TEXT NOT NULL, device_key TEXT NOT NULL, ip_address TEXT NOT NULL DEFAULT '', user_agent TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, reviewed_at INTEGER, reviewed_by TEXT NOT NULL DEFAULT '')");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_device_login_requests_status_created ON cosmic_device_login_requests(status,created_at)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_device_login_requests_account_device ON cosmic_device_login_requests(username,device_key,status)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_device_bans (device_key TEXT PRIMARY KEY, username TEXT NOT NULL, banned_by TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_backup_codes (username TEXT NOT NULL, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER, PRIMARY KEY(username,code_hash))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_mention_reads (username TEXT NOT NULL, message_id TEXT NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY(username,message_id))");
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_badges (username TEXT NOT NULL, badge_id TEXT NOT NULL, awarded_by TEXT NOT NULL, awarded_at INTEGER NOT NULL, PRIMARY KEY(username, badge_id))"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_reactions (message_id TEXT NOT NULL, username TEXT NOT NULL, emoji TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(message_id, username, emoji))"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_warnings (id TEXT PRIMARY KEY, username TEXT NOT NULL, moderator TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS cosmic_chat_warnings_user ON cosmic_chat_warnings(username, created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_bans (username TEXT PRIMARY KEY, banned_by TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_mutes (username TEXT PRIMARY KEY, muted_by TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)"
      );
      
      // Player Showcase
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_player_showcase (username TEXT PRIMARY KEY, featured_games TEXT NOT NULL DEFAULT '[]', featured_badges TEXT NOT NULL DEFAULT '[]', featured_guides TEXT NOT NULL DEFAULT '[]', featured_communities TEXT NOT NULL DEFAULT '[]', introduction TEXT NOT NULL DEFAULT '', preferred_categories TEXT NOT NULL DEFAULT '', visibility_favorites INTEGER NOT NULL DEFAULT 0, visibility_badges INTEGER NOT NULL DEFAULT 0, visibility_guides INTEGER NOT NULL DEFAULT 0, visibility_communities INTEGER NOT NULL DEFAULT 0, visibility_intro INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)"
      );
      
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_mod_log (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, details TEXT NOT NULL DEFAULT '')"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS cosmic_chat_modlog_created ON cosmic_chat_mod_log(created_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_presence (username TEXT PRIMARY KEY, last_seen_at INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_blocks (username TEXT NOT NULL, blocked_username TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(username, blocked_username))"
      );
      // Live Presence: stores current game status for friends
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_friend_presence (username TEXT PRIMARY KEY, game_id TEXT NOT NULL, game_name TEXT NOT NULL, room_code TEXT, last_heartbeat INTEGER NOT NULL, expires_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS cosmic_friend_presence_expires ON cosmic_friend_presence(expires_at)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
      );
      await this.state.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS cosmic_chat_reports (id TEXT PRIMARY KEY, reporter TEXT NOT NULL, message_id TEXT NOT NULL, message_author TEXT NOT NULL, channel TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', handled_by TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, handled_at INTEGER)"
      );
      await this.state.storage.sql.exec(
        "CREATE INDEX IF NOT EXISTS cosmic_chat_reports_status_created ON cosmic_chat_reports(status, created_at)"
      );
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_feature_migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_feature_visits (username TEXT NOT NULL, visit_date TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(username,visit_date))");
      await this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS cosmic_chat_ws_tickets (ticket_hash TEXT PRIMARY KEY, username TEXT NOT NULL, session_id TEXT NOT NULL DEFAULT '', expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)");
      await this.state.storage.sql.exec("CREATE INDEX IF NOT EXISTS cosmic_chat_ws_tickets_expiry ON cosmic_chat_ws_tickets(expires_at)");
      const customAchievementMigration=await this.state.storage.sql.exec("SELECT id FROM cosmic_feature_migrations WHERE id='custom-achievement-earned-progress-v2'").toArray()[0];
      if(!customAchievementMigration){
        const customRows=await this.state.storage.sql.exec("SELECT id,title,description,xp,trigger_type,threshold,secret,created_by,created_at,ai_polished FROM cosmic_custom_achievements").toArray();
        const groups=new Map();
        for(const row of customRows){
          const key=cosmicAchievementTitleKey(row.title);
          if(!key)continue;
          if(!groups.has(key))groups.set(key,[]);
          groups.get(key).push(row);
        }
        for(const [key,rows] of groups){
          rows.sort((a,b)=>(Number(a.created_at)||0)-(Number(b.created_at)||0)||String(a.id).localeCompare(String(b.id)));
          const keep=rows[0];
          if(key==='becoming a mod'){
            // The old custom version could be tied to unrelated lifetime counters.
            // Clear those false unlocks, keep one definition, and make the award
            // depend only on a real Mod-role assignment (or an existing Mod role).
            for(const row of rows){
              await this.state.storage.sql.exec('DELETE FROM cosmic_user_achievements WHERE achievement_id=?',row.id);
              await this.state.storage.sql.exec('DELETE FROM cosmic_custom_achievement_progress WHERE achievement_id=?',row.id);
            }
            await this.state.storage.sql.exec(
              "UPDATE cosmic_custom_achievements SET trigger_type='moderator_role',threshold=1,description='Become a Cosmic Chat moderator.' WHERE id=?",
              keep.id
            );
            // Preserve legitimate existing Mod awards for this migrated legacy
            // definition only. New moderator-role definitions always start at 0.
            await this.state.storage.sql.exec(
              "INSERT OR IGNORE INTO cosmic_custom_achievement_progress (username,achievement_id,count,updated_at) SELECT username,?,1,? FROM cosmic_chat_roles WHERE role='mod'",
              keep.id,Date.now()
            );
          }
          for(const duplicate of rows.slice(1)){
            if(key!=='becoming a mod'){
              await this.state.storage.sql.exec(
                'INSERT OR IGNORE INTO cosmic_user_achievements (username,achievement_id,unlocked_at,xp_awarded) SELECT username,?,?,xp_awarded FROM cosmic_user_achievements WHERE achievement_id=?',
                keep.id,Date.now(),duplicate.id
              );
              await this.state.storage.sql.exec(
                'INSERT INTO cosmic_custom_achievement_progress (username,achievement_id,count,updated_at) SELECT username,?,MAX(count),MAX(updated_at) FROM cosmic_custom_achievement_progress WHERE achievement_id=? GROUP BY username ON CONFLICT(username,achievement_id) DO UPDATE SET count=MAX(cosmic_custom_achievement_progress.count,excluded.count),updated_at=MAX(cosmic_custom_achievement_progress.updated_at,excluded.updated_at)',
                keep.id,duplicate.id
              );
            }
            await this.state.storage.sql.exec('DELETE FROM cosmic_user_achievements WHERE achievement_id=?',duplicate.id);
            await this.state.storage.sql.exec('DELETE FROM cosmic_custom_achievement_progress WHERE achievement_id=?',duplicate.id);
            await this.state.storage.sql.exec('DELETE FROM cosmic_custom_achievements WHERE id=?',duplicate.id);
          }
        }
        await this.state.storage.sql.exec("INSERT INTO cosmic_feature_migrations (id,applied_at) VALUES ('custom-achievement-earned-progress-v2',?)",Date.now());
      }
      const sourceCountMigration=await this.state.storage.sql.exec("SELECT id FROM cosmic_feature_migrations WHERE id='custom-achievement-source-count-v1'").toArray()[0];
      if(!sourceCountMigration){
        // Freeze each existing custom definition's absolute-counter baseline at
        // migration time. This avoids granting historical favorites/bookmarks.
        const definitions=cosmicUniqueCustomAchievements(await this.state.storage.sql.exec('SELECT id,title,trigger_type,created_at FROM cosmic_custom_achievements').toArray());
        for(const definition of definitions){
          await this.state.storage.sql.exec(
            'INSERT INTO cosmic_custom_achievement_progress (username,achievement_id,count,source_count,updated_at) SELECT username,?,0,count,? FROM cosmic_user_counters WHERE event=? ON CONFLICT(username,achievement_id) DO UPDATE SET source_count=MAX(cosmic_custom_achievement_progress.source_count,excluded.source_count),updated_at=excluded.updated_at',
            definition.id,Date.now(),definition.trigger_type
          );
        }
        await this.state.storage.sql.exec("INSERT INTO cosmic_feature_migrations (id,applied_at) VALUES ('custom-achievement-source-count-v1',?)",Date.now());
      }
      const chatXpMigration=await this.state.storage.sql.exec("SELECT id FROM cosmic_feature_migrations WHERE id='general-only-chat-xp-v1'").toArray()[0];
      if(!chatXpMigration){
        const migratedAt=Date.now();
        // Rebuild legacy chat XP and message-achievement progress from #general only.
        // The message log is the source of truth; sent-message totals and streaks stay intact.
        await this.state.storage.sql.exec(
          "INSERT INTO cosmic_user_counters (username,event,count,updated_at) SELECT username,'chat_message',COUNT(*),? FROM cosmic_chat_messages WHERE channel='general' AND is_system=0 GROUP BY username ON CONFLICT(username,event) DO UPDATE SET count=excluded.count,updated_at=excluded.updated_at",
          migratedAt
        );
        await this.state.storage.sql.exec(
          "UPDATE cosmic_user_counters SET count=COALESCE((SELECT COUNT(*) FROM cosmic_chat_messages m WHERE m.username=cosmic_user_counters.username AND m.channel='general' AND m.is_system=0),0),updated_at=? WHERE event='chat_message'",
          migratedAt
        );
        await this.state.storage.sql.exec(
          "UPDATE cosmic_chat_profiles SET xp=(SELECT COUNT(*) FROM cosmic_chat_messages m WHERE m.username=cosmic_chat_profiles.username AND m.channel='general' AND m.is_system=0),updated_at=?",
          migratedAt
        );
        const dmAchievementIds=COSMIC_ACHIEVEMENTS.filter(item=>item.trigger_type==='dm_message').map(item=>item.id);
        if(dmAchievementIds.length){
          await this.state.storage.sql.exec(
            "UPDATE cosmic_user_achievements SET xp_awarded=0 WHERE achievement_id IN ("+dmAchievementIds.map(()=>'?').join(',')+")",
            ...dmAchievementIds
          );
        }
        await this.state.storage.sql.exec(
          "UPDATE cosmic_user_achievements SET xp_awarded=0 WHERE achievement_id IN (SELECT id FROM cosmic_custom_achievements WHERE trigger_type='dm_message')"
        );
        for(const achievement of COSMIC_ACHIEVEMENTS.filter(item=>item.trigger_type==='chat_message')){
          await this.state.storage.sql.exec(
            "UPDATE cosmic_user_achievements SET xp_awarded=0 WHERE achievement_id=? AND username IN (SELECT username FROM cosmic_user_counters WHERE event='chat_message' AND count<?)",
            achievement.id,Math.max(1,Number(achievement.threshold)||1)
          );
        }
        const customChatAchievements=await this.state.storage.sql.exec("SELECT id,threshold FROM cosmic_custom_achievements WHERE trigger_type='chat_message'").toArray();
        for(const achievement of customChatAchievements){
          await this.state.storage.sql.exec(
            "UPDATE cosmic_user_achievements SET xp_awarded=0 WHERE achievement_id=? AND username IN (SELECT username FROM cosmic_user_counters WHERE event='chat_message' AND count<?)",
            achievement.id,Math.max(1,Number(achievement.threshold)||1)
          );
        }
        await this.state.storage.sql.exec("INSERT INTO cosmic_feature_migrations (id,applied_at) VALUES ('general-only-chat-xp-v1',?)",migratedAt);
      }
      // Automatic Mail replication is explicitly opt-in until its Supabase
      // migration and the full recovery procedure have been verified.
      if (mailAutoBackupEnabled(this.env)) {
        try { await this.initializeMailAutoBackup(); }
        catch (_) { console.error('Cosmic Mail automatic backup initialization failed.'); }
      }
      if (cloudAutoBackupEnabled(this.env)) {
        try { await this.initializeCloudAutoBackup(); }
        catch (_) { console.error('Cosmic Cloud automatic backup initialization failed.'); }
      }
      try { await this.state.storage.delete('cosmic_startup_error'); } catch (_) {}
      } catch (startupError) {
        console.error('Cosmic registry startup failed (continuing with existing schema):', String((startupError && startupError.stack) || startupError));
        try {
          await this.state.storage.put('cosmic_startup_error', JSON.stringify({
            message: String((startupError && startupError.message) || startupError),
            stack: String((startupError && startupError.stack) || '').slice(0, 2000),
            at: Date.now()
          }));
        } catch (_) {}
      }
    });
  }

  json(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  async passwordHash(password, salt) {
    // Cloudflare Workers caps PBKDF2 at 100,000 iterations. Keep this in
    // lockstep with the browser-side account gate and Hub password hashing.
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},key,256);
    return Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('');
  }

  async hashSessionToken(token) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
    return Array.from(digest).map(x=>x.toString(16).padStart(2,'0')).join('');
  }

  async createAccountSession(usernameKey, token, request, label='Web browser') {
    const id = crypto.randomUUID();
    const now = Date.now();
    const userAgent = String(request?.headers?.get('User-Agent') || '').slice(0,240);
    await this.state.storage.sql.exec(
      'INSERT INTO account_sessions (id, username, token_hash, device_label, user_agent, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
      id, usernameKey, await this.hashSessionToken(token), String(label).slice(0,80), userAgent, now, now
    );
    return {id, device_label:String(label).slice(0,80), user_agent:userAgent, created_at:now, last_seen_at:now, revoked_at:null};
  }

  async cosmicDeviceKeys(request) {
    const ids=cosmicDeviceIdsFromRequest(request);
    const keys=[];
    for(const id of ids){
      const key=await this.hashSessionToken('cosmic-device:'+id);
      if(!keys.includes(key))keys.push(key);
    }
    return keys;
  }
  async cosmicDeviceKey(request) {
    const keys=await this.cosmicDeviceKeys(request);
    return keys[0]||'';
  }
  async rememberCosmicDevice(username,deviceKey,now=Date.now()) {
    if(!deviceKey)return;
    await this.state.storage.sql.exec(
      'INSERT INTO cosmic_chat_device_sessions(username,device_key,last_seen_at) VALUES (?,?,?) ON CONFLICT(username,device_key) DO UPDATE SET last_seen_at=excluded.last_seen_at WHERE cosmic_chat_device_sessions.last_seen_at <= excluded.last_seen_at - 300000',
      username,deviceKey,now
    );
  }
  async cosmicSiteBanForUsername(username,request=null) {
    const key=cosmicUsernameKey(username);
    if(!isValidCosmicUsername(key))return null;
    const current=await this.state.storage.sql.exec('SELECT reason,banned_by,created_at FROM cosmic_chat_site_bans WHERE username=?',key).toArray()[0]||null;
    // /ban originally wrote only cosmic_chat_bans. Promote those existing
    // records the first time the account is checked so old bans become
    // site-wide bans too, without requiring moderators to re-issue them.
    const legacy=current?null:(await this.state.storage.sql.exec('SELECT reason,banned_by,created_at FROM cosmic_chat_bans WHERE username=?',key).toArray()[0]||null);
    const ban=current||legacy;
    if(!ban)return null;
    const reason=String(ban.reason||'No reason supplied.').slice(0,500);
    const bannedBy=String(ban.banned_by||'Cosmic moderation').slice(0,80);
    const bannedAt=Number(ban.created_at)||Date.now();
    if(legacy){
      await this.state.storage.sql.exec(
        'INSERT OR IGNORE INTO cosmic_chat_site_bans(username,banned_by,reason,created_at) VALUES (?,?,?,?)',
        key,bannedBy,reason,bannedAt
      );
      await this.state.storage.sql.exec('UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL',Date.now(),key);

      // Carry forward previously observed exclusive browser profiles and
      // network identifiers. Never block a key known to be shared by another
      // Cosmic account.
      const visited=await this.state.storage.sql.exec('SELECT visitor_key FROM cosmic_chat_visitor_sessions WHERE username=?',key).toArray();
      for(const item of visited){
        const shared=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_visitor_sessions WHERE visitor_key=? AND username<>? LIMIT 1',item.visitor_key,key).toArray()[0];
        if(!shared)await this.state.storage.sql.exec(
          'INSERT OR IGNORE INTO cosmic_chat_ip_bans(visitor_key,username,banned_by,reason,created_at) VALUES (?,?,?,?,?)',
          item.visitor_key,key,bannedBy,reason,bannedAt
        );
      }
      const devices=await this.state.storage.sql.exec('SELECT device_key FROM cosmic_chat_device_sessions WHERE username=?',key).toArray();
      for(const item of devices){
        const shared=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_device_sessions WHERE device_key=? AND username<>? LIMIT 1',item.device_key,key).toArray()[0];
        if(!shared)await this.state.storage.sql.exec(
          'INSERT OR IGNORE INTO cosmic_chat_device_bans(device_key,username,banned_by,reason,created_at) VALUES (?,?,?,?,?)',
          item.device_key,key,bannedBy,reason,bannedAt
        );
      }
    }
    // Also record the browser/network that is making this very check. This
    // covers members who use a new browser profile after the original ban.
    // A key shared with another account is deliberately left alone.
    if(request){
      for(const deviceKey of await this.cosmicDeviceKeys(request)){
        const shared=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_device_sessions WHERE device_key=? AND username<>? LIMIT 1',deviceKey,key).toArray()[0];
        if(!shared)await this.state.storage.sql.exec(
          'INSERT OR IGNORE INTO cosmic_chat_device_bans(device_key,username,banned_by,reason,created_at) VALUES (?,?,?,?,?)',
          deviceKey,key,bannedBy,reason,bannedAt
        );
      }
      const ip=String(request.headers.get('CF-Connecting-IP')||'').trim();
      if(ip){
        const visitorKey=await this.hashSessionToken('cosmic-ip:'+ip);
        const shared=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_visitor_sessions WHERE visitor_key=? AND username<>? LIMIT 1',visitorKey,key).toArray()[0];
        if(!shared)await this.state.storage.sql.exec(
          'INSERT OR IGNORE INTO cosmic_chat_ip_bans(visitor_key,username,banned_by,reason,created_at) VALUES (?,?,?,?,?)',
          visitorKey,key,bannedBy,reason,bannedAt
        );
      }
    }
    return {reason,banned_by:bannedBy,created_at:bannedAt};
  }
  async accountForToken(username, token, request=null) {
    const key = cosmicUsernameKey(username);
    if (!isValidCosmicUsername(key) || !token) return null;
    if(await this.cosmicSiteBanForUsername(key,request))return null;
    const deviceKeys=await this.cosmicDeviceKeys(request);
    for(const deviceKey of deviceKeys){
      if(await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_device_bans WHERE device_key=?',deviceKey).toArray()[0])return null;
    }
    const ip=String(request?.headers?.get('CF-Connecting-IP')||'').trim();
    const visitorKey=ip?await this.hashSessionToken('cosmic-ip:'+ip):'';
    if(visitorKey&&await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_ip_bans WHERE visitor_key=?',visitorKey).toArray()[0])return null;
    const account=await this.state.storage.sql.exec('SELECT username,account_token,password_salt,password_hash,created_at FROM accounts WHERE username=?',key).toArray()[0];
    if(!account)return null;
    const hash=await this.hashSessionToken(token);
    let session=await this.state.storage.sql.exec('SELECT id,username,device_label,user_agent,created_at,last_seen_at,revoked_at FROM account_sessions WHERE username=? AND token_hash=?',key,hash).toArray()[0];
    if(session?.revoked_at)return null;
    if(!session){
      if(account.account_token!==token)return null;
      session=await this.createAccountSession(key,token,request,'Migrated Cosmic session');
    }else{
      const now=Date.now();
      // Authentication and revocation are checked on every request; only the
      // informational last-seen write is coalesced to conserve SQL writes.
      if(now-(Number(session.last_seen_at)||0)>=300000){
        await this.state.storage.sql.exec('UPDATE account_sessions SET last_seen_at=? WHERE id=?',now,session.id);
        session.last_seen_at=now;
      }
    }
    const now=Date.now();
    if(visitorKey)await this.state.storage.sql.exec('INSERT INTO cosmic_chat_visitor_sessions(username,visitor_key,last_seen_at) VALUES (?,?,?) ON CONFLICT(username,visitor_key) DO UPDATE SET last_seen_at=excluded.last_seen_at WHERE cosmic_chat_visitor_sessions.last_seen_at <= excluded.last_seen_at - 300000',key,visitorKey,now);
    for(const deviceKey of deviceKeys)await this.rememberCosmicDevice(key,deviceKey,now);
    return {key,account,session};
  }  async reserve(username, password='', preferredName='', privateNamePrompted=false, requestMessage='', deviceKey='') {
    const normalized=normalizeCosmicUsername(username),key=cosmicUsernameKey(normalized);
    if(key===COSMIC_TEST_ACCOUNT)return this.json({ok:false,error:'username-reserved'},409);
    const privateName=normalizeCosmicPrivateName(preferredName);
    const message=typeof requestMessage==='string'?requestMessage.normalize('NFC').trim():'';
    if(!isValidCosmicUsername(normalized))return this.json({ok:false,error:'invalid-username'},400);
    if(typeof password!=='string'||!password)return this.json({ok:false,error:'missing-fields'},400);
    if(password.length>256)return this.json({ok:false,error:'invalid-password'},400);
    if(privateName===null)return this.json({ok:false,error:'invalid-private-name'},400);
    if(Array.from(message).length>280||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(message))return this.json({ok:false,error:'invalid-request-message'},400);
    const findAccount=()=>this.state.storage.sql.exec('SELECT username FROM accounts WHERE username=? COLLATE NOCASE',key).toArray()[0]||null;
    const findPending=()=>this.state.storage.sql.exec("SELECT id FROM cosmic_account_requests WHERE username=? AND status IN ('pending','approving')",key).toArray()[0]||null;
    try{
      if(findAccount())return this.json({ok:false,error:'taken'},409);
      if(findPending())return this.json({ok:false,error:'request-pending'},409);
    }
    catch(error){console.error('Cosmic account request lookup failed:',String(error?.name||'Error'));return this.json({ok:false,error:'account-storage-read-unavailable'},503);}
    const now=Date.now(),salt=crypto.randomUUID(),requestId=crypto.randomUUID(),requestToken=crypto.randomUUID();
    const safeDeviceKey=typeof deviceKey==='string'&&/^[a-f0-9]{64}$/i.test(deviceKey)?deviceKey.toLowerCase():'';
    let passwordHash,requestTokenHash;
    try{passwordHash=await this.passwordHash(password,salt);requestTokenHash=await this.hashSessionToken(requestToken);}
    catch(error){console.error('Cosmic account request credential hashing failed:',String(error?.name||'Error'));return this.json({ok:false,error:'account-crypto-unavailable'},503);}
    try{
      if(findAccount())return this.json({ok:false,error:'taken'},409);
      if(findPending())return this.json({ok:false,error:'request-pending'},409);
      this.state.storage.sql.exec("INSERT INTO cosmic_account_requests (id,request_token_hash,username,password_salt,password_hash,preferred_name,private_name_prompted,request_message,status,created_at,device_key) VALUES (?,?,?,?,?,?,?,?,?,?,?)",requestId,requestTokenHash,key,salt,passwordHash,privateName,privateNamePrompted?1:0,message,'pending',now,safeDeviceKey);
    }catch(error){try{this.state.storage.sql.exec('DELETE FROM cosmic_account_requests WHERE id=?',requestId);}catch(_){}console.error('Cosmic account request could not be saved:',String(error?.name||'Error'));return this.json({ok:false,error:'account-storage-write-unavailable'},503);}
    // The request is already durably pending. A notification outage must not
    // delete or reject an otherwise valid signup; the owner queue also reads
    // the pending request directly from Cosmic Cloud.
    try{
      await this.featureNotify('thedevilangel','account_signup_request','New Cosmic account request','@'+normalized+' requested permission to create a Cosmic account.','cosmic-features.html#notifications',{request_id:requestId,username:normalized,request_message:message,request_created_at:now});
    }catch(error){console.warn('Cosmic account request was saved, but its owner notification could not be sent:',String(error?.name||'Error'));}
    return this.json({ok:true,pending:true,request_id:requestId,request_token:requestToken,username:normalized});
  }

  async accountLogin(request) {
    let body; try { body=await request.json(); } catch { return this.json({ok:false,error:'invalid-json'},400); }
    const username=normalizeCosmicUsername(body?.username),password=typeof body?.password==='string'?body.password:'';
    const backupCode=typeof body?.backup_code==='string'?body.backup_code.replace(/[^a-f0-9]/gi,'').toLowerCase():'';
    if(!isValidCosmicUsername(username)||(!password&&!backupCode))return this.json({ok:false,error:'missing-fields'},400);
    const key=cosmicUsernameKey(username),siteBan=await this.cosmicSiteBanForUsername(key,request);
    if(siteBan)return this.json({ok:false,error:'site-banned',reason:siteBan.reason,banned_by:siteBan.banned_by,created_at:Number(siteBan.created_at)||0},403);
    const deviceKeys=await this.cosmicDeviceKeys(request);
    const deviceKey=deviceKeys[0]||'';
    if(!deviceKey)return this.json({ok:false,error:'device-id-required'},428);
    for(const candidateKey of deviceKeys){
      const deviceBan=await this.state.storage.sql.exec('SELECT reason,banned_by FROM cosmic_chat_device_bans WHERE device_key=?',candidateKey).toArray()[0];
      if(deviceBan)return this.json({ok:false,error:'site-banned',reason:deviceBan.reason||'This browser profile is blocked from Cosmic.',banned_by:deviceBan.banned_by||'Cosmic moderation'},403);
    }
    const ip=String(request.headers.get('CF-Connecting-IP')||'').trim().slice(0,64);
    if(ip){
      const visitorKey=await this.hashSessionToken('cosmic-ip:'+ip);
      const ipBan=await this.state.storage.sql.exec('SELECT reason FROM cosmic_chat_ip_bans WHERE visitor_key=?',visitorKey).toArray()[0];
      if(ipBan)return this.json({ok:false,error:'site-banned',reason:ipBan.reason||'This network is blocked from Cosmic.',banned_by:'Cosmic moderation'},403);
    }
    const account=await this.state.storage.sql.exec('SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username = ?',key).toArray()[0];
    if(!account)return this.json({ok:false,error:'invalid-credentials'},401);
    let backupCodeHash='';
    if(backupCode){
      backupCodeHash=await this.hashSessionToken(backupCode);
      const saved=await this.state.storage.sql.exec('SELECT code_hash FROM cosmic_chat_backup_codes WHERE username=? AND code_hash=? AND used_at IS NULL',key,backupCodeHash).toArray()[0];
      if(!saved)return this.json({ok:false,error:'invalid-backup-code'},401);
    }else{
      if(!account.password_hash||!account.password_salt)return this.json({ok:false,error:'cloud-login-not-enabled'},409);
      if(await this.passwordHash(password,account.password_salt)!==account.password_hash)return this.json({ok:false,error:'invalid-credentials'},401);
    }

    // A password proves account ownership; the device record determines whether
    // this browser profile has already been trusted for this particular account.
    let knownDevice=null;
    for(const candidateKey of deviceKeys){
      knownDevice=await this.state.storage.sql.exec(
        'SELECT device_key FROM cosmic_chat_device_sessions WHERE username=? AND device_key=? LIMIT 1',key,candidateKey
      ).toArray()[0]||null;
      if(knownDevice)break;
    }
    if(!knownDevice){
      for(const candidateKey of deviceKeys){
        const approvedByKey=await this.state.storage.sql.exec(
          "SELECT id FROM cosmic_device_login_requests WHERE username=? AND device_key=? AND status='approved' LIMIT 1",
          key,candidateKey
        ).toArray()[0]||null;
        if(approvedByKey){knownDevice={device_key:candidateKey};break;}
      }
    }
    const userAgent=String(request.headers.get('User-Agent')||'').slice(0,240);
    if(!knownDevice&&ip&&userAgent){
      const approvalCutoff=Date.now()-30*24*60*60*1000;
      const approvedBrowser=await this.state.storage.sql.exec(
        "SELECT id FROM cosmic_device_login_requests WHERE username=? AND status='approved' AND ip_address=? AND user_agent=? AND created_at>? ORDER BY reviewed_at DESC LIMIT 1",
        key,ip,userAgent,approvalCutoff
      ).toArray()[0]||null;
      if(approvedBrowser){
        const blockedByDevice=await this.state.storage.sql.exec(
          "SELECT id FROM cosmic_device_login_requests WHERE username=? AND device_key=? AND status='blocked' LIMIT 1",
          key,deviceKey
        ).toArray()[0]||null;
        if(!blockedByDevice)knownDevice={device_key:deviceKey};
      }
    }
    if(!knownDevice){
      const anyKnownDevice=await this.state.storage.sql.exec(
        'SELECT device_key FROM cosmic_chat_device_sessions WHERE username=? LIMIT 1',key
      ).toArray()[0];
      // Accounts predating device tracking (or brand-new accounts) get one
      // initial trusted browser on their first successful password login.
      if(anyKnownDevice){
        const now=Date.now(),expiresAt=now+24*60*60*1000;
        const bucketHash=await this.hashSessionToken('cosmic-device-login:'+key+':'+deviceKey);
        if(!(await this.consumeRateLimit('device-login-request:'+bucketHash,5,60*60*1000))){
          return this.json({ok:false,error:'rate-limited'},429);
        }
        const requestId=crypto.randomUUID(),requestToken=crypto.randomUUID(),requestTokenHash=await this.hashSessionToken(requestToken);
        try{
          this.state.storage.transactionSync(()=>{
            this.state.storage.sql.exec(
              "UPDATE cosmic_device_login_requests SET status='superseded',reviewed_at=?,reviewed_by='system' WHERE username=? AND device_key=? AND status='pending'",
              now,key,deviceKey
            );
            this.state.storage.sql.exec(
              "INSERT INTO cosmic_device_login_requests (id,request_token_hash,username,device_key,ip_address,user_agent,status,created_at,expires_at,reviewed_at,reviewed_by) VALUES (?,?,?,?,?,?,'pending',?,?,NULL,'')",
              requestId,requestTokenHash,key,deviceKey,ip,userAgent,now,expiresAt
            );
          });
        }catch(error){
          console.error('Cosmic device-login request transaction failed:',String(error?.name||'Error'));
          return this.json({ok:false,error:'device-login-request-unavailable'},503);
        }
        try{
          await this.featureNotify(
            'thedevilangel','device_login_request','New device login request',
            '@'+String(account.username||username)+' is trying to sign in from a new browser profile. Review this request in Cosmic Feature Center.',
            'cosmic-features.html#device-login-queue',
            {request_id:requestId,username:String(account.username||username),request_created_at:now}
          );
        }catch(error){
          console.warn('Cosmic device-login request was saved, but its owner notification could not be sent:',String(error?.name||'Error'));
        }
        return this.json({ok:true,pending:true,request_id:requestId,request_token:requestToken,username:account.username,expires_at:expiresAt},202);
      }
    }

    if(backupCodeHash){
      const usedAt=Date.now();
      const consumed=this.state.storage.transactionSync(()=>{
        this.state.storage.sql.exec(
          'UPDATE cosmic_chat_backup_codes SET used_at=? WHERE username=? AND code_hash=? AND used_at IS NULL',
          usedAt,key,backupCodeHash
        );
        return !!this.state.storage.sql.exec(
          'SELECT code_hash FROM cosmic_chat_backup_codes WHERE username=? AND code_hash=? AND used_at=?',
          key,backupCodeHash,usedAt
        ).toArray()[0];
      });
      if(!consumed)return this.json({ok:false,error:'invalid-backup-code'},401);
    }
    const sessionToken=crypto.randomUUID();
    const session=await this.createAccountSession(key,sessionToken,request,'Login session');
    const now=Date.now();
    for(const trustedDeviceKey of deviceKeys)await this.rememberCosmicDevice(key,trustedDeviceKey,now);
    if(ip){
      const visitorKey=await this.hashSessionToken('cosmic-ip:'+ip);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_visitor_sessions(username,visitor_key,last_seen_at) VALUES (?,?,?) ON CONFLICT(username,visitor_key) DO UPDATE SET last_seen_at=excluded.last_seen_at',key,visitorKey,now);
    }
    return this.json({ok:true,username:account.username,account_token:sessionToken,session:{id:session.id,device_label:session.device_label,created_at:session.created_at,last_seen_at:session.last_seen_at}});
  }
  async accountPassword(request) {
    let body; try { body=await request.json(); } catch { return this.json({ok:false,error:'invalid-json'},400); }
    const username=typeof body?.username==='string'?body.username.trim():''; const token=typeof body?.account_token==='string'?body.account_token:''; const password=typeof body?.password==='string'?body.password:''; const current=typeof body?.current_password==='string'?body.current_password:'';
    if(!username||!token||!password)return this.json({ok:false,error:'missing-fields'},400);
    if(password.length<8||password.length>256)return this.json({ok:false,error:'weak-password'},400);
    const auth=await this.accountForToken(username,token,request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    if(body.setup_only===true){
      // Upgrade an old account only if neither Cloud credential exists. A
      // concurrent reset or an invalidated session must win over this setup.
      if(auth.account.password_hash||auth.account.password_salt)return this.json({ok:false,error:'password-setup-unavailable'},409);
      const salt=crypto.randomUUID(),hash=await this.passwordHash(password,salt);
      const updated=this.state.storage.sql.exec(
        `UPDATE accounts SET password_salt=?,password_hash=? WHERE username=?
         AND COALESCE(password_salt,'')='' AND COALESCE(password_hash,'')=''
         AND EXISTS (SELECT 1 FROM account_sessions WHERE id=? AND username=? AND revoked_at IS NULL)
         RETURNING username`,salt,hash,auth.key,auth.session.id,auth.key
      ).toArray()[0];
      return updated?this.json({ok:true}):this.json({ok:false,error:'password-setup-unavailable'},409);
    }
    if(auth.account.password_hash&&(!current||await this.passwordHash(current,auth.account.password_salt)!==auth.account.password_hash))return this.json({ok:false,error:'invalid-current-password'},401);
    const salt=crypto.randomUUID(),hash=await this.passwordHash(password,salt),now=Date.now();
    await this.state.storage.sql.exec('UPDATE accounts SET password_salt=?,password_hash=? WHERE username=?',salt,hash,auth.key);
    await this.state.storage.sql.exec('UPDATE account_sessions SET revoked_at=? WHERE username=? AND id<>? AND revoked_at IS NULL',now,auth.key,auth.session.id);
    await this.state.storage.sql.exec('DELETE FROM cosmic_chat_backup_codes WHERE username=?',auth.key);
    return this.json({ok:true,sessions_revoked:true});
  }
  async accountPasswordRecovery(request) {
    let body;try{body=await request.json()}catch{return this.json({ok:false,error:'invalid-json'},400)}
    if(request.headers.get('X-Cosmic-Admin-Authorized')!=='1')return this.json({ok:false,error:'unauthorized'},401);
    const username=cosmicUsernameKey(String(body?.username||'')),password=typeof body?.new_password==='string'?body.new_password:'';
    if(!isValidCosmicUsername(username)||password.length<8||password.length>256)return this.json({ok:false,error:'invalid-fields'},400);
    const account=await this.state.storage.sql.exec('SELECT username FROM accounts WHERE username=?',username).toArray()[0];
    if(!account)return this.json({ok:false,error:'account-not-found'},404);
    const salt=crypto.randomUUID(),hash=await this.passwordHash(password,salt),now=Date.now();
    await this.state.storage.sql.exec('UPDATE accounts SET password_salt=?,password_hash=? WHERE username=?',salt,hash,username);
    await this.state.storage.sql.exec('UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL',now,username);
    await this.state.storage.sql.exec('DELETE FROM cosmic_chat_backup_codes WHERE username=?',username);
    return this.json({ok:true,sessions_revoked:true});
  }
  async privateIdentity(request) {
    let username='',token='',body={};
    if(request.method==='GET'){
      const url=new URL(request.url);
      username=String(url.searchParams.get('username')||'').trim();
      token=String((request.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1]||url.searchParams.get('account_token')||'').trim();
    }else{
      try{body=await request.json()}catch{return this.json({ok:false,error:'invalid-json'},400)}
      username=String(body.username||'').trim();
      token=String(body.account_token||'').trim();
    }
    if(!username||!token)return this.json({ok:false,error:'missing-fields'},400);
    const auth=await this.accountForToken(username,token,request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const now=Date.now();
    if(request.method==='GET'){
      const row=await this.state.storage.sql.exec('SELECT preferred_name,dismissed_at,updated_at FROM cosmic_private_identity WHERE username=?',auth.key).toArray()[0]||null;
      return this.json({ok:true,preferred_name:String(row?.preferred_name||''),prompt_dismissed:!!row?.dismissed_at,updated_at:Number(row?.updated_at)||null});
    }
    const action=String(body.action||'save');
    if(action==='dismiss'){
      await this.state.storage.sql.exec(
        "INSERT INTO cosmic_private_identity (username,preferred_name,dismissed_at,updated_at) VALUES (?,'',?,?) ON CONFLICT(username) DO UPDATE SET dismissed_at=excluded.dismissed_at,updated_at=excluded.updated_at",
        auth.key,now,now
      );
      return this.json({ok:true,prompt_dismissed:true});
    }
    if(action==='save'){
      const privateName=normalizeCosmicPrivateName(body.preferred_name);
      if(privateName===null)return this.json({ok:false,error:'invalid-private-name'},400);
      if(!privateName)return this.json({ok:false,error:'missing-private-name'},400);
      await this.state.storage.sql.exec(
        'INSERT INTO cosmic_private_identity (username,preferred_name,dismissed_at,updated_at) VALUES (?,?,NULL,?) ON CONFLICT(username) DO UPDATE SET preferred_name=excluded.preferred_name,dismissed_at=NULL,updated_at=excluded.updated_at',
        auth.key,privateName,now
      );
      return this.json({ok:true,preferred_name:privateName,prompt_dismissed:false,updated_at:now});
    }
    return this.json({ok:false,error:'invalid-action'},400);
  }

  async cloudProfile(request) {
    let username='', token='';
    if (request.method === 'GET') {
      const url=new URL(request.url);
      username=(url.searchParams.get('username')||'').trim();
      token=(request.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1]||url.searchParams.get('account_token')||'';
    } else {
      let body; try { body=await request.json(); } catch { return this.json({ok:false,error:'invalid-json'},400); }
      username=typeof body?.username==='string'?body.username.trim():'';
      token=typeof body?.account_token==='string'?body.account_token:'';
    }
    if(!username||!token)return this.json({ok:false,error:'missing-fields'},400);
    const auth=await this.accountForToken(username,token,request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const key=auth.key;
    const profile=await this.state.storage.sql.exec('SELECT value FROM profiles WHERE username = ?',key).toArray()[0];
    let value={};
    if(profile?.value){try{value=JSON.parse(profile.value)||{}}catch(_){value={};}}
    return this.json({ok:true,profile:filterCosmicProfileSnapshot(value,key)});
  }
  async cloudProfileWrite(request) {
    const parsed=await this.readLimitedJson(request,4.5*1024*1024);
    if(!parsed.ok)return this.json({ok:false,error:parsed.error==='payload-too-large'?'snapshot-too-large':parsed.error},parsed.status);
    const body=parsed.value||{};
    const username=typeof body?.username==='string'?body.username.trim():''; const token=typeof body?.account_token==='string'?body.account_token:'';
    if(!username||!token)return this.json({ok:false,error:'missing-fields'},400);
    const auth=await this.accountForToken(username,token,request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const key=auth.key;
    let nextProfile=body?.profile&&typeof body.profile==='object'&&!Array.isArray(body.profile)?body.profile:{};
    const stored=this.state.storage.sql.exec('SELECT value FROM profiles WHERE username = ?',key).toArray()[0];
    let existing={};
    if(stored?.value){try{existing=JSON.parse(stored.value)||{}}catch(_){existing={};}}
    if(nextProfile.syncBundle&&typeof nextProfile.syncBundle==='object'&&!Array.isArray(nextProfile.syncBundle)){
      const existingBundle=existing.syncBundle&&typeof existing.syncBundle==='object'&&!Array.isArray(existing.syncBundle)?existing.syncBundle:null;
      const existingAt=Number(existing.syncUpdatedAt||0);
      const expectedAt=Number(nextProfile.syncBaseUpdatedAt);
      // Compare against the timestamp this client actually read, not its fresh
      // upload timestamp. A concurrent newer Cloud write must win.
      if(existingBundle&&Number.isFinite(expectedAt)&&existingAt>expectedAt){
        return this.json({ok:true,profile:filterCosmicProfileSnapshot(existing,key),syncConflict:true});
      }
      delete nextProfile.syncBaseUpdatedAt;
    }
    nextProfile=preserveCosmicSaveSlots(nextProfile,existing,key);
    const value=JSON.stringify(nextProfile);
    if(new TextEncoder().encode(value).byteLength>4.5*1024*1024)return this.json({ok:false,error:'snapshot-too-large'},413);
    await this.state.storage.sql.exec('INSERT INTO profiles (username,value,updated_at) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',key,value,Date.now());
    return this.json({ok:true,profile:JSON.parse(value),syncConflict:false});
  }
  async cloudProfileResolve(request) {
    const parsed=await this.readLimitedJson(request,4.5*1024*1024);
    if(!parsed.ok)return this.json({ok:false,error:parsed.error==='payload-too-large'?'snapshot-too-large':parsed.error},parsed.status);
    const body=parsed.value||{},choice=String(body.choice||'');
    if(!['keep-local','use-cloud'].includes(choice))return this.json({ok:false,error:'invalid-conflict-choice'},400);
    const auth=await this.authenticatedAccount(request,body);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const expectedAt=Number(body.expected_updated_at);
    if(!Number.isFinite(expectedAt)||expectedAt<0)return this.json({ok:false,error:'invalid-conflict-version'},400);
    if(choice==='keep-local'){
      const bundle=body.local_bundle&&typeof body.local_bundle==='object'&&!Array.isArray(body.local_bundle)?body.local_bundle:null;
      if(!bundle)return this.json({ok:false,error:'missing-local-snapshot'},400);
      const keys=Object.keys(bundle);
      if(keys.length>5000)return this.json({ok:false,error:'snapshot-too-large'},413);
      for(const key of keys)if(typeof key!=='string'||key.length>(key.startsWith(COSMIC_SAVE_SLOT_PREFIX)?1800:240)||key==='cosmicCloudAccountV1'||key==='cosmicAccountsV1'||key==='cosmicCurrentUserV1'||key.startsWith('cosmicCloudSync')||typeof bundle[key]!=='string'||bundle[key].length>3*1024*1024)return this.json({ok:false,error:'invalid-snapshot-key'},400);
      let serialized;try{serialized=JSON.stringify(bundle)}catch(_){return this.json({ok:false,error:'invalid-local-snapshot'},400);}
      if(serialized.length>3.5*1024*1024)return this.json({ok:false,error:'snapshot-too-large'},413);
      const now=Math.max(Date.now(),expectedAt+1);
      const result=this.state.storage.transactionSync(()=>{
        const stored=this.state.storage.sql.exec('SELECT value FROM profiles WHERE username=?',auth.key).toArray()[0];
        let profile={};try{profile=JSON.parse(stored?.value||'{}')||{}}catch(_){}
        const currentAt=Number(profile.syncUpdatedAt||0);
        if(currentAt!==expectedAt)return {conflict:true,profile:filterCosmicProfileSnapshot(profile,auth.key)};
        profile=preserveCosmicSaveSlots({...profile,syncBundle:bundle},profile,auth.key);
        profile.syncUpdatedAt=now;
        delete profile.syncBaseUpdatedAt;
        const value=JSON.stringify(profile);
        if(new TextEncoder().encode(value).byteLength>4.5*1024*1024)return {tooLarge:true};
        this.state.storage.sql.exec('INSERT INTO profiles (username,value,updated_at) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',auth.key,value,now);
        return {conflict:false,profile:JSON.parse(value)};
      });
      if(result.tooLarge)return this.json({ok:false,error:'snapshot-too-large'},413);
      if(result.conflict)return this.json({ok:false,error:'sync-conflict-changed',syncConflict:true,profile:result.profile},409);
      return this.json({ok:true,choice,profile:result.profile,resolved_at:now});
    }
    const stored=await this.state.storage.sql.exec('SELECT value FROM profiles WHERE username=?',auth.key).toArray()[0];
    let profile={};try{profile=JSON.parse(stored?.value||'{}')||{}}catch(_){}
    profile=filterCosmicProfileSnapshot(profile,auth.key);
    const currentAt=Number(profile.syncUpdatedAt||0);
    if(currentAt!==expectedAt)return this.json({ok:false,error:'sync-conflict-changed',syncConflict:true,profile},409);
    const bundle=profile.syncBundle&&typeof profile.syncBundle==='object'&&!Array.isArray(profile.syncBundle)?profile.syncBundle:{};
    return this.json({ok:true,choice,profile:{...profile,syncBundle:bundle},resolved_at:currentAt});
  }

  async authenticatedAccount(request, body = {}) {
    const url = new URL(request.url);
    const username = String(body.username || request.headers.get('X-Cosmic-Username') || url.searchParams.get('username') || '').trim();
    const authorization = request.headers.get('Authorization') || '';
    const bearer = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    const token = String(body.account_token || bearer || '').trim();
    return this.accountForToken(username,token,request);
  }

  async prxyStatusSession(request) {
    const id=await request.text();
    if (!COSMIC_PRXY_STATUS_ID.test(id)) return new Response(null,{status:404});
    // This internal route receives only the session ID from the verified
    // status cookie. Compare the persisted account, never a browser claim.
    const active=this.state.storage.sql.exec(
      'SELECT CASE WHEN s.username=? THEN 1 ELSE 0 END AS allow_auto_cloak FROM account_sessions s JOIN accounts a ON a.username=s.username WHERE s.id=? AND s.revoked_at IS NULL',
      cosmicUsernameKey(COSMIC_DEVELOPER_USERNAME),id
    ).toArray()[0];
    if (!active) return new Response(null,{status:404});
    return new Response(null,{status:204,headers:{'X-Cosmic-Prxy-Allow-Auto-Cloak':active.allow_auto_cloak===1?'1':'0'}});
  }

  async cosmicPrxySession(request) {
    if (!/^Bearer [^\s]+$/.test(request.headers.get('Authorization')||'')) {
      return cosmicPrxySessionReply({error:'unauthorized'},401);
    }
    const parsed=await this.readLimitedJson(request,2048);
    if (!parsed.ok) return cosmicPrxySessionReply({error:parsed.error},parsed.status);
    const {username,nonce}=parsed.value || {};
    if (!isValidCosmicUsername(username) || typeof nonce!=='string' || !/^[A-Za-z0-9_-]{8,128}$/.test(nonce)) {
      return cosmicPrxySessionReply({error:'invalid-request'},400);
    }
    const auth=await this.authenticatedAccount(request,{username});
    if (!auth) return cosmicPrxySessionReply({error:'unauthorized'},401);
    const {COSMIC_SESSION_HMAC_SECRET:secret,COSMIC_SESSION_ISSUER:issuer}=this.env;
    const encoder=new TextEncoder();
    if (!cosmicPrxySessionConfig(this.env).ready) {
      return cosmicPrxySessionReply({error:'relay-unavailable'},503);
    }
    if (!await this.consumeRateLimit('cosmic-prxy-session:'+auth.key,30,60_000)) {
      return cosmicPrxySessionReply({error:'rate-limited'},429);
    }
    // Existing account key + creation timestamp, not a device/session ID or a
    // credential. This also yields a valid opaque subject for Unicode names.
    const accountId=encoder.encode(JSON.stringify(['cosmic-prxy-v1',auth.key,auth.account.created_at]));
    const sub='cosmic:'+base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',accountId)));
    const iat=Math.floor(Date.now()/1000);
    const claims={iss:issuer,sub,aud:'cosmic-pr-xy-relay',iat,exp:iat+120,jti:crypto.randomUUID()};
    const encode=value=>base64url(encoder.encode(JSON.stringify(value)));
    const unsigned=encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims);
    const signature=await crypto.subtle.sign('HMAC',await hmacKey(secret),encoder.encode(unsigned));
    return cosmicPrxySessionReply({nonce,ticket:unsigned+'.'+base64url(new Uint8Array(signature))});
  }

  async readLimitedJson(request, maxBytes) {
    const declared = Number(request.headers.get('Content-Length') || 0);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {ok:false, error:'request-too-large', status:413};
    }
    let raw;
    try { raw = await request.text(); }
    catch (_) { return {ok:false, error:'invalid-json', status:400}; }
    const byteLength=new TextEncoder().encode(raw).byteLength;
    if (byteLength > maxBytes) {
      return {ok:false, error:'request-too-large', status:413};
    }
    try { return {ok:true, value:JSON.parse(raw), byteLength}; }
    catch (_) { return {ok:false, error:'invalid-json', status:400}; }
  }

  async consumeRateLimit(bucket, limit, windowMs) {
    const now = Date.now();
    await this.state.storage.sql.exec(
      'INSERT INTO api_rate_limits (bucket, window_start, count) VALUES (?, ?, 1) ' +
      'ON CONFLICT(bucket) DO UPDATE SET ' +
      'window_start = CASE WHEN api_rate_limits.window_start + ? <= ? THEN ? ELSE api_rate_limits.window_start END, ' +
      'count = CASE WHEN api_rate_limits.window_start + ? <= ? THEN 1 ELSE api_rate_limits.count + 1 END',
      bucket, now, windowMs, now, now, windowMs, now
    );
    const row = await this.state.storage.sql.exec(
      'SELECT count FROM api_rate_limits WHERE bucket = ?', bucket
    ).toArray()[0];
    return Number(row?.count || 0) <= limit;
  }

  async auditGithubExtensionSource(repositoryUrl, commitSha, entryUrl) {
    const sha=String(commitSha||'').trim().toLowerCase();
    if(!/^[a-f0-9]{40}$/.test(sha)) return {ok:false,error:'invalid-source-commit'};
    let repo;
    try { repo=new URL(String(repositoryUrl||'')); } catch (_) { return {ok:false,error:'invalid-source-repository'}; }
    if(repo.protocol!=='https:'||repo.hostname!=='github.com'||repo.username||repo.password||repo.search||repo.hash) {
      return {ok:false,error:'source-repository-must-be-github'};
    }
    const parts=repo.pathname.split('/').filter(Boolean);
    if(parts.length!==2||! /^[A-Za-z0-9_.-]{1,39}$/.test(parts[0])||! /^[A-Za-z0-9_.-]{1,100}$/.test(parts[1])) {
      return {ok:false,error:'invalid-source-repository'};
    }
    const owner=parts[0],name=parts[1].replace(/\.git$/i,'');
    const pinnedEntry=validatePinnedExtensionEntry(entryUrl,owner,name,sha);
    if(!pinnedEntry.ok)return pinnedEntry;
    const entry=pinnedEntry.entry,entryPath=pinnedEntry.entryPath;
    const headers={'Accept':'application/vnd.github+json','User-Agent':'Cosmic-Extension-Static-Audit/1.0'};
    let commitResponse,treeResponse;
    try {
      commitResponse=await fetch('https://api.github.com/repos/'+owner+'/'+name+'/commits/'+sha,{headers,cf:{cacheTtl:300}});
    } catch (_) { return {ok:false,error:'github-source-unavailable'}; }
    if(!commitResponse.ok) return {ok:false,error:'source-commit-not-found'};
    let commitData;try{commitData=await commitResponse.json()}catch(_){return {ok:false,error:'invalid-github-commit-response'};}
    if(String(commitData.sha||'').toLowerCase()!==sha) return {ok:false,error:'source-commit-mismatch'};
    const treeSha=String(commitData.commit?.tree?.sha||'').toLowerCase();
    if(!/^[a-f0-9]{40}$/.test(treeSha)) return {ok:false,error:'invalid-github-tree-sha'};
    try {
      treeResponse=await fetch('https://api.github.com/repos/'+owner+'/'+name+'/git/trees/'+treeSha+'?recursive=1',{headers,cf:{cacheTtl:300}});
    } catch (_) { return {ok:false,error:'github-source-tree-unavailable'}; }
    if(!treeResponse.ok) return {ok:false,error:'source-tree-not-found'};
    let treeData;try{treeData=await treeResponse.json()}catch(_){return {ok:false,error:'invalid-github-tree-response'};}
    if(treeData.truncated) return {ok:false,error:'source-tree-truncated'};
    if(!Array.isArray(treeData.tree)||treeData.tree.length>10000) return {ok:false,error:'source-tree-too-large'};
    const eligible=treeData.tree.filter(file=>file.type==='blob'&&typeof file.path==='string'&&
      /\.(?:js|mjs|cjs|ts|tsx|jsx|html|htm|json|css)$/i.test(file.path)&&
      !/(?:^|\/)(?:node_modules|vendor|dist|build|\.git)(?:\/|$)/i.test(file.path)&&
      !/(?:\.min\.[^.]+|\.map)$/i.test(file.path))
      .sort((a,b)=>{
        const rank=p=>/\.(?:js|mjs|cjs|ts|tsx|jsx|html|htm)$/i.test(p)?0:/\.json$/i.test(p)?1:2;
        return rank(a.path)-rank(b.path)||a.path.localeCompare(b.path);
      });
    const entryFile=eligible.find(file=>file.path===entryPath);
    if(!entryFile) return {ok:false,error:'extension-entry-not-found-in-source-commit'};
    const selected=[entryFile,...eligible.filter(file=>file.path!==entryPath).slice(0,23)];
    const findings=[],scannedFiles=[];
    let bytesScanned=0,filesSkipped=eligible.length-selected.length;
    const rules=[
      {code:'dynamic-code-execution',severity:'high',pattern:/\beval\s*\(|\bnew\s+Function\s*\(/i,summary:'Dynamic string-to-code execution pattern found.'},
      {code:'cookie-access',severity:'high',pattern:/\bdocument\s*\.\s*cookie\b/i,summary:'Browser cookie access pattern found.'},
      {code:'credential-like-data-in-network-call',severity:'high',pattern:/(?:fetch|sendBeacon|XMLHttpRequest)\s*\([^\n]{0,240}(?:password|account_token|access_token|secret|credential)/i,summary:'Network call near credential-like data; inspect the surrounding code.'},
      {code:'dynamic-script-loader',severity:'medium',pattern:/createElement\s*\(\s*['"]script['"]\s*\)|\.src\s*=\s*['"]https?:/i,summary:'Dynamic or remote script loading pattern found.'},
      {code:'wildcard-message-target',severity:'medium',pattern:/postMessage\s*\([^;]{0,500},\s*['"]\*['"]\s*\)/i,summary:'Wildcard postMessage target found; inspect data boundaries.'},
      {code:'obfuscation-helper',severity:'low',pattern:/\batob\s*\(|String\s*\.\s*fromCharCode\s*\(|\\x[0-9a-f]{2}/i,summary:'A common encoding/obfuscation helper was found; this can be legitimate.'},
      {code:'network-capability',severity:'info',pattern:/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\s*\(/i,summary:'Network access pattern found; inspect destinations and transferred data.'}
    ];
    for(let offset=0;offset<selected.length;offset+=4) {
      const batch=selected.slice(offset,offset+4);
      const results=await Promise.all(batch.map(async file=>{
        const safePath=file.path.split('/').map(encodeURIComponent).join('/');
        try {
          const response=await fetch('https://raw.githubusercontent.com/'+owner+'/'+name+'/'+sha+'/'+safePath,{headers:{'User-Agent':'Cosmic-Extension-Static-Audit/1.0'},cf:{cacheTtl:300}});
          if(!response.ok) return {path:file.path,error:'source-file-unavailable'};
          const declared=Number(response.headers.get('Content-Length')||0);
          if(declared>120000) return {path:file.path,error:'source-file-too-large'};
          const text=await response.text();
          const bytes=new TextEncoder().encode(text).byteLength;
          if(bytes>120000) return {path:file.path,error:'source-file-too-large'};
          return {path:file.path,text,bytes};
        } catch (_) { return {path:file.path,error:'source-file-unavailable'}; }
      }));
      for(const file of results) {
        if(file.error){filesSkipped++;continue;}
        bytesScanned+=file.bytes;scannedFiles.push(file.path);
        if(bytesScanned>1500000) return {ok:false,error:'source-audit-size-limit'};
        for(const rule of rules) {
          if(findings.length>=32) break;
          if(rule.pattern.test(file.text)) findings.push({file:file.path.slice(0,160),code:rule.code,severity:rule.severity,summary:rule.summary});
          rule.pattern.lastIndex=0;
        }
      }
    }
    const high=findings.filter(x=>x.severity==='high').length;
    const medium=findings.filter(x=>x.severity==='medium').length;
    return {ok:true,report:{
      schemaVersion:1,scanner:'Cosmic Static Source Signals v1',auditedAt:Date.now(),
      repository:'https://github.com/'+owner+'/'+name,commit:sha,commitVerified:true,
      entryUrl:entry.href,entryPath,
      scannedFiles:scannedFiles.length,filesSkipped,bytesScanned,
      findings,findingsBySeverity:{
        high,medium,low:findings.filter(x=>x.severity==='low').length,
        info:findings.filter(x=>x.severity==='info').length
      },
      result:high?'manual-review-required-high-risk-signals':medium?'manual-review-required-signals':'manual-review-required-no-configured-high-risk-signals',
      disclaimer:'Heuristic static analysis only. It can miss malicious behavior and produce false positives; it is not an independent human security audit or proof that code is safe.'
    }};
  }

  async extensionSourceAudit(request) {
    const auth=await this.authenticatedAccount(request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    if(!(await this.consumeRateLimit('extension-source-audit:'+auth.key,5,60*60*1000))) {
      return this.json({ok:false,error:'rate-limited',message:'Source audit limit reached. Try again in about an hour.'},429);
    }
    const url=new URL(request.url);
    const result=await this.auditGithubExtensionSource(url.searchParams.get('repository')||'',url.searchParams.get('commit')||'',url.searchParams.get('entry')||'');
    return result.ok?this.json({ok:true,report:result.report}):this.json({ok:false,error:result.error},400);
  }

  validateCommunityExtensionManifest(manifest, name, sourceUrl) {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || manifest.manifestVersion !== 1) {
      return {ok:false,error:'invalid-extension-manifest'};
    }
    const extensionName = typeof manifest.name === 'string' ? manifest.name.trim() : '';
    const version = typeof manifest.version === 'string' ? manifest.version.trim() : '';
    const entryText = typeof manifest.entry === 'string' ? manifest.entry.trim() : '';
    let entry;
    try { entry = new URL(entryText); } catch (_) { return {ok:false,error:'invalid-extension-entry'}; }
    if (!extensionName || extensionName.length > 80 || extensionName !== name) return {ok:false,error:'extension-name-mismatch'};
    if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) return {ok:false,error:'invalid-extension-version'};
    if (entry.protocol !== 'https:' || entry.username || entry.password || entry.href !== sourceUrl) return {ok:false,error:'invalid-extension-entry'};
    const cosmicOrigins = new Set(['https://ultimate-guy.github.io','https://cosmicv2.v75ultimate.workers.dev']);
    if (cosmicOrigins.has(entry.origin)) return {ok:false,error:'extension-must-use-external-origin'};
    if (!Array.isArray(manifest.permissions) || manifest.permissions.length > 2) return {ok:false,error:'invalid-extension-permissions'};
    const allowed = new Set(['cosmic.profile.read','cosmic.navigation.request']);
    const permissions = [...new Set(manifest.permissions)];
    if (permissions.length !== manifest.permissions.length || permissions.some(x => !allowed.has(x))) {
      return {ok:false,error:'invalid-extension-permissions'};
    }
    if (!manifest.isolation || manifest.isolation.mode !== 'iframe' ||
        manifest.isolation.sandbox !== 'allow-scripts' || manifest.isolation.sameOrigin !== false ||
        manifest.enabledByDefault !== false || manifest.reviewRequired !== true) {
      return {ok:false,error:'unsafe-extension-isolation'};
    }
    const normalized = {
      manifestVersion:1, name:extensionName, version, entry:entry.href, permissions,
      isolation:{mode:'iframe',sandbox:'allow-scripts',sameOrigin:false},
      enabledByDefault:false, reviewRequired:true
    };
    return {ok:true,manifest:normalized};
  }

  async communitySubmissions(request) {
    if (request.method === 'GET') {
      const url = new URL(request.url);
      if (url.searchParams.get('catalog') === 'extensions') {
        const rows = await this.state.storage.sql.exec(
          "SELECT id, username, name, source_url, notes, created_at, reviewed_at FROM community_submissions WHERE kind = 'extension' AND status = 'approved' ORDER BY reviewed_at DESC LIMIT 100"
        ).toArray();
        const extensions = [];
        for (const row of rows) {
          let envelope;
          try { envelope = JSON.parse(row.notes || '{}'); } catch (_) { continue; }
          const candidate=envelope.manifest||envelope;
          const checked = this.validateCommunityExtensionManifest(candidate, row.name, row.source_url);
          if (!checked.ok) continue;
          const source=envelope.source&&typeof envelope.source==='object'?envelope.source:{};
          const audit=source.audit&&typeof source.audit==='object'?source.audit:null;
          extensions.push({
            id:row.id, owner:row.username, name:checked.manifest.name, version:checked.manifest.version,
            entry:checked.manifest.entry, permissions:checked.manifest.permissions,
            manifest:checked.manifest, source_repository:source.repository||null,
            source_commit:source.commit||null, source_audit:audit, submitted_at:row.created_at,
            reviewed_at:row.reviewed_at, audit_status:'moderator-approved-metadata-static-scan-advisory-not-code-audited'
          });
        }
        return this.json({ok:true,extensions,review_policy:'Metadata is moderated. Third-party code is not independently audited or executed by the catalog.'});
      }
      const auth = await this.authenticatedAccount(request);
      if (!auth) return this.json({ok:false,error:'unauthorized'},401);
      const rows = await this.state.storage.sql.exec(
        'SELECT id, kind, name, source_url, notes, status, created_at, updated_at, reviewed_at, reviewer, review_note FROM community_submissions WHERE username = ? ORDER BY created_at DESC LIMIT 100',
        auth.key
      ).toArray();
      return this.json({ok:true,submissions:rows});
    }
    if (request.method !== 'POST') return this.json({ok:false,error:'method-not-allowed'},405);
    const requestData = await this.readLimitedJson(request, 16 * 1024);
    if (!requestData.ok) return this.json({ok:false,error:requestData.error},requestData.status);
    const body = requestData.value;
    const auth = await this.authenticatedAccount(request, body);
    if (!auth) return this.json({ok:false,error:'unauthorized'},401);
    const kind = body.kind === 'app' ? 'app' : body.kind === 'game' ? 'game' : body.kind === 'extension' ? 'extension' : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0,80) : '';
    const sourceUrl = typeof body.source_url === 'string' ? body.source_url.trim().slice(0,500) : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0,1200) : '';
    if (!kind || !name || !sourceUrl) return this.json({ok:false,error:'missing-fields'},400);
    let parsed;
    try { parsed = new URL(sourceUrl); } catch (_) { return this.json({ok:false,error:'invalid-source-url'},400); }
    if (!['http:','https:'].includes(parsed.protocol) || parsed.username || parsed.password) return this.json({ok:false,error:'invalid-source-url'},400);
    let extensionEnvelope=null;
    if (kind === 'extension') {
      if (parsed.protocol !== 'https:') return this.json({ok:false,error:'extension-requires-https'},400);
      let proposed;
      try { proposed = JSON.parse(notes); } catch (_) { return this.json({ok:false,error:'invalid-extension-manifest'},400); }
      const checked = this.validateCommunityExtensionManifest(proposed, name, parsed.href);
      if (!checked.ok) return this.json({ok:false,error:checked.error},400);
      const sourceRepository=typeof body.source_repository==='string'?body.source_repository.trim():'';
      const sourceCommit=typeof body.source_commit==='string'?body.source_commit.trim().toLowerCase():'';
      if (!sourceRepository || !/^[a-f0-9]{40}$/.test(sourceCommit)) {
        return this.json({ok:false,error:'pinned-github-source-required',message:'An extension catalog submission must include a public GitHub repository and a full 40-character commit SHA.'},400);
      }
      if(!(await this.consumeRateLimit('extension-source-audit:'+auth.key,5,60*60*1000))) {
        return this.json({ok:false,error:'rate-limited',message:'Extension source scan limit reached. Try again in about an hour.'},429);
      }
      const audit=await this.auditGithubExtensionSource(sourceRepository,sourceCommit,parsed.href);
      if(!audit.ok)return this.json({ok:false,error:audit.error,message:'The pinned source could not be verified and scanned.'},400);
      extensionEnvelope={manifest:checked.manifest,source:{repository:audit.report.repository,commit:audit.report.commit,audit:audit.report}};
      // The catalog stores bounded manifest metadata and a heuristic scan report.
      // It never executes code, and a scan never substitutes for moderator review.
      if (new TextEncoder().encode(JSON.stringify(extensionEnvelope)).byteLength > 20 * 1024) {
        return this.json({ok:false,error:'extension-manifest-too-large'},413);
      }
    }
    const duplicateKey = (parsed.origin + parsed.pathname + parsed.search).slice(0,600);
    const now = Date.now();
    const recent = await this.state.storage.sql.exec(
      "SELECT COUNT(*) AS count FROM community_submissions WHERE username = ? AND created_at > ?", auth.key, now - 86400000
    ).toArray()[0];
    if (Number(recent?.count || 0) >= 8) return this.json({ok:false,error:'submission-rate-limit'},429);
    const duplicate = await this.state.storage.sql.exec(
      "SELECT id, status FROM community_submissions WHERE url_key = ? AND status IN ('pending','approved') LIMIT 1", duplicateKey
    ).toArray()[0];
    if (duplicate) return this.json({ok:false,error:'duplicate-source',status:duplicate.status},409);
    const id = crypto.randomUUID();
    await this.state.storage.sql.exec(
      'INSERT INTO community_submissions (id, username, kind, name, source_url, url_key, notes, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, auth.key, kind, name, parsed.href, duplicateKey, kind==='extension'?JSON.stringify(extensionEnvelope):notes, 'pending', now, now
    );
    return this.json({ok:true,submission:{id,kind,name,source_url:parsed.href,status:'pending',created_at:now},...(kind==='extension'?{source_audit:extensionEnvelope.source.audit}:{} )},201);
  }

  async communityReviews(request) {
    const url = new URL(request.url);
    if (request.method === 'GET') {
      const gameName = String(url.searchParams.get('game') || '').trim().slice(0,100);
      const gameKey = gameName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100);
      if (url.searchParams.get('mine') === '1') {
        const auth = await this.authenticatedAccount(request);
        if (!auth) return this.json({ok:false,error:'unauthorized'},401);
        const mine = await this.state.storage.sql.exec(
          'SELECT game_key, game_name, rating, result, text, status, created_at, updated_at, reviewed_at, review_note FROM community_reviews WHERE username = ? ORDER BY updated_at DESC LIMIT 100',
          auth.key
        ).toArray();
        return this.json({ok:true,reviews:mine});
      }
      if (!gameKey) return this.json({ok:false,error:'game-required'},400);
      const rows = await this.state.storage.sql.exec(
        "SELECT username, game_name, rating, result, text, created_at FROM community_reviews WHERE game_key = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 50",
        gameKey
      ).toArray();
      const average = rows.length ? rows.reduce((sum,row)=>sum+Number(row.rating||0),0)/rows.length : null;
      const publicReviews = rows.map(row=>({...row,username:String(row.username||'Player').slice(0,1)+'***'}));
      return this.json({ok:true,game:gameName,count:rows.length,average_rating:average,reviews:publicReviews});
    }
    if (request.method !== 'POST') return this.json({ok:false,error:'method-not-allowed'},405);
    const parsed = await this.readLimitedJson(request, 12 * 1024);
    if (!parsed.ok) return this.json({ok:false,error:parsed.error},parsed.status);
    const body = parsed.value;
    const auth = await this.authenticatedAccount(request, body);
    if (!auth) return this.json({ok:false,error:'unauthorized'},401);
    const gameName = typeof body.game === 'string' ? body.game.trim().slice(0,100) : '';
    const gameKey = gameName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100);
    const rating = Number(body.rating);
    const result = ['worked','partial','broken'].includes(body.result) ? body.result : '';
    const reviewText = typeof body.text === 'string' ? body.text.trim().slice(0,1000) : '';
    if (!gameName || !gameKey || !Number.isInteger(rating) || rating < 1 || rating > 5 || !result) {
      return this.json({ok:false,error:'invalid-review'},400);
    }
    const now = Date.now();
    const reportId = typeof body.offline_report_id === 'string' && /^[0-9a-f-]{36}$/.test(body.offline_report_id) ? body.offline_report_id : '';
    const outcome = this.state.storage.transactionSync(() => {
      const sql = this.state.storage.sql;
      if (reportId && sql.exec('SELECT id FROM community_report_receipts WHERE username = ? AND id = ?', auth.key, reportId).toArray().length) return 'duplicate';
      const recent = sql.exec('SELECT COUNT(*) AS count FROM community_reviews WHERE username = ? AND created_at > ?', auth.key, now - 86400000).toArray()[0];
      const existing = sql.exec('SELECT created_at FROM community_reviews WHERE game_key = ? AND username = ?', gameKey, auth.key).toArray()[0];
      if (!existing && Number(recent?.count || 0) >= 30) return 'limited';
      sql.exec(
        "INSERT INTO community_reviews (game_key, username, game_name, rating, result, text, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?) ON CONFLICT(game_key, username) DO UPDATE SET game_name=excluded.game_name,rating=excluded.rating,result=excluded.result,text=excluded.text,status='pending',updated_at=excluded.updated_at,reviewed_at=NULL,reviewer='',review_note=''",
        gameKey, auth.key, gameName, rating, result, reviewText, now, now
      );
      if (reportId) sql.exec('INSERT INTO community_report_receipts (username, id) VALUES (?, ?)', auth.key, reportId);
      return existing ? 'updated' : 'created';
    });
    if (outcome === 'duplicate') return this.json({ok:true,duplicate:true});
    if (outcome === 'limited') return this.json({ok:false,error:'review-rate-limit'},429);
    try{
      await this.featureNotify(
        'thedevilangel','game_report','New game report: '+gameName,
        '@'+auth.key+' reported '+gameName+' ('+result+', '+rating+'/5).'+(reviewText?' '+reviewText.slice(0,120):''),
        'cosmic-studio.html#moderator-console',
        {game_key:gameKey,game_name:gameName,reporter:auth.key,rating,result,created_at:now}
      );
    }catch(_){}
    const newlyUnlocked=outcome==='created'?await this.featureCounter(auth.key,'report',1,false):[];
    return this.json({ok:true,status:'pending',message:'Report submitted for review before it appears publicly.',newly_unlocked:newlyUnlocked},201);
  }

  async sourceLockfiles(request) {
    if (request.method === 'GET') {
      const auth = await this.authenticatedAccount(request);
      if (!auth) return this.json({ok:false,error:'unauthorized'},401);
      const url = new URL(request.url);
      const id = String(url.searchParams.get('id') || '').trim();
      if (id) {
        const row = await this.state.storage.sql.exec(
          'SELECT id, username, label, status, value, parent_id, created_at, reviewed_at, reviewer, review_note FROM source_lockfiles WHERE id = ? AND username = ?', id, auth.key
        ).toArray()[0];
        if (!row) return this.json({ok:false,error:'not-found'},404);
        let lockfile={}; try { lockfile=JSON.parse(row.value)||{}; } catch (_) {}
        return this.json({ok:true,record:{...row,value:undefined,lockfile}});
      }
      const rows = await this.state.storage.sql.exec(
        'SELECT id, label, status, parent_id, created_at, reviewed_at, reviewer, review_note FROM source_lockfiles WHERE username = ? ORDER BY created_at DESC LIMIT 5',
        auth.key
      ).toArray();
      return this.json({ok:true,lockfiles:rows});
    }
    if (request.method !== 'POST') return this.json({ok:false,error:'method-not-allowed'},405);
    const parsed = await this.readLimitedJson(request, 1024 * 1024);
    if (!parsed.ok) return this.json({ok:false,error:parsed.error},parsed.status);
    const body = parsed.value;
    const auth = await this.authenticatedAccount(request, body);
    if (!auth) return this.json({ok:false,error:'unauthorized'},401);
    if (!(await this.consumeRateLimit('source-lockfile:'+auth.key, 6, 24 * 60 * 60 * 1000))) {
      return this.json({ok:false,error:'rate-limited',message:'Source snapshot limit reached. Try again tomorrow.'},429);
    }
    const now=Date.now();
    if (body.action === 'rollback') {
      const id=String(body.id||'').trim();
      const parent=await this.state.storage.sql.exec(
        'SELECT id, label, value FROM source_lockfiles WHERE id = ? AND username = ?', id, auth.key
      ).toArray()[0];
      if (!parent) return this.json({ok:false,error:'not-found'},404);
      const newId=crypto.randomUUID();
      const label=('Restore draft: '+String(parent.label||'source snapshot')).slice(0,100);
      await this.state.storage.sql.exec(
        "INSERT INTO source_lockfiles (id, username, label, status, value, parent_id, created_at) VALUES (?, ?, ?, 'pending', ?, ?, ?)",
        newId, auth.key, label, parent.value, parent.id, now
      );
      return this.json({ok:true,id:newId,status:'pending',message:'A rollback proposal was created. It does not change the live catalog; deployment still requires an approved source update.'},201);
    }
    const input=body.lockfile;
    if (!input || !Array.isArray(input.games) || input.games.length < 1 || input.games.length > 3000) {
      return this.json({ok:false,error:'invalid-lockfile'},400);
    }
    const safeGames=input.games.map(game=>({
      name:String(game?.name||'').slice(0,100),
      path:String(game?.path||'').slice(0,1000),
      source:String(game?.source||'').slice(0,40),
      revision:String(game?.revision||'').slice(0,100),
      source_path:String(game?.source_path||'').slice(0,500),
      mutableExternal:!!game?.mutableExternal
    })).filter(game=>game.name && game.path);
    if (!safeGames.length) return this.json({ok:false,error:'empty-lockfile'},400);
    const value=JSON.stringify({schemaVersion:1,generatedAt:String(input.generatedAt||new Date(now).toISOString()),games:safeGames});
    if (new TextEncoder().encode(value).length > 900000) return this.json({ok:false,error:'lockfile-too-large'},413);
    const label=String(body.label||('Source audit '+new Date(now).toISOString().slice(0,10))).trim().slice(0,100)||'Source audit';
    const parentId=String(body.parent_id||'').trim()||null;
    if (parentId) {
      const parent=await this.state.storage.sql.exec(
        'SELECT id FROM source_lockfiles WHERE id = ? AND username = ?', parentId, auth.key
      ).toArray()[0];
      if (!parent) return this.json({ok:false,error:'invalid-parent'},400);
    }
    const id=crypto.randomUUID();
    await this.state.storage.sql.exec(
      "INSERT INTO source_lockfiles (id, username, label, status, value, parent_id, created_at) VALUES (?, ?, ?, 'pending', ?, ?, ?)",
      id, auth.key, label, value, parentId, now
    );
    const oldRows=await this.state.storage.sql.exec(
      'SELECT id FROM source_lockfiles WHERE username = ? ORDER BY created_at DESC LIMIT 100 OFFSET 5', auth.key
    ).toArray();
    for (const row of oldRows) await this.state.storage.sql.exec('DELETE FROM source_lockfiles WHERE id = ? AND username = ?',row.id,auth.key);
    return this.json({ok:true,id,status:'pending',games:safeGames.length,mutableSources:safeGames.filter(game=>game.mutableExternal).length,message:'Source snapshot saved for administrator review. It is not deployed automatically.'},201);
  }

  async activeUgsRevision() {
    const row = await this.state.storage.sql.exec(
      'SELECT value FROM site_state WHERE key = ?', 'cosmic_ugs_active_revision'
    ).toArray()[0];
    const revision = /^[a-f0-9]{40}$/i.test(String(row?.value||'')) ? String(row.value) : COSMIC_UGS_DEFAULT_REVISION;
    return this.json({ok:true,revision,is_default:!row?.value,default_revision:COSMIC_UGS_DEFAULT_REVISION});
  }

  async checkUgsUpstream(request) {
    const auth = await this.authenticatedAccount(request);
    if (!auth) return this.json({ok:false,error:'unauthorized'},401);
    if (!(await this.consumeRateLimit('source-check:'+auth.key, 12, 60 * 60 * 1000))) {
      return this.json({ok:false,error:'rate-limited',message:'Upstream check limit reached. Try again in about an hour.'},429);
    }
    const url = new URL(request.url);
    const revision = String(url.searchParams.get('revision') || '').trim();
    if (!/^[a-f0-9]{40}$/i.test(revision)) return this.json({ok:false,error:'invalid-revision'},400);
    let response;
    try {
      response = await fetch('https://api.github.com/repos/Ultimate-Guy/cosmicgames/compare/' + revision + '...main', {
        headers: {'Accept':'application/vnd.github+json','User-Agent':'Cosmic-Source-Lockfile-Checker/1.0'},
        cf: {cacheTtl:300,cacheEverything:true}
      });
    } catch (_) {
      return this.json({ok:false,error:'upstream-unavailable'},502);
    }
    if (!response.ok) {
      return this.json({ok:false,error:response.status===404?'revision-not-found':'upstream-check-failed',upstream_status:response.status},502);
    }
    const data = await response.json();
    const commits = Array.isArray(data.commits) ? data.commits : [];
    const latestRevision = commits.length ? commits[commits.length-1].sha : revision;
    const files = Array.isArray(data.files) ? data.files : [];
    const gameFiles = files.filter(file => String(file.filename||'').startsWith('UGS-Files/'));
    return this.json({
      ok:true,
      repository:'Ultimate-Guy/cosmicgames',
      base_revision:revision,
      latest_revision:latestRevision,
      status:data.status||'unknown',
      ahead_by:Number(data.ahead_by||0),
      behind_by:Number(data.behind_by||0),
      changed_file_count:files.length,
      ugs_file_count:gameFiles.length,
      truncated:!!data.files_truncated,
      changed_files:gameFiles.slice(0,100).map(file=>({
        path:String(file.filename||'').slice(0,300),
        status:String(file.status||'modified'),
        additions:Number(file.additions||0),
        deletions:Number(file.deletions||0),
        changes:Number(file.changes||0)
      }))
    });
  }

  async accountDataExport(request) {
    const auth=await this.authenticatedAccount(request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const page=Math.max(0,Math.min(199,Math.floor(Number(new URL(request.url).searchParams.get('page'))||0)));
    const pageSize=500,offset=page*pageSize,limit=pageSize;
    const profileRow=await this.state.storage.sql.exec('SELECT value, updated_at FROM profiles WHERE username = ?',auth.key).toArray()[0];
    const activity=await this.state.storage.sql.exec('SELECT game_key,game_name,opens,last_opened FROM activity WHERE username = ? ORDER BY last_opened DESC,game_key DESC LIMIT ? OFFSET ?',auth.key,limit,offset).toArray();
    const submissions=await this.state.storage.sql.exec('SELECT id, kind, name, source_url, notes, status, created_at, updated_at, reviewed_at, review_note FROM community_submissions WHERE username = ? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',auth.key,limit,offset).toArray();
    const reviews=await this.state.storage.sql.exec('SELECT game_key,game_name, rating, result, text, status, created_at, updated_at, reviewed_at, review_note FROM community_reviews WHERE username = ? ORDER BY updated_at DESC,game_key DESC LIMIT ? OFFSET ?',auth.key,limit,offset).toArray();
    const locks=await this.state.storage.sql.exec('SELECT id, label, status, parent_id, created_at, reviewed_at, review_note, value FROM source_lockfiles WHERE username = ? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',auth.key,limit,offset).toArray();
    const username=auth.key;
    const chatMessages=await this.state.storage.sql.exec("SELECT id,channel,username,recipient,content,created_at,edited_at,deleted_at,reply_to,is_system,CASE WHEN attachment IS NOT NULL THEN 1 ELSE 0 END AS has_attachment FROM cosmic_chat_messages WHERE username=? OR (channel LIKE 'dm:%' AND (username=? OR recipient=?)) ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?",username,username,username,limit,offset).toArray();
    const groups=await this.state.storage.sql.exec("SELECT g.id,g.name,g.created_at,m.status,m.role FROM cosmic_chat_groups g JOIN cosmic_chat_group_members m ON m.group_id=g.id WHERE m.username=? AND m.status IN ('accepted','invited') ORDER BY g.created_at DESC,g.id DESC LIMIT ? OFFSET ?",username,limit,offset).toArray();
    const groupMessages=await this.state.storage.sql.exec("SELECT id,channel,username,recipient,content,created_at,edited_at,deleted_at,reply_to,is_system,CASE WHEN attachment IS NOT NULL THEN 1 ELSE 0 END AS has_attachment FROM cosmic_chat_messages WHERE channel IN (SELECT 'group:'||g.id FROM cosmic_chat_groups g JOIN cosmic_chat_group_members m ON m.group_id=g.id WHERE m.username=? AND m.status='accepted') ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?",username,limit,offset).toArray();
    const friends=await this.state.storage.sql.exec('SELECT user_a,user_b,created_at FROM cosmic_chat_friends WHERE user_a=? OR user_b=? ORDER BY created_at DESC,user_a DESC,user_b DESC LIMIT ? OFFSET ?',username,username,limit,offset).toArray();
    const friendRequests=await this.state.storage.sql.exec('SELECT sender,recipient,created_at FROM cosmic_chat_friend_requests WHERE sender=? OR recipient=? ORDER BY created_at DESC,sender DESC,recipient DESC LIMIT ? OFFSET ?',username,username,limit,offset).toArray();
    const blocks=await this.state.storage.sql.exec('SELECT blocked_username,created_at FROM cosmic_chat_blocks WHERE username=? ORDER BY created_at DESC,blocked_username DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const quizAttempts=await this.state.storage.sql.exec('SELECT id,pack_id,question_order,answers,score,total,started_at,completed_at,time_limit_seconds FROM cosmic_quiz_attempts WHERE username=? ORDER BY started_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const guides=await this.state.storage.sql.exec('SELECT id,game_key,game_name,title,body,spoiler,status,revision,created_at,updated_at,reviewed_at FROM cosmic_game_guides WHERE username=? ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const playlists=await this.state.storage.sql.exec('SELECT id,title,created_at,updated_at FROM cosmic_youtube_playlists WHERE username=? ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const youtubeItems=await this.state.storage.sql.exec('SELECT video_id,title,channel,url,kind,playlist_id,created_at,playback_seconds,duration_seconds,completed_at FROM cosmic_youtube_items WHERE username=? ORDER BY created_at DESC,video_id DESC,kind DESC,playlist_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const workspaces=await this.state.storage.sql.exec('SELECT workspace_id,name,layout,created_at,updated_at FROM cosmic_spaces_workspaces WHERE username=? ORDER BY updated_at DESC,workspace_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const accessibility=await this.state.storage.sql.exec('SELECT game_id,value,updated_at FROM cosmic_accessibility_profiles WHERE username=? ORDER BY updated_at DESC,game_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const syncRow=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_sync_preferences WHERE username=?',username).toArray()[0]||null;
    const achievements=await this.state.storage.sql.exec('SELECT achievement_id,unlocked_at,xp_awarded FROM cosmic_user_achievements WHERE username=? ORDER BY unlocked_at DESC,achievement_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const counters=await this.state.storage.sql.exec('SELECT event,count,updated_at FROM cosmic_user_counters WHERE username=? ORDER BY event',username).toArray();
    const socialPreferences=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_social_preferences WHERE username=?',username).toArray()[0]||null;
    const socialActivity=await this.state.storage.sql.exec('SELECT event_type,details,created_at FROM cosmic_social_activity WHERE username=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const notifications=await this.state.storage.sql.exec('SELECT id,type,title,body,href,details,created_at,read_at FROM cosmic_notifications WHERE username=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const chatProfile=await this.state.storage.sql.exec("SELECT display_name,bio,avatar_data,name_color,title,theme,font_family,message_size,dm_policy,friend_policy,xp,messages_sent,streak_days,last_message_day,profile_views,joined_at,updated_at FROM cosmic_chat_profiles WHERE username=?",username).toArray()[0]||null;
    const chatBookmarks=await this.state.storage.sql.exec('SELECT message_id,channel,created_at FROM cosmic_chat_bookmarks WHERE username=? ORDER BY created_at DESC,message_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const chatNicknames=await this.state.storage.sql.exec('SELECT target_username,nickname,updated_at FROM cosmic_chat_nicknames WHERE owner_username=? ORDER BY updated_at DESC,target_username DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const profileLikes=await this.state.storage.sql.exec('SELECT liked_username,created_at FROM cosmic_chat_profile_likes WHERE username=? ORDER BY created_at DESC,liked_username DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const publicProfile=await this.state.storage.sql.exec('SELECT enabled,display_name,bio,avatar_color,selected_badges,show_favorites,updated_at FROM cosmic_profile_public WHERE username=?',username).toArray()[0]||null;
    const featureFavorites=await this.state.storage.sql.exec('SELECT item_id,item_name,kind,created_at FROM cosmic_feature_favorites WHERE username=? ORDER BY created_at DESC,item_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const ownComments=await this.state.storage.sql.exec('SELECT id,video_id,parent_id,content,created_at,edited_at,deleted_at FROM cosmic_youtube_comments WHERE username=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const commentReactions=await this.state.storage.sql.exec('SELECT comment_id,emoji,created_at FROM cosmic_youtube_comment_reactions WHERE username=? ORDER BY created_at DESC,comment_id DESC,emoji DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const quizDuels=await this.state.storage.sql.exec('SELECT id,pack_id,challenger,opponent,status,question_order,challenger_answers,opponent_answers,challenger_score,opponent_score,created_at,accepted_at,completed_at FROM cosmic_quiz_challenges WHERE challenger=? OR opponent=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,username,limit,offset).toArray();
    const supportTickets=await this.state.storage.sql.exec('SELECT id,type,subject,body,status,messages,created_at,updated_at,assigned_to FROM cosmic_support_tickets WHERE username=? ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const siteBanAppeals=await this.state.storage.sql.exec('SELECT id,ban_created_at,reason,status,reviewer,review_note,created_at,reviewed_at FROM cosmic_site_ban_appeals WHERE username=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const chatBadges=await this.state.storage.sql.exec('SELECT badge_id,awarded_by,awarded_at FROM cosmic_chat_badges WHERE username=? ORDER BY awarded_at DESC,badge_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const chatReactions=await this.state.storage.sql.exec('SELECT message_id,emoji,created_at FROM cosmic_chat_reactions WHERE username=? ORDER BY created_at DESC,message_id DESC,emoji DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const profileLikesGiven=await this.state.storage.sql.exec('SELECT username,created_at FROM cosmic_chat_profile_likes WHERE liked_username=? ORDER BY created_at DESC,username DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const sessions=await this.state.storage.sql.exec('SELECT device_label,user_agent,created_at,last_seen_at,revoked_at FROM account_sessions WHERE username=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const warnings=await this.state.storage.sql.exec('SELECT id,moderator,reason,created_at FROM cosmic_chat_warnings WHERE username=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const mutes=await this.state.storage.sql.exec('SELECT muted_by,reason,created_at,expires_at FROM cosmic_chat_mutes WHERE username=? ORDER BY created_at DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const chatBans=await this.state.storage.sql.exec('SELECT banned_by,reason,created_at FROM cosmic_chat_bans WHERE username=? ORDER BY created_at DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const roleSuspensions=await this.state.storage.sql.exec('SELECT expires_at,suspended_by,created_at FROM cosmic_chat_role_suspensions WHERE username=? ORDER BY created_at DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const customAchievements=await this.state.storage.sql.exec('SELECT id,title,description,xp,trigger_type,threshold,secret,created_at FROM cosmic_custom_achievements WHERE created_by=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const guideRevisions=await this.state.storage.sql.exec('SELECT guide_id,revision,title,body,spoiler,updated_at FROM cosmic_game_guide_revisions WHERE guide_id IN (SELECT id FROM cosmic_game_guides WHERE username=?) ORDER BY updated_at DESC,guide_id DESC,revision DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const commentReports=await this.state.storage.sql.exec('SELECT comment_id,reason,status,created_at,handled_by,handled_at FROM cosmic_youtube_comment_reports WHERE reporter=? ORDER BY created_at DESC,comment_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const hiddenActivity=await this.state.storage.sql.exec('SELECT activity_id,hidden_at FROM cosmic_social_hidden_items WHERE username=? ORDER BY hidden_at DESC,activity_id DESC LIMIT ? OFFSET ?',username,limit,offset).toArray();
    const pushPreference=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_push_preferences WHERE username=?',username).toArray()[0]||null;
    let profile={};try{profile=JSON.parse(profileRow?.value||'{}')||{}}catch(_){}
    const scrub=value=>{
      if(Array.isArray(value))return value.map(scrub);
      if(value&&typeof value==='object'){
        const clean={};
        for(const [key,item] of Object.entries(value)){
          if(/(?:account.?token|password|secret|authorization|session.?token)/i.test(key))continue;
          clean[key]=scrub(item);
        }
        return clean;
      }
      return value;
    };
    const exportedAt=new Date().toISOString();
    const archive={
      format:'cosmic-account-archive',version:2,exported_at:exportedAt,
      manifest:{sections:['account','sessions','profile','game_activity','chat_messages','groups','chat_preferences','chat_bookmarks','chat_nicknames','profile_likes','friends','friend_requests','blocks','moderation_warnings','mutes','chat_bans','role_suspensions','quiz_attempts','quiz_duels','guides','guide_revisions','youtube_playlists','youtube_items','youtube_comments','youtube_comment_reports','spaces_workspaces','accessibility_profiles','sync_preferences','achievements','custom_achievements','counters','social_preferences','social_activity','hidden_activity','notifications','push_preferences','public_profile','favorites','submissions','reviews','source_lockfiles','support_tickets','site_ban_appeals'],pagination:{page_size:500,page_parameter:'page',description:'Every listed collection is retrieved in pages; the exporter follows next_page until has_more is false.'}},
      account:{username:auth.account.username,created_at:auth.account.created_at},sessions,
      profile:scrub(filterCosmicProfileSnapshot(profile,auth.key)),profile_updated_at:profileRow?.updated_at||null,activity,submissions,reviews,
      source_lockfiles:locks.map(row=>({...row,lockfile:(()=>{try{return JSON.parse(row.value)}catch(_){return {}}})(),value:undefined})),
      chat:{profile:chatProfile?{...chatProfile,avatar_data:chatProfile.avatar_data||''}:null,messages:chatMessages,group_messages:groupMessages,groups,bookmarks:chatBookmarks,nicknames:chatNicknames,profile_likes_received:profileLikes,profile_likes_given:profileLikesGiven,badges:chatBadges,reactions:chatReactions,warnings,mutes,bans:chatBans,role_suspensions:roleSuspensions},friends:friends.map(row=>({...row,friend:row.user_a===username?row.user_b:row.user_a})),friend_requests:friendRequests,blocks,
      quiz_attempts:quizAttempts,quiz_duels:quizDuels,guides,guide_revisions:guideRevisions,youtube:{playlists,items:youtubeItems,comments:ownComments,reactions:commentReactions,reports_filed:commentReports},spaces_workspaces:workspaces,
      accessibility_profiles:accessibility,sync_preferences:syncRow?{preferences:scrub((()=>{try{return JSON.parse(syncRow.value)}catch(_){return {}}})()),updated_at:syncRow.updated_at}:null,
      achievements,custom_achievements:customAchievements,counters,social:{preferences:socialPreferences?scrub((()=>{try{return JSON.parse(socialPreferences.value)}catch(_){return {}}})()):null,activity:socialActivity.map(row=>({...row,details:scrub((()=>{try{return JSON.parse(row.details||'{}')}catch(_){return {}}})())})),hidden_items:hiddenActivity},
      push_preferences:pushPreference?scrub((()=>{try{return JSON.parse(pushPreference.value)}catch(_){return {}}})()):null,
      public_profile:publicProfile?{...publicProfile,selected_badges:(()=>{try{return JSON.parse(publicProfile.selected_badges||'[]')}catch(_){return []}})()}:null,
      favorites:featureFavorites,support_tickets:supportTickets.map(row=>({...row,messages:scrub((()=>{try{return JSON.parse(row.messages||'[]')}catch(_){return []}})())})),site_ban_appeals:siteBanAppeals,
      notifications:notifications.map(row=>({...row,details:scrub((()=>{try{return JSON.parse(row.details||'{}')}catch(_){return {}}})())}))
    };
    const pagedArrays=[
      activity,submissions,reviews,locks,chatMessages,groups,groupMessages,friends,friendRequests,blocks,quizAttempts,guides,playlists,youtubeItems,workspaces,accessibility,achievements,socialActivity,notifications,chatBookmarks,chatNicknames,profileLikes,featureFavorites,ownComments,commentReactions,quizDuels,supportTickets,siteBanAppeals,chatBadges,chatReactions,profileLikesGiven,warnings,mutes,chatBans,roleSuspensions,customAchievements,guideRevisions,commentReports,hiddenActivity,sessions
    ];
    archive.pagination={page,page_size:pageSize,has_more:pagedArrays.some(rows=>rows.length===pageSize),next_page:page+1};
    return this.json(scrub({ok:true,exported_at:exportedAt,archive}));
  }

  async accountSessions(request) {
    const auth=await this.authenticatedAccount(request);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const rows=await this.state.storage.sql.exec(
      'SELECT id, device_label, user_agent, created_at, last_seen_at, revoked_at FROM account_sessions WHERE username = ? ORDER BY created_at DESC LIMIT 30',
      auth.key
    ).toArray();
    return this.json({ok:true,current_session_id:auth.session.id,sessions:rows.map(row=>({...row,current:row.id===auth.session.id}))});
  }

  async revokeAccountSessions(request) {
    let body;try{body=await request.json()}catch{return this.json({ok:false,error:'invalid-json'},400)}
    const auth=await this.authenticatedAccount(request,body);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    const now=Date.now();
    const sessionId=String(body.session_id||'').trim();
    if(sessionId){
      if(sessionId===auth.session.id)return this.json({ok:false,error:'cannot-revoke-current-session'},400);
      const result=await this.state.storage.sql.exec(
        'UPDATE account_sessions SET revoked_at = ? WHERE id = ? AND username = ? AND revoked_at IS NULL',
        now,sessionId,auth.key
      );
      return this.json({ok:true,revoked:Number(result?.rowsWritten||0)>0,message:'Session revoked.'});
    }
    await this.state.storage.sql.exec(
      'UPDATE account_sessions SET revoked_at = ? WHERE username = ? AND id <> ? AND revoked_at IS NULL',
      now,auth.key,auth.session.id
    );
    const sessions=await this.state.storage.sql.exec(
      'SELECT id, device_label, created_at, last_seen_at, revoked_at FROM account_sessions WHERE username = ? ORDER BY created_at DESC LIMIT 30',
      auth.key
    ).toArray();
    return this.json({ok:true,username:auth.account.username,current_session_id:auth.session.id,sessions,message:'All other active sessions were revoked.'});
  }

  async deleteAccount(request) {
    let body;try{body=await request.json()}catch{return this.json({ok:false,error:'invalid-json'},400)}
    const auth=await this.authenticatedAccount(request,body);
    if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    if(String(body.confirm_username||'').trim().toLowerCase()!==auth.key)return this.json({ok:false,error:'confirmation-mismatch'},400);
    if(auth.account.password_hash) {
      const password=typeof body.password==='string'?body.password:'';
      if(!password||!auth.account.password_salt||await this.passwordHash(password,auth.account.password_salt)!==auth.account.password_hash) {
        return this.json({ok:false,error:'invalid-credentials'},401);
      }
    }
    await this.deleteAccountRecords(auth.key);
    return this.json({ok:true,deleted:true,message:'Account and stored Cosmic Cloud records were deleted.'});
  }

  deleteAccountRecords(key) {
    for(const table of ['activity','profiles','community_submissions','community_reviews','source_lockfiles','account_sessions','cosmic_user_counters','cosmic_user_achievements','cosmic_notifications','cosmic_chat_bookmarks','cosmic_profile_public','cosmic_feature_favorites','cosmic_spaces_workspaces','cosmic_accessibility_profiles','cosmic_sync_preferences','cosmic_youtube_playlists','cosmic_youtube_items','cosmic_support_tickets','cosmic_private_identity']) {
      this.state.storage.sql.exec('DELETE FROM '+table+' WHERE username = ?',key);
    }
    for(const statement of [
      'DELETE FROM cosmic_chat_profiles WHERE username=?',
      'DELETE FROM cosmic_chat_friends WHERE user_a=? OR user_b=?',
      'DELETE FROM cosmic_chat_friend_requests WHERE sender=? OR recipient=?',
      'DELETE FROM cosmic_chat_profile_likes WHERE username=? OR liked_username=?',
      'DELETE FROM cosmic_chat_backup_codes WHERE username=?',
      'DELETE FROM cosmic_chat_role_suspensions WHERE username=?',
      'DELETE FROM cosmic_chat_visitor_sessions WHERE username=?',
      'DELETE FROM cosmic_chat_site_bans WHERE username=?',
      'DELETE FROM cosmic_chat_roles WHERE username=?',
      'DELETE FROM cosmic_chat_badges WHERE username=?',
      'DELETE FROM cosmic_chat_warnings WHERE username=?',
      'DELETE FROM cosmic_chat_mutes WHERE username=?',
      'DELETE FROM cosmic_chat_bans WHERE username=?',
      'DELETE FROM cosmic_chat_presence WHERE username=?',
      'DELETE FROM cosmic_chat_messages WHERE username=? OR recipient=?',
      'DELETE FROM cosmic_notifications WHERE username=?'
    ]) {
      if(statement.includes(' OR ')) this.state.storage.sql.exec(statement,key,key);
      else this.state.storage.sql.exec(statement,key);
    }
    this.state.storage.sql.exec('DELETE FROM cosmic_chat_ip_bans WHERE username=?',key);
    this.state.storage.sql.exec('DELETE FROM cosmic_quiz_packs WHERE created_by = ?',key);
    this.state.storage.sql.exec('DELETE FROM cosmic_custom_achievements WHERE created_by = ?',key);
    this.state.storage.sql.exec('DELETE FROM accounts WHERE username = ?',key);
    this.state.storage.sql.exec('DELETE FROM usernames WHERE username = ?',key);
  }

  async adminCommunity(request) {
    if(request.headers.get('X-Cosmic-Admin-Verified')!=='1'){
      const auth=await this.authenticatedAccount(request);
      if(!auth||auth.key!=='thedevilangel')return this.json({ok:false,error:'unauthorized'},401);
    }
    if(request.method==='GET') {
      const requestedStatus=new URL(request.url).searchParams.get('status')||'pending';
      const statusFilter=['pending','approved','rejected','all'].includes(requestedStatus)?requestedStatus:'pending';
      const queryByStatus=async(sql)=>{
        const query=statusFilter==='all'
          ? sql+' ORDER BY created_at DESC'
          : sql+' WHERE status = ? ORDER BY created_at ASC';
        const result=statusFilter==='all'
          ? await this.state.storage.sql.exec(query)
          : await this.state.storage.sql.exec(query,statusFilter);
        return result.toArray();
      };
      const submissions=await queryByStatus(
        "SELECT id, username, kind, name, source_url, notes, status, created_at, updated_at, reviewed_at, reviewer, review_note FROM community_submissions"
      );
      const reviews=await queryByStatus(
        "SELECT game_key, username, game_name, rating, result, text, status, created_at, updated_at, reviewed_at, reviewer, review_note FROM community_reviews"
      );
      const lockfiles=await queryByStatus(
        "SELECT id, username, label, status, parent_id, created_at, reviewed_at, reviewer, review_note FROM source_lockfiles"
      );
      return this.json({ok:true,status_filter:statusFilter,submissions,reviews,source_lockfiles:lockfiles});
    }
    if(request.method!=='POST')return this.json({ok:false,error:'method-not-allowed'},405);
    const parsed=await this.readLimitedJson(request, 16 * 1024);
    if(!parsed.ok)return this.json({ok:false,error:parsed.error},parsed.status);
    const body=parsed.value;
    const type=String(body.type||'');
    const status=body.status==='approved'?'approved':body.status==='rejected'?'rejected':'';
    const id=String(body.id||'').trim();
    const note=typeof body.note==='string'?body.note.trim().slice(0,500):'';
    if(!status||!id)return this.json({ok:false,error:'missing-fields'},400);
    const now=Date.now(),reviewer='TheDevilAngel';
    let result;
    if(type==='submission') {
      const target=await this.state.storage.sql.exec(
        'SELECT kind, notes FROM community_submissions WHERE id = ?',id
      ).toArray()[0];
      if(!target)return this.json({ok:false,error:'submission-not-found'},404);
      if(target.kind==='extension'&&status==='approved') {
        let envelope={};try{envelope=JSON.parse(target.notes||'{}')}catch(_){}
        const pinned=String(envelope.source?.commit||'').toLowerCase();
        if(body.source_reviewed!==true||!pinned||String(body.source_commit_confirmation||'').trim().toLowerCase()!==pinned) {
          return this.json({ok:false,error:'extension-source-review-required',message:'Extension listings require an explicit manual source-review acknowledgement and the exact pinned commit SHA before approval.'},400);
        }
        if(note.length<20) return this.json({ok:false,error:'extension-review-note-required',message:'Write a moderator note of at least 20 characters describing the source review.'},400);
      }
      result=await this.state.storage.sql.exec(
        'UPDATE community_submissions SET status=?, updated_at=?, reviewed_at=?, reviewer=?, review_note=? WHERE id=?',status,now,now,reviewer,note,id
      );
    }
    else if(type==='review') {
      const gameKey=String(body.game_key||'').trim().slice(0,100);
      const username=String(body.username||'').trim().toLowerCase();
      if(!gameKey||!username)return this.json({ok:false,error:'missing-review-key'},400);
      result=await this.state.storage.sql.exec(
        'UPDATE community_reviews SET status=?, updated_at=?, reviewed_at=?, reviewer=?, review_note=? WHERE game_key=? AND username=?',status,now,now,reviewer,note,gameKey,username
      );
    } else if(type==='source_lockfile') {
      let revisionToActivate='';
      if(status==='approved') {
        const row=await this.state.storage.sql.exec(
          'SELECT value FROM source_lockfiles WHERE id = ?',id
        ).toArray()[0];
        if(!row) return this.json({ok:false,error:'source-snapshot-not-found'},404);
        let snapshot={};try{snapshot=JSON.parse(row.value)||{}}catch(_){}
        const revisions=[...new Set((Array.isArray(snapshot.games)?snapshot.games:[])
          .filter(game=>game.source==='UGS'||String(game.source_path||'').startsWith('UGS-Files/'))
          .map(game=>String(game.revision||''))
          .filter(value=>/^[a-f0-9]{40}$/i.test(value)))];
        if(revisions.length!==1) return this.json({ok:false,error:'source-revision-ambiguous',message:'An approved UGS source snapshot must contain exactly one valid pinned cosmicgames commit.'},400);
        const verify=await fetch('https://api.github.com/repos/Ultimate-Guy/cosmicgames/commits/'+revisions[0],{
          headers:{'Accept':'application/vnd.github+json','User-Agent':'Cosmic-Source-Lockfile-Approval/1.0'},
          cf:{cacheTtl:300,cacheEverything:true}
        });
        if(!verify.ok) return this.json({ok:false,error:'source-revision-not-found',message:'The pinned revision could not be verified in Ultimate-Guy/cosmicgames.'},400);
        revisionToActivate=revisions[0];
      }
      result=await this.state.storage.sql.exec(
        'UPDATE source_lockfiles SET status=?, reviewed_at=?, reviewer=?, review_note=? WHERE id=?',status,now,reviewer,note,id
      );
      if(status==='approved'&&revisionToActivate) {
        await this.state.storage.sql.exec(
          'INSERT INTO site_state (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
          'cosmic_ugs_active_revision',revisionToActivate
        );
      }
    } else return this.json({ok:false,error:'invalid-type'},400);
    return this.json({ok:true,status,reviewed:result?.rowsWritten??null,active_ugs_revision:type==='source_lockfile'&&status==='approved'?revisionToActivate||null:undefined});
  }

  async eventWrite(request) {
    let body;try{body=await request.json()}catch{return this.json({ok:false,error:'invalid-json'},400)}
    const event=body?.event&&typeof body.event==='object'?body.event:null;if(!event)return this.json({ok:false,error:'missing-event'},400);
    await this.state.storage.sql.exec('INSERT INTO site_state (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','cosmic_events',JSON.stringify({...event,updated_at:Date.now()}));
    return this.json({ok:true,event});
  }
  async eventState(request) {
    const row=await this.state.storage.sql.exec('SELECT value FROM site_state WHERE key = ?', 'cosmic_events').toArray()[0];
    return this.json({ok:true,event:row?.value?JSON.parse(row.value):null});
  }
  async room(request) {
    const url=new URL(request.url);
    const code=url.pathname.split('/').filter(Boolean).pop().toUpperCase();
    if(!/^[A-Z0-9]{4,8}$/.test(code))return this.json({ok:false,error:'invalid-code'},400);
    const key='room:'+code;
    const readRoom=async()=>{const row=await this.state.storage.sql.exec('SELECT value FROM site_state WHERE key = ?',key).toArray()[0];if(!row?.value)return null;try{return JSON.parse(row.value)||null}catch(_){return null}};
    const writeRoom=async(room)=>{await this.state.storage.sql.exec('INSERT INTO site_state (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',key,JSON.stringify(room));return room};
    if(request.method==='GET'){const room=await readRoom();return this.json({ok:true,room})}
    let body;try{body=await request.json()}catch{return this.json({ok:false,error:'invalid-json'},400)}
    const action=body?.action||'get';
    const incoming=body?.player&&typeof body.player==='object'?body.player:null;
    if(action==='create'){
      if(await readRoom())return this.json({ok:false,error:'room-exists'},409);
      if(!incoming?.id)return this.json({ok:false,error:'missing-player'},400);
      const now=Date.now();
      const rawName=typeof body?.name==='string'?body.name:(typeof body?.room?.name==='string'?body.room.name:'');
      const room={code,name:String(rawName||'Cosmic Room').trim().slice(0,80)||'Cosmic Room',host:String(incoming.id),queue:[],watch_queue:[],status:'open',players:[{id:String(incoming.id),name:String(incoming.name||'Guest').trim().slice(0,32)||'Guest',joined_at:now}],created_at:now,updated_at:now};
      await writeRoom(room);return this.json({ok:true,room});
    }
    const room=await readRoom();if(!room)return this.json({ok:false,error:'room-not-found'},404);
    if(action==='join'){
      if(!incoming?.id)return this.json({ok:false,error:'missing-player'},400);
      const players=Array.isArray(room.players)?room.players:[];if(!players.some(p=>String(p.id)===String(incoming.id)))players.push({id:String(incoming.id),name:String(incoming.name||'Guest').trim().slice(0,32)||'Guest',joined_at:Date.now()});
      room.players=players;room.updated_at=Date.now();await writeRoom(room);return this.json({ok:true,room});
    }
    if(action==='leave'){
      if(!incoming?.id)return this.json({ok:false,error:'missing-player'},400);
      room.players=(Array.isArray(room.players)?room.players:[]).filter(p=>String(p.id)!==String(incoming.id));
      if(String(room.host)===String(incoming.id))room.host=room.players[0]?.id||null;
      room.updated_at=Date.now();
      if(!room.players.length){await this.state.storage.sql.exec('DELETE FROM site_state WHERE key = ?',key);return this.json({ok:true,left:true,room:null})}
      await writeRoom(room);return this.json({ok:true,left:true,room});
    }
    if(action==='update'){
      if(!incoming?.id||String(room.host)!==String(incoming.id))return this.json({ok:false,error:'host-required'},403);
      if(body?.room&&typeof body.room==='object'){room.queue=Array.isArray(body.room.queue)?body.room.queue:room.queue;room.watch_queue=Array.isArray(body.room.watch_queue)?body.room.watch_queue:room.watch_queue;room.status=String(body.room.status||room.status);room.updated_at=Date.now();await writeRoom(room)}
      return this.json({ok:true,room});
    }
    return this.json({ok:false,error:'unknown-action'},400);
  }
  async recordSocialActivity(username,eventType,details={}){
    const key=cosmicUsernameKey(username),type=String(eventType||'').slice(0,48);
    if(!key||!type)return false;
    const preferenceRow=await this.state.storage.sql.exec('SELECT value FROM cosmic_social_preferences WHERE username=?',key).toArray()[0];
    let prefs={};try{prefs=JSON.parse(preferenceRow?.value||'{}')||{}}catch(_){}
    const category=type==='game_played'?'share_recent_games':type==='achievement_unlocked'?'share_achievements':'share_publications';
    if(prefs.paused===true||prefs[category]!==true)return false;
    const safeDetails={};
    for(const [name,value] of Object.entries(details||{})){
      if(/token|password|secret|email|private|url/i.test(name))continue;
      if(['string','number','boolean'].includes(typeof value))safeDetails[name]=String(value).slice(0,180);
    }
    const now=Date.now();
    await this.state.storage.sql.exec('INSERT INTO cosmic_social_activity(id,username,event_type,details,created_at) VALUES (?,?,?,?,?)','social_'+crypto.randomUUID(),key,type,JSON.stringify(safeDetails),now);
    await this.state.storage.sql.exec('DELETE FROM cosmic_social_activity WHERE created_at<?',now-30*86400000);
    return true;
  }

  async activity(request) {
    let body;
    try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const token = typeof body?.account_token === 'string' ? body.account_token : '';
    const gameName = typeof body?.game_name === 'string' ? body.game_name.trim().slice(0, 120) : '';
    if (!username || !token || !gameName) return this.json({ ok: false, error: 'missing-fields' }, 400);

    const auth = await this.accountForToken(username, token, request);
    if (!auth) return this.json({ ok: false, error: 'unauthorized' }, 401);
    const key = auth.key;

    const gameKey = gameName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120) || 'game';
    const now = Date.now();
    const priorGame=await this.state.storage.sql.exec('SELECT game_key FROM activity WHERE username=? AND game_key=?',key,gameKey).toArray()[0];
    await this.state.storage.sql.exec(
      'INSERT INTO activity (username, game_key, game_name, opens, last_opened) VALUES (?, ?, ?, 1, ?) ON CONFLICT(username, game_key) DO UPDATE SET game_name = excluded.game_name, opens = activity.opens + 1, last_opened = excluded.last_opened',
      key, gameKey, gameName, now
    );
    await this.featureCounter(key,'game_open',1,false);
    if(!priorGame){const unique=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM activity WHERE username=?',key).toArray()[0]?.count)||0);await this.featureCounter(key,'unique_game',unique,true);}
    await this.recordSocialActivity(key,'game_played',{game_name:gameName,game_key:gameKey});
    return this.json({ ok: true });
  }

  async adminList() {
    const rows=await this.state.storage.sql.exec(
      "SELECT a.username,a.created_at,COALESCE(p.preferred_name,'') AS preferred_name FROM accounts a LEFT JOIN cosmic_private_identity p ON p.username=a.username ORDER BY a.created_at DESC"
    ).toArray();
    const counts=await this.state.storage.sql.exec('SELECT username,COALESCE(SUM(opens),0) AS total_opens,MAX(last_opened) AS last_opened FROM activity GROUP BY username').toArray();
    const byUser=new Map(counts.map(row=>[row.username,row]));
    return this.json({ok:true,account_count:rows.length,accounts:rows.map(row=>{
      const stat=byUser.get(row.username);
      return {username:row.username,preferred_name:String(row.preferred_name||''),created_at:row.created_at,total_opens:Number(stat?.total_opens||0),last_opened:stat?.last_opened?Number(stat.last_opened):null};
    })});
  }

  async analytics(filters = {}) {
    const accounts = await this.state.storage.sql.exec(
      'SELECT username, created_at FROM accounts ORDER BY created_at DESC'
    ).toArray();
    const activity = await this.state.storage.sql.exec(
      'SELECT username, game_name, opens, last_opened FROM activity ORDER BY last_opened DESC LIMIT 1000'
    ).toArray();
    const topGames = await this.state.storage.sql.exec(
      'SELECT game_name, COALESCE(SUM(opens), 0) AS opens, COUNT(DISTINCT username) AS users, MAX(last_opened) AS last_opened FROM activity GROUP BY game_name ORDER BY opens DESC LIMIT 100'
    ).toArray();
    const recentUsers = await this.state.storage.sql.exec(
      'SELECT username, MAX(last_opened) AS last_opened, COUNT(DISTINCT game_name) AS games, COALESCE(SUM(opens), 0) AS opens FROM activity GROUP BY username ORDER BY last_opened DESC LIMIT 100'
    ).toArray();
    const usernameFilter = typeof filters.username === 'string' ? filters.username.trim().toLowerCase() : '';
    const gameFilter = typeof filters.game === 'string' ? filters.game.trim().toLowerCase() : '';
    const filteredActivity = activity.filter(a => (!usernameFilter || String(a.username).toLowerCase() === usernameFilter) && (!gameFilter || String(a.game_name).toLowerCase() === gameFilter));
    const filteredRecentUsers = recentUsers.filter(a => !usernameFilter || String(a.username).toLowerCase() === usernameFilter);
    return this.json({
      ok: true,
      account_count: accounts.length,
      accounts: accounts.map(a => ({ username: a.username, created_at: Number(a.created_at) })),
      activity: filteredActivity.map(a => ({ username: a.username, game_name: a.game_name, opens: Number(a.opens), last_opened: Number(a.last_opened) })),
      top_games: (gameFilter ? topGames.filter(a => String(a.game_name).toLowerCase() === gameFilter) : topGames).map(a => ({ game_name: a.game_name, opens: Number(a.opens), users: Number(a.users), last_opened: Number(a.last_opened) })),
      recent_users: filteredRecentUsers.map(a => ({ username: a.username, last_opened: Number(a.last_opened), games: Number(a.games), opens: Number(a.opens) }))
    });
  }

  async provisionTestAccount(request) {
    if(request.headers.get('X-Cosmic-Admin-Verified')!=='1')return this.json({ok:false,error:'unauthorized'},401);
    const input=await this.readLimitedJson(request,512);
    if(!input.ok)return this.json({ok:false,error:input.error},input.status);
    if(input.value?.action==='cleanup-legacy-prxy-fixtures')return this.cleanLegacyPrxyFixtures();
    const {password}=input.value||{};
    // Automation supplies a fresh random 32-byte password. Never return it.
    if(typeof password!=='string'||!/^[a-f0-9]{64}$/.test(password))return this.json({ok:false,error:'invalid-test-password'},400);
    const salt=crypto.randomUUID(),token=crypto.randomUUID(),hash=await this.passwordHash(password,salt),now=Date.now();
    const sql=this.state.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS cosmic_managed_test_account (username TEXT PRIMARY KEY, account_created_at INTEGER NOT NULL)');
    const result=this.state.storage.transactionSync(()=>{
      const account=sql.exec('SELECT created_at FROM accounts WHERE username=?',COSMIC_TEST_ACCOUNT).toArray()[0];
      const managed=sql.exec('SELECT account_created_at FROM cosmic_managed_test_account WHERE username=?',COSMIC_TEST_ACCOUNT).toArray()[0];
      if(account&&(!managed||account.created_at!==managed.account_created_at))return 'existing-unmanaged-account';
      if(account){
        sql.exec('UPDATE accounts SET password_salt=?,password_hash=?,account_token=? WHERE username=?',salt,hash,token,COSMIC_TEST_ACCOUNT);
        sql.exec('UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL',now,COSMIC_TEST_ACCOUNT);
        sql.exec('DELETE FROM cosmic_chat_device_sessions WHERE username=?',COSMIC_TEST_ACCOUNT);
        sql.exec('DELETE FROM cosmic_device_login_requests WHERE username=?',COSMIC_TEST_ACCOUNT);
        sql.exec('DELETE FROM cosmic_chat_backup_codes WHERE username=?',COSMIC_TEST_ACCOUNT);
        return 'rotated';
      }
      sql.exec('INSERT INTO accounts(username,created_at,account_token,password_salt,password_hash) VALUES (?,?,?,?,?)',COSMIC_TEST_ACCOUNT,now,token,salt,hash);
      sql.exec('INSERT INTO cosmic_managed_test_account(username,account_created_at) VALUES (?,?) ON CONFLICT(username) DO UPDATE SET account_created_at=excluded.account_created_at',COSMIC_TEST_ACCOUNT,now);
      return 'created';
    });
    if(result==='existing-unmanaged-account')return this.json({ok:false,error:result},409);
    return this.json({ok:true,username:COSMIC_TEST_ACCOUNT,status:result},result==='created'?201:200);
  }

  async cleanLegacyPrxyFixtures() {
    // Deliberately fixed to the two disposable accounts created by CI. Never
    // delete a user based on a prefix, a caller-supplied name, or a display name.
    const names=['prxytest496926790541','prxytest496966369481'];
    const signupMessage='Disposable Pr-xy sign-in verification. Please approve this request for the active CI run.';
    const results=names.map(username=>this.state.storage.transactionSync(()=>{
      const sql=this.state.storage.sql;
      const account=sql.exec('SELECT username,password_salt,password_hash FROM accounts WHERE username=?',username).toArray()[0];
      const requests=sql.exec('SELECT id,password_salt,password_hash FROM cosmic_account_requests WHERE username=? AND request_message=?',username,signupMessage).toArray();
      if(account&&!requests.some(row=>row.password_salt&&row.password_hash&&row.password_salt===account.password_salt&&row.password_hash===account.password_hash)){
        return {username,status:'unverified'};
      }
      if(account)this.deleteAccountRecords(username);
      sql.exec('DELETE FROM cosmic_chat_device_sessions WHERE username=?',username);
      sql.exec('DELETE FROM cosmic_device_login_requests WHERE username=?',username);
      // A stale approval must not recreate the account. Leave unrelated requests alone.
      for(const row of requests)sql.exec('DELETE FROM cosmic_account_requests WHERE id=? AND username=? AND request_message=?',row.id,username,signupMessage);
      return {username,status:account?'deleted':'absent'};
    }));
    const ok=results.every(row=>row.status!=='unverified');
    return this.json({ok,results},ok?200:409);
  }

  async adminDetail(username) {
    const key=cosmicUsernameKey(username);
    const account=await this.state.storage.sql.exec(
      "SELECT a.username,a.created_at,COALESCE(p.preferred_name,'') AS preferred_name FROM accounts a LEFT JOIN cosmic_private_identity p ON p.username=a.username WHERE a.username=?",key
    ).toArray()[0];
    if(!account)return this.json({ok:false,error:'not-found'},404);
    const games=await this.state.storage.sql.exec('SELECT game_name,opens,last_opened FROM activity WHERE username=? ORDER BY last_opened DESC',key).toArray();
    return this.json({ok:true,account:{username:account.username,preferred_name:String(account.preferred_name||''),created_at:account.created_at,games:games.map(game=>({game_name:game.game_name,opens:Number(game.opens),last_opened:Number(game.last_opened)}))}});
  }

  async sharedStateRead() {
    const key='cosmicGlobalStateV2';
    try{
      const stored=await this.state.storage.get(key);
      if(stored && typeof stored==='object') {
        const global=stored.global&&typeof stored.global==='object'?{...stored.global}:{};
        const migratedVersion=Number(stored.version||0);
        if(migratedVersion<4){
          delete global.global_notice;
          delete global.site_banner;
          delete global.global_message;
          delete global.broadcast;
          delete global.global_reload;
          delete global.global_refresh;
          delete global.sync_signal;
        }
        if(global.global_reload && Number(global.global_reload)<Date.now()-30000) delete global.global_reload;
        if(global.global_refresh && Number(global.global_refresh)<Date.now()-30000) delete global.global_refresh;
        if(global.sync_signal && Number(global.sync_signal)<Date.now()-30000) delete global.sync_signal;
        const normalized={
          version:4,
          blacklisted:Array.isArray(stored.blacklisted)?stored.blacklisted:[],
          featured:Array.isArray(stored.featured)?stored.featured:[],
          maintenance:!!stored.maintenance,
          imported:Array.isArray(stored.imported)?stored.imported:[],
          announcement:stored.announcement||null,
          maintenance_message:typeof stored.maintenance_message==='string'?stored.maintenance_message:'',
          global
        };
        if(migratedVersion<3 || global.global_reload===undefined || global.global_refresh===undefined || global.sync_signal===undefined) try{await this.state.storage.put(key,normalized)}catch(_){}
        return normalized;
      }
    }catch(_){}
    const defaults={version:4,blacklisted:[],featured:[],maintenance:false,imported:[],announcement:null,maintenance_message:'',global:{}};
    try{
      const rows=await this.state.storage.sql.exec('SELECT key, value FROM site_state').toArray();
      const raw=Object.fromEntries(rows.map(row=>[row.key,row.value]));
      const parse=(k,f)=>{try{return raw[k]?JSON.parse(raw[k]):f}catch(_){return f}};
      const migrated={
        version:4,
        blacklisted:parse('blacklisted',[]),
        featured:parse('featured',[]),
        maintenance:!!parse('maintenance',false),
        imported:parse('imported',[]),
        announcement:parse('announcement',null),
        maintenance_message:parse('maintenance_message',''),
        global:parse('global_state',{})
      };
      delete migrated.global.global_notice;
      delete migrated.global.site_banner;
      delete migrated.global.global_message;
      delete migrated.global.broadcast;
      delete migrated.global.global_reload;
      delete migrated.global.global_refresh;
      delete migrated.global.sync_signal;
      try{await this.state.storage.put(key,migrated);}catch(_){}
      return migrated;
    }catch(_){
      try{await this.state.storage.put(key,defaults);}catch(__){}
      return defaults;
    }
  }

  async sharedStateWrite(state) {
    const normalized={
      version:4,
      blacklisted:Array.isArray(state.blacklisted)?state.blacklisted:[],
      featured:Array.isArray(state.featured)?state.featured:[],
      maintenance:!!state.maintenance,
      imported:Array.isArray(state.imported)?state.imported:[],
      announcement:state.announcement||null,
      maintenance_message:typeof state.maintenance_message==='string'?state.maintenance_message:'',
      global:state.global&&typeof state.global==='object'?state.global:{}
    };
    await this.state.storage.put('cosmicGlobalStateV2',normalized);
    return normalized;
  }

  async siteState() {
    const state=await this.sharedStateRead();
    return this.json({ok:true,...state});
  }

  async adminSharedState(request) {
    let body;
    try { body=await request.json(); } catch { return this.json({ok:false,error:'invalid-json'},400); }
    const action=typeof body?.action==='string'?body.action:'';
    const state=await this.sharedStateRead();
    const global=state.global||{};
    const now=Date.now();

    if(action==='blacklist_toggle'){
      const target=typeof body?.target==='string'?body.target.trim().slice(0,500):'';
      if(!target)return this.json({ok:false,error:'missing-target'},400);
      const idx=state.blacklisted.findIndex(x=>String(x?.target||'').toLowerCase()===target.toLowerCase());
      if(idx>=0)state.blacklisted.splice(idx,1);
      else state.blacklisted.push({target,created_at:now});
    } else if(action==='unfeature'){
      const name=typeof body?.name==='string'?body.name.trim().slice(0,160):'';
      if(!name)return this.json({ok:false,error:'missing-name'},400);
      state.featured=state.featured.filter(x=>String(x?.name||'').toLowerCase()!==name.toLowerCase());
    } else if(action==='feature_toggle'){
      const name=typeof body?.name==='string'?body.name.trim().slice(0,160):'';
      if(!name)return this.json({ok:false,error:'missing-name'},400);
      const idx=state.featured.findIndex(x=>String(x?.name||'').toLowerCase()===name.toLowerCase());
      if(idx>=0)state.featured.splice(idx,1);
      else state.featured.push({name,created_at:now});
    } else if(action==='announcement_set'){
      const text=typeof body?.text==='string'?body.text.trim().slice(0,1000):'';
      if(!text)return this.json({ok:false,error:'missing-announcement'},400);
      state.announcement={text,created_at:now};
    } else if(action==='announcement_clear'){
      state.announcement=null;
    } else if(action==='maintenance_toggle'){
      state.maintenance=!state.maintenance;
      state.maintenance_message=state.maintenance&&typeof body?.message==='string'?body.message.trim().slice(0,500):'';
      global.mode={value:state.maintenance?'maintenance':'normal',created_at:now};
    } else if(action==='import'){
      const incoming=Array.isArray(body?.items)?body.items:[];
      if(!incoming.length)return this.json({ok:false,error:'no-items'},400);
      const clean=incoming.slice(0,100).map(item=>{
        const name=typeof item?.name==='string'?item.name.trim().slice(0,160):'';
        const path=typeof item?.path==='string'?item.path.trim().slice(0,1000):'';
        const kind=item?.kind==='app'?'app':'game';
        if(!name||!path)return null;
        return {
          name,path,kind,
          ...(typeof item?.entry==='string'&&item.entry.trim()?{entry:item.entry.trim().slice(0,300)}:{}),
          ...(typeof item?.image==='string'&&item.image.trim()?{image:item.image.trim().slice(0,1000)}:{}),
          ...(typeof item?.description==='string'?{description:item.description.trim().slice(0,500)}:{}),
          ...(typeof item?.category==='string'?{category:item.category.trim().slice(0,60)}:{}),
          tags:Array.isArray(item?.tags)?item.tags.map(x=>String(x).slice(0,40)).slice(0,10):[]
        };
      }).filter(Boolean);
      if(!clean.length)return this.json({ok:false,error:'invalid-items'},400);
      const merged=[...state.imported];
      for(const item of clean){
        const key=(item.kind+':'+item.name).toLowerCase();
        const idx=merged.findIndex(x=>(x.kind+':'+x.name).toLowerCase()===key);
        if(idx>=0)merged[idx]={...item,added_at:merged[idx].added_at??null};
        else merged.push({...item,added_at:now});
      }
      state.imported=merged.slice(-250);
    } else if(action==='global_notice_set'||action==='site_banner_set'||action==='global_message_set'||action==='broadcast_set'){
      const text=typeof body?.text==='string'?body.text.trim().slice(0,1000):'';
      if(!text)return this.json({ok:false,error:'missing-text'},400);
      const key={global_notice_set:'global_notice',site_banner_set:'site_banner',global_message_set:'global_message',broadcast_set:'broadcast'}[action];
      global[key]={text,created_at:now};
    } else if(action==='global_notice_clear'||action==='site_banner_clear'||action==='global_message_clear'||action==='broadcast_clear'||action==='global_badge_clear'||action==='spotlight_clear'||action==='countdown_clear'){
      const key={global_notice_clear:'global_notice',site_banner_clear:'site_banner',global_message_clear:'global_message',broadcast_clear:'broadcast',global_badge_clear:'global_badge',spotlight_clear:'spotlight',countdown_clear:'countdown'}[action];
      delete global[key];
    } else if(action==='sitemode_set'){
      const mode=typeof body?.mode==='string'?body.mode.trim().toLowerCase():'';
      if(!['normal','maintenance'].includes(mode))return this.json({ok:false,error:'invalid-mode',allowed:['normal','maintenance']},400);
      state.maintenance=mode==='maintenance';
      state.maintenance_message=state.maintenance&&typeof body?.message==='string'?body.message.trim().slice(0,500):'';
      global.mode={value:mode,created_at:now};
    } else if(action==='global_theme_set'){
      const theme=typeof body?.theme==='string'?body.theme.trim().toLowerCase():'';
      if(!['nebula','deep-space','solar-flare','synthwave'].includes(theme))return this.json({ok:false,error:'invalid-theme'},400);
      global.theme={value:theme,created_at:now};
    } else if(action==='global_badge_set'){
      const text=typeof body?.text==='string'?body.text.trim().slice(0,120):'';
      if(!text)return this.json({ok:false,error:'missing-text'},400);
      global.global_badge={text,created_at:now};
    } else if(action==='spotlight_set'){
      const name=typeof body?.name==='string'?body.name.trim().slice(0,160):'';
      if(!name)return this.json({ok:false,error:'missing-name'},400);
      global.spotlight={name,created_at:now};
    } else if(action==='countdown_set'){
      const minutes=Number(body?.minutes);
      const target=Number(body?.target);
      const label=typeof body?.label==='string'?body.label.trim().slice(0,160):'Countdown';
      const end=Number.isFinite(target)&&target>now?target:(Number.isFinite(minutes)&&minutes>0?now+Math.min(minutes,7*24*60)*60000:0);
      if(!end)return this.json({ok:false,error:'invalid-countdown'},400);
      global.countdown={label,target:end,created_at:now};
    } else if(action==='event_set'){
      const name=typeof body?.name==='string'?body.name.trim().slice(0,160):'';
      if(!name)return this.json({ok:false,error:'missing-name'},400);
      global.event={name,message:typeof body?.message==='string'?body.message.trim().slice(0,500):'',target:Number(body?.target)>now?Number(body.target):null,created_at:now};
    } else if(action==='event_message'){
      if(!global.event)return this.json({ok:false,error:'no-event'},400);
      global.event.message=typeof body?.message==='string'?body.message.trim().slice(0,500):'';
      global.event.updated_at=now;
    } else if(action==='event_timer'){
      if(!global.event)return this.json({ok:false,error:'no-event'},400);
      const minutes=Number(body?.minutes),target=Number(body?.target);
      const end=Number.isFinite(target)&&target>now?target:(Number.isFinite(minutes)&&minutes>0?now+Math.min(minutes,7*24*60)*60000:0);
      if(!end)return this.json({ok:false,error:'invalid-timer'},400);
      global.event.target=end;global.event.updated_at=now;
    } else if(action==='gameannounce_set'){
      const game=typeof body?.game==='string'?body.game.trim().slice(0,160):'';
      const text=typeof body?.text==='string'?body.text.trim().slice(0,500):'';
      if(!game||!text)return this.json({ok:false,error:'missing-game-or-text'},400);
      const list=Array.isArray(global.game_announcements)?global.game_announcements:[];
      const idx=list.findIndex(x=>String(x?.game||'').toLowerCase()===game.toLowerCase());
      const entry={game,text,created_at:now};
      if(idx>=0)list[idx]=entry;else list.push(entry);
      global.game_announcements=list.slice(-100);
    } else if(action==='disabled_game_toggle'||action==='disabled_game_enable'){
      const name=typeof body?.name==='string'?body.name.trim().slice(0,160):'';
      if(!name)return this.json({ok:false,error:'missing-name'},400);
      const list=Array.isArray(global.disabled_games)?global.disabled_games:[];
      const idx=list.findIndex(x=>String(x).toLowerCase()===name.toLowerCase());
      if(action==='disabled_game_enable'){if(idx>=0)list.splice(idx,1);}else if(idx>=0)list.splice(idx,1);else list.push(name);
      global.disabled_games=list.slice(-250);
    } else if(action==='maintenance_set'){
      state.maintenance=body?.enabled!==false;
      state.maintenance_message=typeof body?.message==='string'?body.message.trim().slice(0,500):'';
      global.mode={value:state.maintenance?'maintenance':'normal',created_at:now};
    } else if(action==='event_end'){
      delete global.event;delete global.countdown;
    } else if(action==='featured_rotate'){
      if(state.featured.length>1)state.featured.push(state.featured.shift());
      global.spotlight=state.featured[0]?{name:String(state.featured[0].name||''),created_at:now}:null;
    } else if(action==='global_refresh'||action==='global_reload'||action==='sync_signal'){
      global[action==='global_refresh'?'global_refresh':action==='global_reload'?'global_reload':'sync_signal']=now;
    } else if(action==='clearall'){
      state.blacklisted=[];state.featured=[];state.maintenance=false;state.imported=[];state.announcement=null;state.maintenance_message='';state.global={};
    } else {
      return this.json({ok:false,error:'unknown-action'},400);
    }

    state.global=global;
    await this.sharedStateWrite(state);
    return this.siteState();
  }

  async adminSiteState(request) {
    let body;
    try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
    const action = typeof body?.action === 'string' ? body.action : '';
    const read = async (key, fallback) => {
      const row = await this.state.storage.sql.exec(
        'SELECT value FROM site_state WHERE key = ?', key
      ).toArray()[0];
      if (!row) return fallback;
      try { return JSON.parse(row.value); } catch (_) { return fallback; }
    };
    const write = async (key, value) => {
      await this.state.storage.sql.exec(
        'INSERT INTO site_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        key, JSON.stringify(value)
      );
    };

    if (action === 'blacklist_toggle') {
      const target = typeof body?.target === 'string' ? body.target.trim().slice(0, 500) : '';
      if (!target) return this.json({ ok: false, error: 'missing-target' }, 400);
      const list = await read('blacklisted', []);
      const index = list.findIndex(item => String(item?.target || '').toLowerCase() === target.toLowerCase());
      let enabled;
      if (index >= 0) {
        list.splice(index, 1);
        enabled = false;
      } else {
        list.push({ target, created_at: Date.now() });
        enabled = true;
      }
      await write('blacklisted', list.slice(-250));
      return this.siteState();
    }

    if (action === 'unfeature') {
      const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 160) : '';
      if (!name) return this.json({ ok: false, error: 'missing-name' }, 400);
      const list = await read('featured', []);
      const filtered = list.filter(item => String(item?.name || '').toLowerCase() !== name.toLowerCase());
      await write('featured', filtered);
      return this.siteState();
    }

    if (action === 'feature_toggle') {
      const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 160) : '';
      if (!name) return this.json({ ok: false, error: 'missing-name' }, 400);
      const list = await read('featured', []);
      const index = list.findIndex(item => String(item?.name || '').toLowerCase() === name.toLowerCase());
      if (index >= 0) list.splice(index, 1);
      else list.push({ name, created_at: Date.now() });
      await write('featured', list.slice(-20));
      return this.siteState();
    }

    if (action === 'announcement_set') {
      const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 1000) : '';
      if (!text) return this.json({ ok: false, error: 'missing-announcement' }, 400);
      await write('announcement', { text, created_at: Date.now() });
      return this.siteState();
    }

    if (action === 'announcement_clear') {
      await write('announcement', null);
      return this.siteState();
    }

    if (action === 'maintenance_toggle') {
      const current = !!await read('maintenance', false);
      const enabled = !current;
      await write('maintenance', enabled);
      const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '';
      if (enabled && message) await write('maintenance_message', message);
      if (!enabled) await write('maintenance_message', '');
      const global = await read('global_state', {});
      global.mode = { value: enabled ? 'maintenance' : 'normal', created_at: Date.now() };
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'import') {
      const incoming = Array.isArray(body?.items) ? body.items : [];
      if (!incoming.length) return this.json({ ok: false, error: 'no-items' }, 400);
      const clean = incoming.slice(0, 100).map(item => {
        const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 160) : '';
        const path = typeof item?.path === 'string' ? item.path.trim().slice(0, 1000) : '';
        const kind = item?.kind === 'app' ? 'app' : 'game';
        if (!name || !path) return null;
        const entry = typeof item?.entry === 'string' ? item.entry.trim().slice(0, 300) : '';
        const image = typeof item?.image === 'string' ? item.image.trim().slice(0, 1000) : '';
        const description = typeof item?.description === 'string' ? item.description.trim().slice(0, 500) : '';
        const category = typeof item?.category === 'string' ? item.category.trim().slice(0, 60) : '';
        const tags = Array.isArray(item?.tags) ? item.tags.map(x => String(x).slice(0, 40)).slice(0, 10) : [];
        return { name, path, kind, ...(entry ? { entry } : {}), ...(image ? { image } : {}), ...(description ? { description } : {}), ...(category ? { category } : {}), tags };
      }).filter(Boolean);
      if (!clean.length) return this.json({ ok: false, error: 'invalid-items' }, 400);
      const existing = await read('imported', []);
      const merged = [...existing];
      for (const item of clean) {
        const key = (item.kind + ':' + item.name).toLowerCase();
        const index = merged.findIndex(x => (x.kind + ':' + x.name).toLowerCase() === key);
        if (index >= 0) merged[index] = item;
        else merged.push(item);
      }
      await write('imported', merged.slice(-250));
      return this.siteState();
    }

    if (action === 'global_notice_set' || action === 'site_banner_set' || action === 'global_message_set' || action === 'broadcast_set') {
      const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 1000) : '';
      if (!text) return this.json({ ok: false, error: 'missing-text' }, 400);
      const keyMap = { global_notice_set: 'global_notice', site_banner_set: 'site_banner', global_message_set: 'global_message', broadcast_set: 'broadcast' };
      const key = keyMap[action];
      const global = await read('global_state', {});
      global[key] = { text, created_at: Date.now() };
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'global_notice_clear' || action === 'site_banner_clear' || action === 'global_message_clear' || action === 'broadcast_clear' || action === 'global_badge_clear' || action === 'spotlight_clear' || action === 'countdown_clear') {
      const keyMap = {
        global_notice_clear: 'global_notice', site_banner_clear: 'site_banner', global_message_clear: 'global_message',
        broadcast_clear: 'broadcast', global_badge_clear: 'global_badge', spotlight_clear: 'spotlight', countdown_clear: 'countdown'
      };
      const global = await read('global_state', {});
      delete global[keyMap[action]];
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'sitemode_set' || action === 'global_theme_set' || action === 'global_badge_set' || action === 'spotlight_set' || action === 'countdown_set' || action === 'event_set' || action === 'event_message' || action === 'event_timer' || action === 'gameannounce_set' || action === 'disabled_game_toggle' || action === 'maintenance_set') {
      const global = await read('global_state', {});
      if (action === 'sitemode_set') {
        const mode = typeof body?.mode === 'string' ? body.mode.trim().slice(0, 40).toLowerCase() : '';
        if (!['normal','maintenance'].includes(mode)) return this.json({ ok: false, error: 'invalid-mode', allowed: ['normal','maintenance'] }, 400);
        const enabled = mode === 'maintenance';
        if (mode === 'normal' || mode === 'maintenance') await write('maintenance', enabled);
        global.mode = { value: mode, created_at: Date.now() };
      } else if (action === 'global_theme_set') {
        const theme = typeof body?.theme === 'string' ? body.theme.trim().toLowerCase() : '';
        if (!['nebula','deep-space','solar-flare','synthwave'].includes(theme)) return this.json({ ok: false, error: 'invalid-theme' }, 400);
        global.theme = { value: theme, created_at: Date.now() };
      } else if (action === 'global_badge_set') {
        const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 120) : '';
        if (!text) return this.json({ ok: false, error: 'missing-text' }, 400);
        global.global_badge = { text, created_at: Date.now() };
      } else if (action === 'spotlight_set') {
        const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 160) : '';
        if (!name) return this.json({ ok: false, error: 'missing-name' }, 400);
        global.spotlight = { name, created_at: Date.now() };
      } else if (action === 'countdown_set') {
        const minutes = Number(body?.minutes);
        const target = Number(body?.target);
        const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 160) : 'Countdown';
        const end = Number.isFinite(target) && target > Date.now() ? target : (Number.isFinite(minutes) && minutes > 0 ? Date.now() + Math.min(minutes, 7 * 24 * 60) * 60000 : 0);
        if (!end) return this.json({ ok: false, error: 'invalid-countdown' }, 400);
        global.countdown = { label, target: end, created_at: Date.now() };
      } else if (action === 'event_set') {
        const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 160) : '';
        if (!name) return this.json({ ok: false, error: 'missing-name' }, 400);
        global.event = { name, message: typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '', target: Number(body?.target) > Date.now() ? Number(body.target) : null, created_at: Date.now() };
      } else if (action === 'event_message') {
        if (!global.event) return this.json({ ok: false, error: 'no-event' }, 400);
        global.event.message = typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '';
        global.event.updated_at = Date.now();
      } else if (action === 'event_timer') {
        if (!global.event) return this.json({ ok: false, error: 'no-event' }, 400);
        const minutes = Number(body?.minutes); const target = Number(body?.target);
        const end = Number.isFinite(target) && target > Date.now() ? target : (Number.isFinite(minutes) && minutes > 0 ? Date.now() + Math.min(minutes, 7 * 24 * 60) * 60000 : 0);
        if (!end) return this.json({ ok: false, error: 'invalid-timer' }, 400);
        global.event.target = end; global.event.updated_at = Date.now();
      } else if (action === 'gameannounce_set') {
        const game = typeof body?.game === 'string' ? body.game.trim().slice(0, 160) : '';
        const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 500) : '';
        if (!game || !text) return this.json({ ok: false, error: 'missing-game-or-text' }, 400);
        const list = Array.isArray(global.game_announcements) ? global.game_announcements : [];
        const key = game.toLowerCase();
        const idx = list.findIndex(x => String(x?.game || '').toLowerCase() === key);
        const entry = { game, text, created_at: Date.now() };
        if (idx >= 0) list[idx] = entry; else list.push(entry);
        global.game_announcements = list.slice(-100);
      } else if (action === 'disabled_game_toggle' || action === 'disabled_game_enable') {
        const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 160) : '';
        if (!name) return this.json({ ok: false, error: 'missing-name' }, 400);
        const list = Array.isArray(global.disabled_games) ? global.disabled_games : [];
        const idx = list.findIndex(x => String(x).toLowerCase() === name.toLowerCase());
        if (action === 'disabled_game_enable') { if (idx >= 0) list.splice(idx, 1); }
        else if (idx >= 0) list.splice(idx, 1); else list.push(name);
        global.disabled_games = list.slice(-250);
      } else if (action === 'maintenance_set') {
        const enabled = body?.enabled !== false;
        global.mode = { value: enabled ? 'maintenance' : 'normal', created_at: Date.now() };
        await write('maintenance', enabled);
        await write('maintenance_message', typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '');
      }
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'event_end') {
      const global = await read('global_state', {});
      delete global.event;
      delete global.countdown;
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'featured_rotate') {
      const list = await read('featured', []);
      if (list.length > 1) list.push(list.shift());
      await write('featured', list);
      const global = await read('global_state', {});
      global.spotlight = list[0] ? { name: String(list[0].name || ''), created_at: Date.now() } : undefined;
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'global_refresh' || action === 'global_reload' || action === 'sync_signal') {
      const global = await read('global_state', {});
      global[action === 'global_refresh' ? 'global_refresh' : action === 'global_reload' ? 'global_reload' : 'sync_signal'] = Date.now();
      await write('global_state', global);
      return this.siteState();
    }

    if (action === 'clearall') {
      const keys = ['blacklisted','featured','maintenance','maintenance_message','imported','announcement','global_state'];
      for (const key of keys) await write(key, key === 'maintenance' ? false : key === 'global_state' ? {} : key === 'maintenance_message' ? '' : key === 'announcement' ? null : []);
      return this.siteState();
    }

    return this.json({ ok: false, error: 'unknown-action' }, 400);
  }

  async chatRole(username) {
    const key=String(username||'').trim().toLowerCase();
    if(key===COSMIC_CHAT_OWNER)return 'owner';
    const row=await this.state.storage.sql.exec(
      'SELECT role, expires_at FROM cosmic_chat_roles WHERE username = ?',key
    ).toArray()[0];
    if(!row)return 'member';
    const suspension=await this.state.storage.sql.exec('SELECT expires_at FROM cosmic_chat_role_suspensions WHERE username=?',key).toArray()[0];
    if(suspension&&Number(suspension.expires_at)>Date.now())return 'member';
    if(suspension)await this.state.storage.sql.exec('DELETE FROM cosmic_chat_role_suspensions WHERE username=?',key);
    if(row.expires_at&&Number(row.expires_at)<=Date.now()){
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_roles WHERE username = ?',key);
      return 'member';
    }
    return ['admin','mod','temp_mod'].includes(row.role)?row.role:'member';
  }

  async chatBlocked(a,b) {
    const row=await this.state.storage.sql.exec(
      'SELECT username FROM cosmic_chat_blocks WHERE (username = ? AND blocked_username = ?) OR (username = ? AND blocked_username = ?) LIMIT 1',
      a,b,b,a
    ).toArray()[0];
    return !!row;
  }

  async chatAppendSystem(channel,content) {
    const now=Date.now();
    await this.state.storage.sql.exec(
      'INSERT INTO cosmic_chat_messages (id,channel,username,recipient,content,created_at,is_system) VALUES (?,?,?,?,?,?,1)',
      crypto.randomUUID(),channel,'cosmic-system','',String(content||'').slice(0,1000),now
    );
  }

  async chatModerationLog(actor,action,target='',reason='',details='') {
    await this.state.storage.sql.exec(
      'INSERT INTO cosmic_chat_mod_log (id,actor,action,target,reason,created_at,details) VALUES (?,?,?,?,?,?,?)',
      crypto.randomUUID(),actor,action,String(target||'').slice(0,80),String(reason||'').slice(0,500),Date.now(),String(details||'').slice(0,1000)
    );
  }

  async chatAccountExists(username) {
    const key=cosmicUsernameKey(String(username||'').normalize('NFC').trim().replace(/^@/,''));
    if(!isValidCosmicUsername(key)||key===COSMIC_TEST_ACCOUNT)return false;
    return !!(await this.state.storage.sql.exec('SELECT username FROM accounts WHERE username = ? COLLATE NOCASE',key).toArray()[0]);
  }

  async chatRoleCanTouch(actorRole,targetRole) {
    const rank={member:0,temp_mod:1,mod:2,admin:3,owner:4};
    return rank[actorRole]>rank[targetRole];
  }

  async ensureChatProfile(username) {
    const key=cosmicUsernameKey(username),now=Date.now();
    await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_profiles(username,display_name,joined_at,updated_at) SELECT username,username,created_at,? FROM accounts WHERE username=?',now,key);
    return await this.state.storage.sql.exec('SELECT * FROM cosmic_chat_profiles WHERE username=?',key).toArray()[0]||null;
  }
  async chatIsFriend(a,b) {
    if(!a||!b||a===b)return false;
    const first=a<b?a:b,second=a<b?b:a;
    return !!(await this.state.storage.sql.exec('SELECT user_a FROM cosmic_chat_friends WHERE user_a=? AND user_b=?',first,second).toArray()[0]);
  }
  async chatProfileView(viewer,target) {
    if(!target||!(await this.chatAccountExists(target)))return {ok:false,error:'member-not-found'};
    let p=await this.ensureChatProfile(target);
    if(viewer!==target){await this.state.storage.sql.exec('UPDATE cosmic_chat_profiles SET profile_views=profile_views+1,updated_at=? WHERE username=?',Date.now(),target);p=await this.state.storage.sql.exec('SELECT * FROM cosmic_chat_profiles WHERE username=?',target).toArray()[0]||p;}
    const likes=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_chat_profile_likes WHERE username=?',target).toArray()[0]?.count)||0);
    const liked=!!(await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_profile_likes WHERE username=? AND liked_username=?',target,viewer).toArray()[0]);
    const friends=await this.chatIsFriend(viewer,target);
    const requests=await this.state.storage.sql.exec('SELECT sender,recipient FROM cosmic_chat_friend_requests WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',viewer,target,target,viewer).toArray();
    const role=await this.chatRole(target),account=await this.state.storage.sql.exec('SELECT created_at FROM accounts WHERE username=?',target).toArray()[0],level=await this.featureProgress(target);
    return {ok:true,profile:{username:target,display_name:p?.display_name||target,bio:p?.bio||'',avatar_data:p?.avatar_data||'',name_color:p?.name_color||'#c52ac5',title:p?.title||'',role,role_badge:cosmicChatRoleBadge(role),xp:level.xp,xp_breakdown:level.xp_breakdown,level:level.level,xp_into_level:level.level_xp,xp_to_next:Math.max(0,level.level_required-level.level_xp),level_required:level.level_required,progress:level.progress,messages_sent:Number(p?.messages_sent)||0,streak_days:Number(p?.streak_days)||0,profile_views:Number(p?.profile_views)||0,likes,liked,joined_at:Number(p?.joined_at||account?.created_at||0),is_self:viewer===target,friends,request_sent:requests.some(r=>r.sender===viewer&&r.recipient===target),request_received:requests.some(r=>r.sender===target&&r.recipient===viewer)}};
  }
  async chatSaveProfile(username,body) {
    const old=await this.ensureChatProfile(username);
    const display=String(body.display_name||'').trim().slice(0,32)||username,bio=String(body.bio||'').trim().slice(0,240);
    const color=/^#[0-9a-f]{6}$/i.test(String(body.name_color||''))?String(body.name_color).toLowerCase():'#c52ac5';
    const avatar=body.avatar_data===undefined?(old?.avatar_data||''):String(body.avatar_data||'');
    if(avatar.length>700*1024||(avatar&&!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(avatar)))return {ok:false,error:'invalid-image'};
    const theme=['light','dark'].includes(body.theme)?body.theme:(old?.theme||'light');
    const font=['system','rounded','mono','serif'].includes(body.font_family)?body.font_family:(old?.font_family||'system');
    const size=['small','medium','large'].includes(body.message_size)?body.message_size:(old?.message_size||'medium');
    const dm=['everyone','friends','nobody'].includes(body.dm_policy)?body.dm_policy:(old?.dm_policy||'everyone');
    const friend=['everyone','friends','nobody'].includes(body.friend_policy)?body.friend_policy:(old?.friend_policy||'everyone');
    const now=Date.now();
    await this.state.storage.sql.exec('UPDATE cosmic_chat_profiles SET display_name=?,bio=?,avatar_data=?,name_color=?,theme=?,font_family=?,message_size=?,dm_policy=?,friend_policy=?,updated_at=? WHERE username=?',display,bio,avatar,color,theme,font,size,dm,friend,now,username);
    return {ok:true,profile:{username,display_name:display,bio,name_color:color,avatar_data:avatar,theme,font_family:font,message_size:size,dm_policy:dm,friend_policy:friend}};
  }
  async chatAllowedDm(sender,recipient) {
    if(!sender||!recipient||sender===recipient)return false;
    if(await this.chatBlocked(sender,recipient))return false;
    const p=await this.ensureChatProfile(recipient);
    if(p?.dm_policy==='nobody')return false;
    if(p?.dm_policy==='friends'&&!(await this.chatIsFriend(sender,recipient)))return false;
    return true;
  }

  async chatMemberSummaries(currentUser,limit=250,search='') {
    const now=Date.now();
    const boundedLimit=Math.max(1,Math.min(5000,Math.floor(Number(limit)||250)));
    const query=String(search||'').trim().toLowerCase().slice(0,80);
    const users=await this.state.storage.sql.exec(
      "SELECT a.username FROM accounts a LEFT JOIN cosmic_chat_profiles p ON p.username=a.username WHERE a.username<>? AND (?='' OR instr(lower(a.username),?)>0 OR instr(lower(COALESCE(p.display_name,'')),?)>0 OR EXISTS (SELECT 1 FROM cosmic_chat_nicknames n WHERE n.owner_username=? AND n.target_username=a.username AND instr(lower(n.nickname),?)>0)) AND NOT EXISTS (SELECT 1 FROM cosmic_chat_site_bans sb WHERE sb.username=a.username) AND NOT EXISTS (SELECT 1 FROM cosmic_chat_bans cb WHERE cb.username=a.username) ORDER BY COALESCE((SELECT last_seen_at FROM cosmic_chat_presence WHERE cosmic_chat_presence.username=a.username),0) DESC,a.username ASC LIMIT ?",
      COSMIC_TEST_ACCOUNT,query,query,query,currentUser,query,boundedLimit
    ).toArray();
    const roles=await this.state.storage.sql.exec('SELECT username,role,expires_at FROM cosmic_chat_roles').toArray(),roleMap=new Map(roles.map(row=>[row.username,row]));
    const suspensionRows=await this.state.storage.sql.exec('SELECT username,expires_at FROM cosmic_chat_role_suspensions').toArray(),suspensions=new Map(suspensionRows.map(row=>[row.username,Number(row.expires_at)]));
    const badgeRows=await this.state.storage.sql.exec('SELECT username,badge_id FROM cosmic_chat_badges ORDER BY awarded_at DESC').toArray(),badgeMap=new Map();
    for(const row of badgeRows){if(!badgeMap.has(row.username))badgeMap.set(row.username,[]);badgeMap.get(row.username).push(row.badge_id);}
    const presenceRows=await this.state.storage.sql.exec('SELECT username,last_seen_at FROM cosmic_chat_presence').toArray(),presence=new Map(presenceRows.map(row=>[row.username,Number(row.last_seen_at)]));
    const warningRows=await this.state.storage.sql.exec('SELECT username,COUNT(*) AS count FROM cosmic_chat_warnings GROUP BY username').toArray(),warnings=new Map(warningRows.map(row=>[row.username,Number(row.count)]));
    const profileRows=await this.state.storage.sql.exec("SELECT username,display_name,name_color,title,xp,messages_sent,streak_days,CASE WHEN avatar_data<>'' THEN 1 ELSE 0 END AS has_avatar FROM cosmic_chat_profiles").toArray(),profiles=new Map(profileRows.map(row=>[row.username,row]));
    const achievementXpRows=await this.state.storage.sql.exec("SELECT username,COALESCE(SUM(xp_awarded),0) AS xp FROM cosmic_user_achievements GROUP BY username").toArray();
    const achievementXp=new Map(achievementXpRows.map(row=>[row.username,Number(row.xp)||0]));
    const adjustmentRows=await this.state.storage.sql.exec('SELECT username,COALESCE(SUM(delta),0) AS delta FROM cosmic_chat_xp_adjustments GROUP BY username').toArray();
    const xpAdjustments=new Map(adjustmentRows.map(row=>[row.username,Number(row.delta)||0]));
    const publicRows=await this.state.storage.sql.exec('SELECT username,display_name FROM cosmic_profile_public WHERE enabled=1').toArray(),publicNames=new Map(publicRows.map(row=>[row.username,row.display_name]));
    return users.map(row=>{
      const username=String(row.username||'').toLowerCase(),p=profiles.get(username),rr=roleMap.get(username);
      const role=username===COSMIC_CHAT_OWNER?'owner':(suspensions.get(username)||0)>now?'member':rr&&(!rr.expires_at||Number(rr.expires_at)>now)&&['admin','mod','temp_mod'].includes(rr.role)?rr.role:'member';
      const ids=[...(badgeMap.get(username)||[])],roleBadge=cosmicChatRoleBadge(role);if(roleBadge)ids.unshift(roleBadge.id);
      const xp=cosmicChatEffectiveXp(p?.xp,achievementXp.get(username),xpAdjustments.get(username)),level=cosmicChatLevel(xp);
      return {username,display_name:p?.display_name||publicNames.get(username)||username,name_color:p?.name_color||'#c52ac5',title:p?.title||'',has_avatar:!!p?.has_avatar,role,badges:ids,level:level.level,xp,messages_sent:Number(p?.messages_sent)||0,streak_days:Number(p?.streak_days)||0,online:!!presence.get(username)&&now-presence.get(username)<120000,warnings:warnings.get(username)||0};
    });
  }

  async chatBootstrap(auth,role) {
    const user=auth.key,now=Date.now();
    const myProfile=await this.ensureChatProfile(user);
    await this.state.storage.sql.exec(
      'INSERT INTO cosmic_chat_presence (username,last_seen_at) VALUES (?,?) ON CONFLICT(username) DO UPDATE SET last_seen_at=excluded.last_seen_at',
      user,now
    );
    const mute=await this.state.storage.sql.exec(
      'SELECT reason, expires_at FROM cosmic_chat_mutes WHERE username = ?',user
    ).toArray()[0];
    if(mute&&Number(mute.expires_at)<=now){
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_mutes WHERE username = ?',user);
    }
    const myBadges=await this.state.storage.sql.exec(
      'SELECT badge_id, awarded_by, awarded_at FROM cosmic_chat_badges WHERE username = ? ORDER BY awarded_at DESC',user
    ).toArray();
    const settingRows=await this.state.storage.sql.exec('SELECT key,value FROM cosmic_chat_settings').toArray();
    const settings=Object.fromEntries(settingRows.map(row=>[row.key,row.value]));
    const channels=COSMIC_CHAT_CHANNELS.filter(channel=>channel.id!=='mod-chat'||cosmicChatStaff(role)).map(channel=>({
      ...channel,
      locked:settings['locked:'+channel.id]==='1',
      slowmode:Number(settings['slowmode:'+channel.id]||0),
      topic:settings['topic:'+channel.id]||''
    }));
    const warnings=await this.state.storage.sql.exec(
      'SELECT id, moderator, reason, created_at FROM cosmic_chat_warnings WHERE username = ? ORDER BY created_at DESC LIMIT 20',user
    ).toArray();
    const warningCount=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_chat_warnings WHERE username = ?',user).toArray()[0]?.count)||0);
    const dmRows=await this.state.storage.sql.exec(
      "SELECT channel, MAX(created_at) AS last_message FROM cosmic_chat_messages WHERE channel LIKE 'dm:%' AND (username = ? OR recipient = ?) GROUP BY channel ORDER BY last_message DESC LIMIT 40",
      user,user
    ).toArray();
    const conversations=[];
    for(const row of dmRows){
      const peer=String(row.channel||'').split(':').slice(1).find(name=>name!==user)||'';
      if(peer&&await this.chatAccountExists(peer)&&!(await this.chatBlocked(user,peer)))conversations.push({peer,last_message:Number(row.last_message)||0});
    }
    const groups=await this.state.storage.sql.exec("SELECT g.id,g.name,g.created_by,g.created_at,g.updated_at,m.status,m.role FROM cosmic_chat_groups g JOIN cosmic_chat_group_members m ON m.group_id=g.id WHERE m.username=? AND m.status IN ('accepted','invited') ORDER BY g.updated_at DESC LIMIT 60",user).toArray();
    const communityRows=await this.state.storage.sql.exec("SELECT c.id,c.name,c.description,c.visibility,c.created_by,c.updated_at,m.role,m.status FROM cosmic_chat_communities c JOIN cosmic_chat_community_members m ON m.community_id=c.id WHERE m.username=? AND m.status='accepted' ORDER BY c.updated_at DESC LIMIT 40",user).toArray();
    const communities=[];
    for(const item of communityRows){
      const communityChannels=await this.state.storage.sql.exec('SELECT channel_id,name,topic,position FROM cosmic_chat_community_channels WHERE community_id=? ORDER BY position,channel_id LIMIT 20',item.id).toArray();
      communities.push({...item,updated_at:Number(item.updated_at)||0,channels:communityChannels});
    }
    const community_invites=await this.state.storage.sql.exec("SELECT i.id,i.community_id,i.invited_by,i.created_at,c.name FROM cosmic_chat_community_invites i JOIN cosmic_chat_communities c ON c.id=i.community_id WHERE i.invitee=? AND i.status='pending' AND i.expires_at>? ORDER BY i.created_at DESC LIMIT 30",user,now).toArray();
    // Active Community Polls for communities this account has joined.
    // Only accepted memberships are included, and voter identities are never exposed.
    const communityPollRows=await this.state.storage.sql.exec(
      "SELECT p.id,p.community_id,p.created_by,p.question,p.options,p.closes_at,p.created_at,p.status,v.option_index AS user_vote FROM cosmic_community_polls p JOIN cosmic_chat_community_members m ON m.community_id=p.community_id AND m.username=? AND m.status='accepted' LEFT JOIN cosmic_community_poll_votes v ON v.poll_id=p.id AND v.username=? WHERE p.status='open' ORDER BY p.created_at DESC LIMIT 30",
      user,user
    ).toArray();
    const communityPolls=[];
    if(communityPollRows.length){
      const pollIds=communityPollRows.map(row=>row.id);
      const placeholders=pollIds.map(()=>'?').join(',');
      const countRows=await this.state.storage.sql.exec(
        "SELECT poll_id,option_index,COUNT(*) AS count FROM cosmic_community_poll_votes WHERE poll_id IN ("+placeholders+") GROUP BY poll_id,option_index",
        ...pollIds
      ).toArray();
      for(const row of communityPollRows){
        let options=[];try{options=JSON.parse(row.options||'[]')}catch(_){}
        const counts=countRows.filter(count=>count.poll_id===row.id);
        const voteCounts=options.map((_,index)=>Number(counts.find(count=>Number(count.option_index)===index)?.count)||0);
        const isClosed=!!(row.closes_at&&Number(row.closes_at)<=now);
        communityPolls.push({
          id:row.id,community_id:row.community_id,created_by:row.created_by,
          question:row.question,options,closes_at:Number(row.closes_at)||null,
          created_at:Number(row.created_at)||0,status:row.status,
          vote_counts:voteCounts,user_vote:row.user_vote===null||row.user_vote===undefined?null:Number(row.user_vote),
          is_closed:isClosed
        });
      }
    }
    
    // Clean up expired friend presence entries periodically
    await this.state.storage.sql.exec('DELETE FROM cosmic_friend_presence WHERE expires_at < ?', now);
    
    // Get friend presence data (only for friends who have opted in)
    const friendRows=await this.state.storage.sql.exec(
      `SELECT CASE WHEN f.user_a = ? THEN f.user_b ELSE f.user_a END AS friend_username,
              fp.game_id, fp.game_name, fp.room_code, fp.last_heartbeat, fp.expires_at
       FROM cosmic_chat_friends f
       JOIN cosmic_friend_presence fp ON fp.username = (CASE WHEN f.user_a = ? THEN f.user_b ELSE f.user_a END)
       WHERE (f.user_a = ? OR f.user_b = ?) AND fp.expires_at > ?`,
      user, user, user, user, now
    ).toArray();
    
    const friendPresence = friendRows
      .filter(row => row.game_id && row.expires_at > now)
      .map(row => ({
        username: row.friend_username,
        game_id: row.game_id,
        game_name: row.game_name,
        room_code: row.room_code,
        last_heartbeat: row.last_heartbeat
      }));
    
    const progress=await this.featureProgress(user);
    const members=await this.chatMemberSummaries(user);
    const nicknameRows=await this.state.storage.sql.exec('SELECT target_username,nickname FROM cosmic_chat_nicknames WHERE owner_username=?',user).toArray();
    const personal_nicknames=Object.fromEntries(nicknameRows.map(row=>[row.target_username,row.nickname]));
    return {
      ok:true,
      user,role,role_badge:cosmicChatRoleBadge(role),
      profile:myProfile?{username:user,display_name:myProfile.display_name||user,bio:myProfile.bio||'',has_avatar:!!myProfile.avatar_data,name_color:myProfile.name_color||'#c52ac5',title:myProfile.title||'',theme:myProfile.theme||'light',font_family:myProfile.font_family||'system',message_size:myProfile.message_size||'medium',dm_policy:myProfile.dm_policy||'everyone',friend_policy:myProfile.friend_policy||'everyone',xp:progress.xp,xp_breakdown:progress.xp_breakdown,level:progress.level,xp_into_level:progress.level_xp,xp_to_next:Math.max(0,progress.level_required-progress.level_xp),level_required:progress.level_required,progress:progress.progress,messages_sent:Number(myProfile.messages_sent)||0,streak_days:Number(myProfile.streak_days)||0,profile_views:Number(myProfile.profile_views)||0,joined_at:Number(myProfile.joined_at)||now}:null,
      progress,achievement_admin:user==='thedevilangel',
      badges:myBadges.map(item=>({...item,definition:COSMIC_CHAT_BADGES.find(b=>b.id===item.badge_id)||null})),
      badge_catalog:COSMIC_CHAT_BADGES,
      channels,members,warnings,conversations,groups,communities,community_invites,personal_nicknames,
      community_polls:communityPolls,
      mute:mute&&Number(mute.expires_at)>now?mute:null,
      warning_count:warningCount,
      friend_presence: friendPresence
    };
  }



  async siteBanAppeals(request) {
    const parsed=await this.readLimitedJson(request,12*1024);
    if(!parsed.ok)return this.json({ok:false,error:parsed.error},parsed.status);
    const body=parsed.value,action=String(body.action||'submit');
    let auth=null;
    if(action==='submit'||action==='status'){
      // A ban revokes normal sessions, but the owner still needs a narrow,
      // authenticated path to submit or check an appeal. Accept only a valid
      // historical session token (even when revoked) or the original account
      // token, and only while a permanent account ban exists.
      const candidate=cosmicUsernameKey(String(body.username||''));
      const token=String(body.account_token||body.accountToken||'');
      if(!isValidCosmicUsername(candidate)||!token)return this.json({ok:false,error:'unauthorized'},401);
      const account=await this.state.storage.sql.exec('SELECT username,account_token FROM accounts WHERE username=?',candidate).toArray()[0];
      const tokenHash=await this.hashSessionToken(token);
      const session=await this.state.storage.sql.exec('SELECT id FROM account_sessions WHERE username=? AND token_hash=?',candidate,tokenHash).toArray()[0];
      if(!account||(account.account_token!==token&&!session))return this.json({ok:false,error:'unauthorized'},401);
      const ban=await this.cosmicSiteBanForUsername(candidate,request);
      if(!ban)return this.json({ok:false,error:'permanent-account-ban-not-found'},403);
      auth={key:candidate,account,session:session||null};
    }else{
      auth=await this.authenticatedAccount(request,body);
      if(!auth)return this.json({ok:false,error:'unauthorized'},401);
    }
    const user=auth.key,now=Date.now();
    if(action==='submit'){
      if(!(await this.consumeRateLimit('site-ban-appeal:'+user,2,24*60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const ban=await this.state.storage.sql.exec('SELECT created_at,reason FROM cosmic_chat_site_bans WHERE username=?',user).toArray()[0];
      if(!ban)return this.json({ok:false,error:'permanent-account-ban-not-found'},403);
      const reason=String(body.reason||'').trim().slice(0,1800);
      if(reason.length<30)return this.json({ok:false,error:'appeal-too-short'},400);
      const prior=await this.state.storage.sql.exec('SELECT id,status FROM cosmic_site_ban_appeals WHERE username=? AND ban_created_at=?',user,Number(ban.created_at)).toArray()[0];
      if(prior)return this.json({ok:false,error:'appeal-already-submitted',appeal_id:prior.id,status:prior.status},409);
      const id='appeal_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_site_ban_appeals(id,username,ban_created_at,reason,status,created_at) VALUES (?,?,?,?,'pending',?)",id,user,Number(ban.created_at),reason,now);
      await this.featureNotify('thedevilangel','site_ban_appeal','New moderation appeal','@'+user+' submitted a permanent-ban appeal. Reason: '+reason,'cosmic-features.html#notifications',{appeal_id:id,username:user,reason,ban_created_at:Number(ban.created_at)||0,appeal_created_at:now});
      return this.json({ok:true,appeal:{id,status:'pending',created_at:now},access_restored:false},201);
    }
    if(action==='status'){
      const row=await this.state.storage.sql.exec('SELECT id,status,created_at,reviewed_at,review_note FROM cosmic_site_ban_appeals WHERE username=? ORDER BY created_at DESC LIMIT 1',user).toArray()[0];
      return this.json({ok:true,appeal:row?{...row,created_at:Number(row.created_at),reviewed_at:Number(row.reviewed_at)||null}:null});
    }
    if(action==='list'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const rows=await this.state.storage.sql.exec('SELECT id,username,ban_created_at,reason,status,created_at,reviewed_at,review_note FROM cosmic_site_ban_appeals ORDER BY created_at DESC LIMIT 100').toArray();
      return this.json({ok:true,appeals:rows.map(x=>({...x,ban_created_at:Number(x.ban_created_at),created_at:Number(x.created_at),reviewed_at:Number(x.reviewed_at)||null}))});
    }
    if(action==='review'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.id||'').slice(0,100),decision=String(body.decision||''),note=String(body.note||'').trim().slice(0,1000);
      if(!id||!['uphold','overturn'].includes(decision)||note.length<10)return this.json({ok:false,error:'invalid-appeal-review'},400);
      const row=await this.state.storage.sql.exec("SELECT username,ban_created_at,status FROM cosmic_site_ban_appeals WHERE id=? AND status='pending'",id).toArray()[0];
      if(!row)return this.json({ok:false,error:'pending-appeal-not-found'},404);
      const status=decision==='overturn'?'overturned':'upheld';
      await this.state.storage.sql.exec('UPDATE cosmic_site_ban_appeals SET status=?,reviewer=?,review_note=?,reviewed_at=? WHERE id=?',status,user,note,now,id);
      if(decision==='overturn'){
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_site_bans WHERE username=? AND created_at=?',row.username,Number(row.ban_created_at));
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_bans WHERE username=?',row.username);
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_ip_bans WHERE username=?',row.username);
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_device_bans WHERE username=?',row.username);
      }
      await this.featureNotify(row.username,'site_ban_appeal_decision','Moderation appeal reviewed','Your moderation appeal has been reviewed.','/pages/lessons/lessons.html',{appeal_id:id,status});
      return this.json({ok:true,id,status,account_ban_removed:decision==='overturn'});
    }
    return this.json({ok:false,error:'unknown-appeal-action'},400);
  }

  async chatGroupAction(auth,body,action) {
    const user=auth.key,now=Date.now();
    if(action==='group-list'){
      const rows=await this.state.storage.sql.exec("SELECT g.id,g.name,g.created_by,g.created_at,g.updated_at,m.status,m.role FROM cosmic_chat_groups g JOIN cosmic_chat_group_members m ON m.group_id=g.id WHERE m.username=? AND m.status IN ('accepted','invited') ORDER BY g.updated_at DESC LIMIT 60",user).toArray();
      return this.json({ok:true,groups:rows.map(x=>({...x,created_at:Number(x.created_at),updated_at:Number(x.updated_at)}))});
    }
    if(action==='group-invites'){
      const rows=await this.state.storage.sql.exec("SELECT g.id,g.name,g.created_by,g.created_at FROM cosmic_chat_groups g JOIN cosmic_chat_group_members m ON m.group_id=g.id WHERE m.username=? AND m.status='invited' ORDER BY m.invited_at DESC LIMIT 40",user).toArray();
      return this.json({ok:true,invites:rows.map(x=>({...x,created_at:Number(x.created_at)||0}))});
    }
    const id=String(body.group_id||'').trim().slice(0,80);
    if(action==='group-create'){
      if(!(await this.consumeRateLimit('chat-group-create:'+user,5,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const name=String(body.name||'').normalize('NFC').trim().slice(0,60);
      const invited=[...new Set((Array.isArray(body.members)?body.members:[]).map(x=>cosmicUsernameKey(String(x||'').replace(/^@/,''))).filter(x=>x&&x!==user))];
      if(!name||invited.length<2||invited.length>14)return this.json({ok:false,error:'invalid-group-members',message:'Name the group and choose between two and fourteen other members.'},400);
      const groupId='group_'+crypto.randomUUID();
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_groups(id,name,created_by,created_at,updated_at) VALUES (?,?,?,?,?)',groupId,name,user,now,now);
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_group_members(group_id,username,role,status,invited_by,invited_at,joined_at) VALUES (?,?,?,'accepted',?,?,?)",groupId,user,'owner',user,now,now);
      const invitedRows=[];
      for(const target of invited){
        if(!isValidCosmicUsername(target)||!(await this.chatAccountExists(target))){await this.state.storage.sql.exec('DELETE FROM cosmic_chat_groups WHERE id=?',groupId);await this.state.storage.sql.exec('DELETE FROM cosmic_chat_group_members WHERE group_id=?',groupId);return this.json({ok:false,error:'group-member-not-found',member:target},400);}
        if(await this.chatBlocked(user,target)||await this.chatBlocked(target,user)||!(await this.chatAllowedDm(user,target))){await this.state.storage.sql.exec('DELETE FROM cosmic_chat_groups WHERE id=?',groupId);await this.state.storage.sql.exec('DELETE FROM cosmic_chat_group_members WHERE group_id=?',groupId);return this.json({ok:false,error:'group-invite-not-allowed',member:target},403);}
        await this.state.storage.sql.exec("INSERT INTO cosmic_chat_group_members(group_id,username,role,status,invited_by,invited_at) VALUES (?,?, 'member','invited',?,?)",groupId,target,user,now);
        await this.featureNotify(target,'group_dm_invite','Cosmic group invitation','You have a new group conversation invitation.','chat.html',{group_id:groupId});
        invitedRows.push(target);
      }
      return this.json({ok:true,group:{id:groupId,name,created_by:user,created_at:now,status:'accepted'},invited:invitedRows},201);
    }
    if(!id)return this.json({ok:false,error:'missing-group-id'},400);
    const group=await this.state.storage.sql.exec('SELECT id,name,created_by FROM cosmic_chat_groups WHERE id=?',id).toArray()[0];
    if(!group)return this.json({ok:false,error:'group-not-found'},404);
    const membership=await this.state.storage.sql.exec('SELECT role,status FROM cosmic_chat_group_members WHERE group_id=? AND username=?',id,user).toArray()[0];
    if(action==='group-accept'||action==='group-decline'){
      if(!membership||membership.status!=='invited')return this.json({ok:false,error:'group-invite-not-found'},404);
      const status=action==='group-accept'?'accepted':'declined';
      await this.state.storage.sql.exec('UPDATE cosmic_chat_group_members SET status=?,joined_at=?,left_at=? WHERE group_id=? AND username=?',status,action==='group-accept'?now:null,action==='group-decline'?now:null,id,user);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_groups SET updated_at=? WHERE id=?',now,id);
      if(status==='accepted')await this.featureNotify(group.created_by,'group_dm_joined','Group invitation accepted','A member accepted your group conversation invitation.','chat.html',{group_id:id});
      return this.json({ok:true,group_id:id,status});
    }
    if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'group-membership-required'},403);
    if(action==='group-leave'){
      await this.state.storage.sql.exec("UPDATE cosmic_chat_group_members SET status='left',left_at=? WHERE group_id=? AND username=?",now,id,user);
      return this.json({ok:true,left:true});
    }
    if(action==='group-rename'){
      const name=String(body.name||'').normalize('NFC').trim().slice(0,60);
      if(membership.role!=='owner'||!name)return this.json({ok:false,error:'group-owner-required'},403);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_groups SET name=?,updated_at=? WHERE id=?',name,now,id);
      return this.json({ok:true,name});
    }
    if(action==='group-invite'){
      if(membership.role!=='owner'&&membership.role!=='admin')return this.json({ok:false,error:'group-admin-required'},403);
      const target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      if(!isValidCosmicUsername(target)||target===user||!(await this.chatAccountExists(target)))return this.json({ok:false,error:'group-member-not-found'},404);
      if(await this.chatBlocked(user,target)||await this.chatBlocked(target,user)||!(await this.chatAllowedDm(user,target)))return this.json({ok:false,error:'group-invite-not-allowed'},403);
      const count=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_chat_group_members WHERE group_id=? AND status IN ('accepted','invited')",id).toArray()[0]?.n)||0);
      if(count>=15)return this.json({ok:false,error:'group-full'},409);
      const existing=await this.state.storage.sql.exec('SELECT status FROM cosmic_chat_group_members WHERE group_id=? AND username=?',id,target).toArray()[0];
      if(existing&&['accepted','invited'].includes(existing.status))return this.json({ok:false,error:'already-group-member'},409);
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_group_members(group_id,username,role,status,invited_by,invited_at,joined_at,left_at) VALUES (?,?,'member','invited',?,?,NULL,NULL) ON CONFLICT(group_id,username) DO UPDATE SET role='member',status='invited',invited_by=excluded.invited_by,invited_at=excluded.invited_at,joined_at=NULL,left_at=NULL",id,target,user,now);
      await this.featureNotify(target,'group_dm_invite','Cosmic group invitation','You have a new group conversation invitation.','chat.html',{group_id:id});
      return this.json({ok:true,invited:target});
    }
    if(action==='group-remove'){
      if(membership.role!=='owner'&&membership.role!=='admin')return this.json({ok:false,error:'group-admin-required'},403);
      const target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      const targetRow=await this.state.storage.sql.exec('SELECT role,status FROM cosmic_chat_group_members WHERE group_id=? AND username=?',id,target).toArray()[0];
      if(!targetRow||targetRow.status!=='accepted'||target===group.created_by||target===user)return this.json({ok:false,error:'invalid-group-removal'},400);
      if(membership.role==='admin'&&targetRow.role==='admin')return this.json({ok:false,error:'group-role-protected'},403);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_group_members SET status='removed',left_at=? WHERE group_id=? AND username=?",now,id,target);
      await this.featureNotify(target,'group_dm_removed','Group membership changed','You are no longer a member of a Cosmic group conversation.','chat.html',{group_id:id});
      return this.json({ok:true,removed:target});
    }
    return this.json({ok:false,error:'unknown-group-action'},400);
  }

  async chatVoiceCallAction(auth,body,action) {
    const user=auth.key,now=Date.now();
    const callId=String(body.call_id||'').trim().slice(0,100);
    if(action==='voice-call-list'){
      const rows=await this.state.storage.sql.exec("SELECT id,caller,callee,status,created_at,expires_at FROM cosmic_voice_calls WHERE (caller=? OR callee=?) AND status IN ('pending','accepted') AND expires_at>? ORDER BY created_at DESC LIMIT 10",user,user,now).toArray();
      return this.json({ok:true,calls:rows.map(row=>({...row,created_at:Number(row.created_at),expires_at:Number(row.expires_at),incoming:row.callee===user}))});
    }
    if(action==='voice-call-invite'){
      if(!(await this.consumeRateLimit('voice-call-invite:'+user,5,60*60*1000)))return this.json({ok:false,error:'voice-call-rate-limit'},429);
      const peer=cosmicUsernameKey(String(body.peer||'').replace(/^@/,''));
      if(!isValidCosmicUsername(peer)||peer===user||!(await this.chatAccountExists(peer)))return this.json({ok:false,error:'voice-call-peer-not-found'},404);
      if(!(await this.chatIsFriend(user,peer))||await this.chatBlocked(user,peer)||await this.chatBlocked(peer,user)||!(await this.chatAllowedDm(user,peer)))return this.json({ok:false,error:'voice-call-friends-only'},403);
      const existing=await this.state.storage.sql.exec("SELECT id FROM cosmic_voice_calls WHERE status IN ('pending','accepted') AND expires_at>? AND (caller IN (?,?) OR callee IN (?,?)) LIMIT 1",now,user,peer,user,peer).toArray()[0];
      if(existing)return this.json({ok:false,error:'voice-call-already-active'},409);
      const id='call_'+crypto.randomUUID(),expires=now+60*1000;
      await this.state.storage.sql.exec("INSERT INTO cosmic_voice_calls(id,caller,callee,status,created_at,updated_at,expires_at) VALUES (?,?,?,'pending',?,?,?)",id,user,peer,now,now,expires);
      await this.featureNotify(peer,'voice_call_invite','Incoming Cosmic audio call','@'+user+' is calling you in Cosmic Chat.','chat.html',{call_id:id,caller:user,expires_at:expires});
      return this.json({ok:true,call:{id,caller:user,callee:peer,status:'pending',created_at:now,expires_at:expires}},201);
    }
    if(!callId)return this.json({ok:false,error:'missing-call-id'},400);
    const call=await this.state.storage.sql.exec('SELECT id,caller,callee,status,created_at,updated_at,expires_at FROM cosmic_voice_calls WHERE id=?',callId).toArray()[0];
    if(!call)return this.json({ok:false,error:'voice-call-not-found'},404);
    if(call.caller!==user&&call.callee!==user)return this.json({ok:false,error:'voice-call-forbidden'},403);
    const peer=call.caller===user?call.callee:call.caller;
    if(await this.chatBlocked(user,peer)||await this.chatBlocked(peer,user)||!(await this.chatIsFriend(user,peer))||!(await this.chatAllowedDm(user,peer))){
      await this.state.storage.sql.exec("UPDATE cosmic_voice_calls SET status='ended',updated_at=? WHERE id=? AND status IN ('pending','accepted')",now,callId);
      await this.state.storage.sql.exec('DELETE FROM cosmic_voice_signals WHERE call_id=?',callId);
      return this.json({ok:false,error:'voice-call-access-revoked'},403);
    }
    if(Number(call.expires_at)<=now&&['pending','accepted'].includes(call.status)){
      await this.state.storage.sql.exec("UPDATE cosmic_voice_calls SET status='expired',updated_at=? WHERE id=? AND status IN ('pending','accepted')",now,callId);
      await this.state.storage.sql.exec('DELETE FROM cosmic_voice_signals WHERE call_id=?',callId);
      return this.json({ok:true,call:{...call,status:'expired'}});
    }
    if(action==='voice-call-respond'){
      if(call.callee!==user||call.status!=='pending')return this.json({ok:false,error:'voice-call-not-pending'},409);
      const accept=body.accept===true;
      const status=accept?'accepted':'declined',expires=accept?now+60*60*1000:now;
      await this.state.storage.sql.exec('UPDATE cosmic_voice_calls SET status=?,updated_at=?,expires_at=? WHERE id=? AND callee=? AND status=?',status,now,expires,callId,user,'pending');
      const updated=await this.state.storage.sql.exec('SELECT status FROM cosmic_voice_calls WHERE id=?',callId).toArray()[0];
      if(updated?.status!==status)return this.json({ok:false,error:'voice-call-state-changed'},409);
      if(accept)await this.featureNotify(call.caller,'voice_call_accepted','Cosmic audio call accepted','@'+user+' accepted your audio call.','chat.html',{call_id:callId,callee:user});
      else await this.featureNotify(call.caller,'voice_call_declined','Cosmic audio call declined','@'+user+' declined your audio call.','chat.html',{call_id:callId,callee:user});
      return this.json({ok:true,status,expires_at:expires});
    }
    if(action==='voice-call-end'){
      await this.state.storage.sql.exec("UPDATE cosmic_voice_calls SET status='ended',updated_at=?,expires_at=? WHERE id=? AND status IN ('pending','accepted')",now,now,callId);
      await this.state.storage.sql.exec('DELETE FROM cosmic_voice_signals WHERE call_id=?',callId);
      await this.featureNotify(peer,'voice_call_ended','Cosmic audio call ended','The Cosmic audio call has ended.','chat.html',{call_id:callId});
      return this.json({ok:true,ended:true});
    }
    if(action==='voice-call-ice-servers'){
      if(call.status!=='accepted'||Number(call.expires_at)<=now)return this.json({ok:false,error:'voice-call-not-active'},409);
      if(!(await this.consumeRateLimit('voice-call-ice-servers:'+callId+':'+user,4,10*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const fallback=[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}];
      const turnKeyId=String(this.env.CLOUDFLARE_TURN_KEY_ID||'').trim();
      const turnKeyApiToken=String(this.env.CLOUDFLARE_TURN_KEY_API_TOKEN||'').trim();
      if(!turnKeyId||!turnKeyApiToken)return this.json({ok:true,relayAvailable:false,relayReason:'turn-not-configured',iceServers:fallback});
      try{
        const turnResponse=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(turnKeyId)+'/credentials/generate-ice-servers',{
          method:'POST',
          headers:{'Authorization':'Bearer '+turnKeyApiToken,'Content-Type':'application/json'},
          body:JSON.stringify({ttl:7200}),
          signal:AbortSignal.timeout(8000)
        });
        if(!turnResponse.ok)return this.json({ok:true,relayAvailable:false,relayReason:'turn-credentials-unavailable',iceServers:fallback});
        const generated=await turnResponse.json();
        const iceServers=[];
        const allowedUrl=/^(?:stun:stun\.cloudflare\.com:3478|turn:turn\.cloudflare\.com:(?:3478|443)\?transport=udp|turn:turn\.cloudflare\.com:3478\?transport=tcp|turn:turn\.cloudflare\.com:80\?transport=tcp|turns:turn\.cloudflare\.com:(?:5349|443)\?transport=tcp)$/i;
        for(const entry of Array.isArray(generated?.iceServers)?generated.iceServers:[]){
          const supplied=Array.isArray(entry?.urls)?entry.urls:[entry?.urls];
          const urls=supplied.filter(value=>typeof value==='string'&&allowedUrl.test(value));
          const hasTurn=urls.some(value=>/^turns?:/i.test(value));
          if(!urls.length||(hasTurn&&(!entry.username||!entry.credential)))continue;
          const safeEntry={urls:Array.isArray(entry.urls)?urls:urls[0]};
          if(hasTurn){safeEntry.username=String(entry.username);safeEntry.credential=String(entry.credential);}
          iceServers.push(safeEntry);
        }
        const relayAvailable=iceServers.some(entry=>(Array.isArray(entry.urls)?entry.urls:[entry.urls]).some(value=>/^turns?:/i.test(value)));
        if(!relayAvailable)return this.json({ok:true,relayAvailable:false,relayReason:'turn-credentials-unavailable',iceServers:fallback});
        return this.json({ok:true,relayAvailable:true,iceServers});
      }catch(_){
        return this.json({ok:true,relayAvailable:false,relayReason:'turn-credentials-unavailable',iceServers:fallback});
      }
    }
    if(action==='voice-call-poll'){
      await this.state.storage.sql.exec('DELETE FROM cosmic_voice_signals WHERE expires_at<?',now);
      const latest=await this.state.storage.sql.exec('SELECT status,expires_at FROM cosmic_voice_calls WHERE id=?',callId).toArray()[0];
      if(latest?.status!=='accepted'||Number(latest?.expires_at)<=now)return this.json({ok:true,call:{id:callId,status:latest?.status||'ended',expires_at:Number(latest?.expires_at)||0},signals:[]});
      const rows=await this.state.storage.sql.exec('SELECT id,sender,kind,payload,created_at FROM cosmic_voice_signals WHERE call_id=? AND sender<>? AND expires_at>? ORDER BY created_at,id LIMIT 60',callId,user,now).toArray();
      const ids=rows.map(row=>row.id);
      for(const id of ids)await this.state.storage.sql.exec('DELETE FROM cosmic_voice_signals WHERE id=? AND call_id=?',id,callId);
      const signals=rows.map(row=>{let payload={};try{payload=JSON.parse(row.payload||'{}')}catch(_){}return {id:row.id,sender:row.sender,kind:row.kind,payload,created_at:Number(row.created_at)||0};});
      return this.json({ok:true,call:{id:callId,status:latest?.status||'ended',expires_at:Number(latest?.expires_at)||0},signals});
    }
    if(call.status!=='accepted'||Number(call.expires_at)<=now)return this.json({ok:false,error:'voice-call-not-active'},409);
    if(action==='voice-call-signal'){
      if(!(await this.consumeRateLimit('voice-call-signal:'+callId+':'+user,90,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const kind=String(body.kind||''),payload=body.payload;
      if(!['offer','answer','ice-candidate'].includes(kind)||!payload||typeof payload!=='object'||Array.isArray(payload))return this.json({ok:false,error:'invalid-voice-signal'},400);
      let serialized;try{serialized=JSON.stringify(payload)}catch(_){return this.json({ok:false,error:'invalid-voice-signal'},400);}
      if(serialized.length>12000)return this.json({ok:false,error:'voice-signal-too-large'},413);
      const id='vsig_'+crypto.randomUUID();
      await this.state.storage.sql.exec('INSERT INTO cosmic_voice_signals(id,call_id,sender,kind,payload,created_at,expires_at) VALUES (?,?,?,?,?,?,?)',id,callId,user,kind,serialized,now,now+5*60*1000);
      return this.json({ok:true,signal_id:id});
    }
    return this.json({ok:false,error:'unknown-voice-call-action'},400);
  }

  async chatCommunityAction(auth,body,action) {
    const user=auth.key,now=Date.now();
    const id=String(body.community_id||'').trim().slice(0,100);
    if(action==='community-list'){
      const rows=await this.state.storage.sql.exec("SELECT c.id,c.name,c.description,c.visibility,c.created_by,c.created_at,c.updated_at,m.role FROM cosmic_chat_communities c JOIN cosmic_chat_community_members m ON m.community_id=c.id WHERE m.username=? AND m.status='accepted' ORDER BY c.updated_at DESC LIMIT 40",user).toArray();
      const communities=[];
      for(const row of rows){
        const channels=await this.state.storage.sql.exec('SELECT channel_id,name,topic,position FROM cosmic_chat_community_channels WHERE community_id=? ORDER BY position,channel_id LIMIT 20',row.id).toArray();
        const members=await this.state.storage.sql.exec("SELECT username,role,joined_at FROM cosmic_chat_community_members WHERE community_id=? AND status='accepted' ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'mod' THEN 2 ELSE 3 END,joined_at LIMIT 100",row.id).toArray();
        communities.push({...row,channels,members,created_at:Number(row.created_at)||0,updated_at:Number(row.updated_at)||0});
      }
      const invites=await this.state.storage.sql.exec("SELECT i.id,i.community_id,i.invited_by,i.created_at,c.name,c.description FROM cosmic_chat_community_invites i JOIN cosmic_chat_communities c ON c.id=i.community_id WHERE i.invitee=? AND i.status='pending' AND i.expires_at>? ORDER BY i.created_at DESC LIMIT 30",user,now).toArray();
      return this.json({ok:true,communities,invites});
    }
    if(action==='community-create'){
      if(!(await this.consumeRateLimit('community-create:'+user,3,24*60*60*1000)))return this.json({ok:false,error:'community-create-rate-limit'},429);
      const name=String(body.name||'').normalize('NFC').trim().slice(0,60),description=String(body.description||'').trim().slice(0,300);
      const visibility=body.visibility==='public'?'public':'private';
      if(name.length<2)return this.json({ok:false,error:'invalid-community-name'},400);
      const count=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_chat_community_members WHERE username=? AND role='owner' AND status='accepted'",user).toArray()[0]?.n)||0);
      if(count>=5)return this.json({ok:false,error:'community-owner-limit'},409);
      const communityId='community_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_communities(id,name,description,visibility,created_by,created_at,updated_at) VALUES (?,?,?,'private',?,?,?)",communityId,name,description,user,now,now);
      if(visibility==='public')await this.state.storage.sql.exec("UPDATE cosmic_chat_communities SET visibility='public' WHERE id=?",communityId);
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_members(community_id,username,role,status,invited_by,invited_at,joined_at) VALUES (?,?,'owner','accepted',?,?,?)",communityId,user,user,now,now);
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_channels(community_id,channel_id,name,topic,position,created_at) VALUES (?,?,?,?,?,?)",communityId,'general','general','The main conversation for this community.',0,now);
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_channels(community_id,channel_id,name,topic,position,created_at) VALUES (?,?,?,?,?,?)",communityId,'announcements','announcements','Updates from community moderators.',1,now);
      return this.json({ok:true,community:{id:communityId,name,description,visibility,role:'owner',channels:[{channel_id:'general',name:'general',position:0},{channel_id:'announcements',name:'announcements',position:1}]}},201);
    }
    if(action==='community-directory'){
      const q=String(body.query||'').trim().toLowerCase().slice(0,60);
      let rows=await this.state.storage.sql.exec("SELECT id,name,description,created_by,created_at,updated_at FROM cosmic_chat_communities WHERE visibility='public' ORDER BY updated_at DESC LIMIT 50").toArray();
      if(q)rows=rows.filter(r=>String(r.name).toLowerCase().includes(q)||String(r.description).toLowerCase().includes(q));
      return this.json({ok:true,communities:rows});
    }
    if(action==='community-join-request'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const community=await this.state.storage.sql.exec('SELECT id,visibility FROM cosmic_chat_communities WHERE id=?',id).toArray()[0];
      if(!community||community.visibility!=='public')return this.json({ok:false,error:'community-not-public'},404);
      const existing=await this.state.storage.sql.exec("SELECT id FROM cosmic_chat_community_join_requests WHERE community_id=? AND requester=? AND status='pending'",id,user).toArray()[0];
      if(existing)return this.json({ok:true,status:'pending',request_id:existing.id});
      const rid='jr_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_join_requests(id,community_id,requester,status,created_at) VALUES (?,?,?,'pending',?)",rid,id,user,now);
      return this.json({ok:true,status:'pending',request_id:rid},201);
    }
    if(action==='community-join-requests'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const community=await this.state.storage.sql.exec('SELECT created_by FROM cosmic_chat_communities WHERE id=?',id).toArray()[0];
      if(!community||community.created_by!==user)return this.json({ok:false,error:'not-owner'},403);
      const rows=await this.state.storage.sql.exec("SELECT id,requester,status,created_at FROM cosmic_chat_community_join_requests WHERE community_id=? AND status='pending' ORDER BY created_at",id).toArray();
      return this.json({ok:true,requests:rows});
    }
    if(action==='community-join-decide'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const community=await this.state.storage.sql.exec('SELECT created_by FROM cosmic_chat_communities WHERE id=?',id).toArray()[0];
      if(!community||community.created_by!==user)return this.json({ok:false,error:'not-owner'},403);
      const rid=String(body.request_id||'').trim().slice(0,100);
      const req=await this.state.storage.sql.exec("SELECT id,requester FROM cosmic_chat_community_join_requests WHERE id=? AND community_id=? AND status='pending'",rid,id).toArray()[0];
      if(!req)return this.json({ok:false,error:'request-not-found'},404);
      const approve=body.approve===true;
      const newStatus=approve?'accepted':'rejected';
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_join_requests SET status=?,decided_at=?,decided_by=? WHERE id=?",[newStatus,now,user,rid]);
      if(approve){
        await this.state.storage.sql.exec("INSERT OR IGNORE INTO cosmic_chat_community_members(community_id,username,role,status,invited_by,invited_at,joined_at) VALUES (?,?, 'member','accepted',?,?,?)",id,req.requester,user,now,now);
      }
      return this.json({ok:true,status:newStatus});
    }
    if(action==='community-qa-list'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const rows=await this.state.storage.sql.exec("SELECT id,author,title,body,status,accepted_answer_id,created_at,updated_at FROM cosmic_chat_community_qa WHERE community_id=? ORDER BY created_at DESC LIMIT 50",id).toArray();
      const questions=[];
      for(const r of rows){
        const answers=await this.state.storage.sql.exec("SELECT id,author,body,upvotes,accepted,created_at FROM cosmic_chat_community_qa_answers WHERE qa_id=? ORDER BY accepted DESC,upvotes DESC,created_at",r.id).toArray();
        questions.push({...r,answers});
      }
      return this.json({ok:true,questions});
    }
    if(action==='community-qa-create'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const title=String(body.title||'').trim().slice(0,120);
      const qbody=String(body.body||'').trim().slice(0,2000);
      if(title.length<3)return this.json({ok:false,error:'invalid-qa-title'},400);
      const qid='qa_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_qa(id,community_id,author,title,body,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)",qid,id,user,title,qbody,'open',now,now);
      return this.json({ok:true,question:{id:qid,author:user,title,qbody,status:'open',answers:[]}},201);
    }
    if(action==='community-qa-answer'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const qid=String(body.qa_id||'').trim().slice(0,100);
      const q=await this.state.storage.sql.exec("SELECT id FROM cosmic_chat_community_qa WHERE id=? AND community_id=?",qid,id).toArray()[0];
      if(!q)return this.json({ok:false,error:'qa-not-found'},404);
      const abody=String(body.body||'').trim().slice(0,2000);
      if(abody.length<2)return this.json({ok:false,error:'invalid-answer'},400);
      const aid='ans_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_qa_answers(id,qa_id,author,body,upvotes,accepted,created_at) VALUES (?,?,?,?,0,0,?)",aid,qid,user,abody,now);
      return this.json({ok:true,answer:{id:aid,author:user,body:abody,upvotes:0,accepted:0,created_at:now}},201);
    }
    if(action==='community-qa-upvote'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const aid=String(body.answer_id||'').trim().slice(0,100);
      const ans=await this.state.storage.sql.exec("SELECT id,qa_id FROM cosmic_chat_community_qa_answers WHERE id=?",aid).toArray()[0];
      if(!ans)return this.json({ok:false,error:'answer-not-found'},404);
      const already=await this.state.storage.sql.exec("SELECT voter FROM cosmic_chat_community_qa_votes WHERE answer_id=? AND voter=?",aid,user).toArray()[0];
      if(already)return this.json({ok:true,already:true});
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_qa_votes(qa_id,answer_id,voter) VALUES (?,?,?)",ans.qa_id,aid,user);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_qa_answers SET upvotes=upvotes+1 WHERE id=?",aid);
      return this.json({ok:true});
    }
    if(action==='community-qa-accept'){
      if(!id)return this.json({ok:false,error:'missing-community-id'},400);
      const qid=String(body.qa_id||'').trim().slice(0,100);
      const aid=String(body.answer_id||'').trim().slice(0,100);
      const q=await this.state.storage.sql.exec("SELECT id,author FROM cosmic_chat_community_qa WHERE id=? AND community_id=?",qid,id).toArray()[0];
      if(!q||q.author!==user)return this.json({ok:false,error:'not-question-author'},403);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_qa_answers SET accepted=0 WHERE qa_id=?",qid);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_qa_answers SET accepted=1 WHERE id=? AND qa_id=?",aid,qid);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_qa SET status='answered',accepted_answer_id=?,updated_at=? WHERE id=?",aid,now,qid);
      return this.json({ok:true});
    }
    // Cosmic Handoff
    if(action==='handoff-send'){
      if(!(await this.consumeRateLimit('handoff-send:'+user,20,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const url=String(body.url||'').trim().slice(0,500);
      const title=String(body.title||'').trim().slice(0,100);
      const type=String(body.type||'').trim().slice(0,20);
      
      if(!url || !url.startsWith('https://'))return this.json({ok:false,error:'invalid-url-must-be-https'},400);
      if(!title)return this.json({ok:false,error:'missing-title'},400);
      if(!['game','youtube','guide','prxy','workspace'].includes(type))return this.json({ok:false,error:'invalid-type'},400);
      
      // Send to all of user's other devices (we'll just store one record per user for now)
      const handoffId='ho_'+crypto.randomUUID();
      const expiresAt=now+7*24*60*60*1000; // 7 days
      await this.state.storage.sql.exec(
        "INSERT INTO cosmic_handoff(id,username,title,url,type,created_at,expires_at) VALUES (?,?,?,?,?,?,?)",
        handoffId,user,title,url,type,now,expiresAt
      );
      
      return this.json({ok:true,handoff:{id:handoffId,title,url,type,expires_at:expiresAt}});
    }
    
    if(action==='handoff-list'){
      const rows=await this.state.storage.sql.exec("SELECT id,title,url,type,created_at,expires_at,read_at FROM cosmic_handoff WHERE username=? AND expires_at>? ORDER BY created_at DESC LIMIT 50",user,now).toArray();
      const handoffs=rows.map(r=>({...r,created_at:Number(r.created_at),expires_at:Number(r.expires_at),read_at:r.read_at?Number(r.read_at):null}));
      return this.json({ok:true,handoffs});
    }
    
    if(action==='handoff-mark-read'){
      const id=String(body.id||'').trim().slice(0,100);
      await this.state.storage.sql.exec("UPDATE cosmic_handoff SET read_at=? WHERE id=? AND username=?",now,id,user);
      return this.json({ok:true});
    }
    
    if(action==='handoff-dismiss'){
      const id=String(body.id||'').trim().slice(0,100);
      await this.state.storage.sql.exec("DELETE FROM cosmic_handoff WHERE id=? AND username=?",id,user);
      return this.json({ok:true,dismissed:true});
    }
    
    // Cosmic Quest Board
    if(action==='quest-board-get'){
      const weekStart=body.week_start?Number(body.week_start):Date.now()-(Date.now()%(7*24*60*60*1000));
      let quest=await this.state.storage.sql.exec('SELECT id,week_start,objectives FROM cosmic_quest_board WHERE week_start=?',weekStart).toArray()[0];
      if(!quest){
        const questId='qb_'+crypto.randomUUID();
        const objectives=[
          {id:'explore-categories',title:'Category Explorer',desc:'Open games from 3 different categories this week',target:3,type:'categories'},
          {id:'try-new-game',title:'Fresh Experience',desc:'Play a game you have never opened before',target:1,type:'new-game'},
          {id:'attend-event',title:'Community Spirit',desc:'RSVP Going to a community event',target:1,type:'event'},
          {id:'read-guide',title:'Guide Reader',desc:'Read an approved Game Guide',target:1,type:'guide'},
          {id:'complete-quiz',title:'Quiz Master',desc:'Complete a community quiz',target:1,type:'quiz'}
        ];
        const serialized=JSON.stringify(objectives);
        await this.state.storage.sql.exec('INSERT INTO cosmic_quest_board(id,week_start,objectives,created_at) VALUES (?,?,?,?)',questId,weekStart,serialized,Date.now());
        quest={id:questId,week_start:weekStart,objectives:serialized};
      }
      const rows=await this.state.storage.sql.exec('SELECT objective_id,current,completed,completed_at FROM cosmic_quest_progress WHERE username=? AND quest_id=? AND week_start=?',user,quest.id,weekStart).toArray();
      const progress={};
      for(const row of rows)progress[row.objective_id]={current:Number(row.current)||0,completed:row.completed===1,completed_at:row.completed_at};
      return this.json({ok:true,quest:{id:quest.id,week_start:quest.week_start,objectives:quest.objectives,progress}});
    }

if(action==='quest-board-update'){
      const weekStart=body.week_start?Number(body.week_start):Date.now()-(Date.now()%(7*24*60*60*1000));
      const objectiveId=String(body.objective_id||'').trim().slice(0,100);
      const increment=Math.max(1,Math.min(3,Math.floor(Number(body.increment)||1)));
      
      if(!objectiveId)return this.json({ok:false,error:'missing-objective-id'},400);
      
      // Get or create quest for this week
      let quest=await this.state.storage.sql.exec('SELECT id FROM cosmic_quest_board WHERE week_start=?',weekStart).toArray()[0];
      if(!quest){
        const questId='qb_'+crypto.randomUUID();
        await this.state.storage.sql.exec('INSERT INTO cosmic_quest_board(id,week_start,objectives,created_at) VALUES (?,?,?,?)',questId,weekStart,JSON.stringify([
          {id:'explore-categories',title:'Category Explorer',desc:'Open games from 3 different categories this week',target:3,type:'categories'},
          {id:'try-new-game',title:'Fresh Experience',desc:'Play a game you\'ve never opened before',target:1,type:'new-game'},
          {id:'attend-event',title:'Community Spirit',desc:'Attend a community event',target:1,type:'event'},
          {id:'read-guide',title:'Guide Reader',desc:'Read an approved Game Guide',target:1,type:'guide'},
          {id:'complete-quiz',title:'Quiz Master',desc:'Complete a community quiz',target:1,type:'quiz'}
        ]),now);
        quest={id:questId};
      }
      
      // Update progress
      const existing=await this.state.storage.sql.exec('SELECT current,completed FROM cosmic_quest_progress WHERE username=? AND quest_id=? AND objective_id=? AND week_start=?',user,quest.id,objectiveId,weekStart).toArray()[0];
      const targetMap={'explore-categories':3,'try-new-game':1,'attend-event':1,'read-guide':1,'complete-quiz':1};
      if(!Object.prototype.hasOwnProperty.call(targetMap,objectiveId))return this.json({ok:false,error:'invalid-objective-id'},400);
      const target=targetMap[objectiveId];
      const current=Math.min(target,(existing?.current||0)+increment);
      const completed=current>=target?1:0;
      const completedAt=completed && !existing?.completed?now:null;
      
      if(existing){
        await this.state.storage.sql.exec('UPDATE cosmic_quest_progress SET current=?,completed=?,completed_at=? WHERE username=? AND quest_id=? AND objective_id=? AND week_start=?',[current,completed,completedAt||existing.completed_at,user,quest.id,objectiveId,weekStart]);
      }else{
        await this.state.storage.sql.exec('INSERT INTO cosmic_quest_progress(username,quest_id,objective_id,current,completed,completed_at,week_start) VALUES (?,?,?,?,?,?,?)',[user,quest.id,objectiveId,current,completed,completedAt,weekStart]);
      }
      
      // Award XP for completing objectives
      if(completed && !existing?.completed){
        await this.featureCounter(user,'quest_complete',10,false);
      }
      
      return this.json({ok:true,progress:{current,completed:completed===1,target}});
    }
    
    if(!id)return this.json({ok:false,error:'missing-community-id'},400);
    const community=await this.state.storage.sql.exec('SELECT id,name,created_by,visibility FROM cosmic_chat_communities WHERE id=?',id).toArray()[0];
    if(!community)return this.json({ok:false,error:'community-not-found'},404);
    const membership=await this.state.storage.sql.exec('SELECT role,status FROM cosmic_chat_community_members WHERE community_id=? AND username=?',id,user).toArray()[0];
    if(action==='community-accept'||action==='community-decline'){
      const inviteId=String(body.invite_id||'').trim().slice(0,100);
      const invite=await this.state.storage.sql.exec("SELECT id FROM cosmic_chat_community_invites WHERE id=? AND community_id=? AND invitee=? AND status='pending' AND expires_at>?",inviteId,id,user,now).toArray()[0];
      if(!invite)return this.json({ok:false,error:'community-invite-not-found'},404);
      const status=action==='community-accept'?'accepted':'declined';
      await this.state.storage.sql.exec('UPDATE cosmic_chat_community_invites SET status=? WHERE id=?',status,inviteId);
      if(status==='accepted'){
        await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_members(community_id,username,role,status,invited_by,invited_at,joined_at) VALUES (?,?,'member','accepted',?,?,?) ON CONFLICT(community_id,username) DO UPDATE SET role='member',status='accepted',invited_by=excluded.invited_by,invited_at=excluded.invited_at,joined_at=excluded.joined_at",id,user,community.created_by,now,now);
        await this.state.storage.sql.exec('UPDATE cosmic_chat_communities SET updated_at=? WHERE id=?',now,id);
        await this.featureNotify(community.created_by,'community_member_joined','Community invitation accepted','@'+user+' joined '+community.name+'.','chat.html',{community_id:id,member:user});
      }
      return this.json({ok:true,status,community_id:id});
    }
    if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'community-membership-required'},403);
    const isOwner=membership.role==='owner'||community.created_by===user;
    const canManage=membership.role==='owner'||membership.role==='admin';
    const canModerate=canManage||membership.role==='mod';
    if(action==='community-invite'){
      if(!canManage)return this.json({ok:false,error:'community-admin-required'},403);
      if(!(await this.consumeRateLimit('community-invite:'+user,30,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      if(!isValidCosmicUsername(target)||target===user||!(await this.chatAccountExists(target)))return this.json({ok:false,error:'community-member-not-found'},404);
      if(!(await this.chatIsFriend(user,target))||!(await this.chatAllowedDm(user,target)))return this.json({ok:false,error:'community-friends-only-invites'},403);
      if(await this.chatBlocked(user,target)||await this.chatBlocked(target,user))return this.json({ok:false,error:'community-invite-blocked'},403);
      const existing=await this.state.storage.sql.exec("SELECT status FROM cosmic_chat_community_members WHERE community_id=? AND username=?",id,target).toArray()[0];
      if(existing?.status==='accepted')return this.json({ok:false,error:'already-community-member'},409);
      if(existing?.status==='invited'){
        const pending=await this.state.storage.sql.exec("SELECT id FROM cosmic_chat_community_invites WHERE community_id=? AND invitee=? AND status='pending' AND expires_at>? LIMIT 1",id,target,now).toArray()[0];
        if(pending)return this.json({ok:false,error:'community-invite-already-pending'},409);
      }
      const activeCount=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_chat_community_members WHERE community_id=? AND status='accepted'",id).toArray()[0]?.n)||0);
      if(activeCount>=100)return this.json({ok:false,error:'community-member-limit'},409);
      const inviteId='cinvite_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_invites(id,community_id,invitee,invited_by,status,created_at,expires_at) VALUES (?,?,?,?,'pending',?,?)",inviteId,id,target,user,now,now+7*24*60*60*1000);
      await this.state.storage.sql.exec("INSERT INTO cosmic_chat_community_members(community_id,username,role,status,invited_by,invited_at) VALUES (?,?,'member','invited',?,?) ON CONFLICT(community_id,username) DO UPDATE SET role='member',status='invited',invited_by=excluded.invited_by,invited_at=excluded.invited_at,joined_at=NULL",id,target,user,now);
      await this.featureNotify(target,'community_invite','Cosmic Community invitation','You were invited to join '+community.name+'.','chat.html',{community_id:id,invite_id:inviteId,invited_by:user});
      return this.json({ok:true,invite_id:inviteId,invited:target});
    }
    if(action==='community-channel-create'){
      if(!canManage)return this.json({ok:false,error:'community-admin-required'},403);
      const name=String(body.name||'').trim().toLowerCase().replace(/^#/,'').slice(0,32);
      const topic=String(body.topic||'').trim().slice(0,160);
      const permission=['general','moderators','announcements','readonly'].includes(body.permission)?body.permission:'general';
      const channelId=name.replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
      if(channelId.length<2||! /^[a-z0-9][a-z0-9-]{1,31}$/.test(channelId))return this.json({ok:false,error:'invalid-community-channel'},400);
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS n FROM cosmic_chat_community_channels WHERE community_id=?',id).toArray()[0]?.n)||0);
      if(count>=20)return this.json({ok:false,error:'community-channel-limit'},409);
      const existing=await this.state.storage.sql.exec('SELECT channel_id FROM cosmic_chat_community_channels WHERE community_id=? AND channel_id=?',id,channelId).toArray()[0];
      if(existing)return this.json({ok:false,error:'community-channel-exists'},409);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_community_channels(community_id,channel_id,name,topic,position,permission,created_at) VALUES (?,?,?,?,?,?,?)',id,channelId,name,topic,count,permission,now);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_communities SET updated_at=? WHERE id=?',now,id);
      return this.json({ok:true,channel:{channel_id:channelId,name,topic,position:count}});
    }
    if(action==='community-role-set'){
      if(!canManage)return this.json({ok:false,error:'community-admin-required'},403);
      const target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      const role=String(body.role||'member');
      if(!['admin','mod','member'].includes(role)||!target||target===community.created_by)return this.json({ok:false,error:'invalid-community-role'},400);
      const targetRow=await this.state.storage.sql.exec("SELECT role,status FROM cosmic_chat_community_members WHERE community_id=? AND username=?",id,target).toArray()[0];
      if(!targetRow||targetRow.status!=='accepted')return this.json({ok:false,error:'community-member-not-found'},404);
      if(membership.role==='admin'&&['owner','admin'].includes(targetRow.role))return this.json({ok:false,error:'community-role-protected'},403);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_community_members SET role=? WHERE community_id=? AND username=?',role,id,target);
      return this.json({ok:true,member:target,role});
    }
    if(action==='community-member-remove'){
      if(!canManage)return this.json({ok:false,error:'community-admin-required'},403);
      const target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      const targetRow=await this.state.storage.sql.exec("SELECT role,status FROM cosmic_chat_community_members WHERE community_id=? AND username=?",id,target).toArray()[0];
      if(!targetRow||targetRow.status!=='accepted'||target===community.created_by||target===user)return this.json({ok:false,error:'invalid-community-removal'},400);
      if(membership.role==='admin'&&['owner','admin'].includes(targetRow.role))return this.json({ok:false,error:'community-role-protected'},403);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_members SET status='removed' WHERE community_id=? AND username=?",id,target);
      await this.featureNotify(target,'community_member_removed','Community membership changed','You are no longer a member of '+community.name+'.','chat.html',{community_id:id});
      return this.json({ok:true,removed:target});
    }
    if(action==='community-rename'){
      if(!canManage)return this.json({ok:false,error:'community-admin-required'},403);
      const name=String(body.name||'').normalize('NFC').trim().slice(0,60),description=String(body.description||'').trim().slice(0,300);
      if(name.length<2)return this.json({ok:false,error:'invalid-community-name'},400);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_communities SET name=?,description=?,updated_at=? WHERE id=?',name,description,now,id);
      return this.json({ok:true,name,description});
    }
    if(action==='community-leave'){
      if(isOwner)return this.json({ok:false,error:'community-owner-cannot-leave'},409);
      await this.state.storage.sql.exec("UPDATE cosmic_chat_community_members SET status='left' WHERE community_id=? AND username=?",id,user);
      return this.json({ok:true,left:true});
    }
    
    // Community Events
    if(action==='community-event-create'){
      if(!canModerate)return this.json({ok:false,error:'community-admin-required'},403);
      if(!(await this.consumeRateLimit('community-event-create:'+user,10,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const title=String(body.title||'').normalize('NFC').trim().slice(0,120);
      const description=String(body.description||'').trim().slice(0,2000);
      const startTime=Number(body.start_time);
      const endTime=body.end_time?Number(body.end_time):null;
      const timeZone=String(body.time_zone||'UTC').slice(0,64);
      const featuredGameId=body.featured_game_id?String(body.featured_game_id).trim().slice(0,128):null;
      const featuredGameName=body.featured_game_name?String(body.featured_game_name).trim().slice(0,128):null;
      const roomCode=body.room_code?String(body.room_code).trim().toUpperCase().slice(0,8):null;
      const attendanceLimit=body.attendance_limit?Math.max(1,Math.min(1000,Number(body.attendance_limit))):null;
      
      if(!title||title.length<2)return this.json({ok:false,error:'invalid-event-title'},400);
      if(!startTime||startTime<=now)return this.json({ok:false,error:'invalid-start-time'},400);
      if(endTime && endTime<=startTime)return this.json({ok:false,error:'invalid-end-time'},400);
      
      const eventId='evt_'+crypto.randomUUID();
      await this.state.storage.sql.exec(
        "INSERT INTO cosmic_community_events(id,community_id,created_by,title,description,start_time,end_time,time_zone,featured_game_id,featured_game_name,room_code,attendance_limit,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        eventId,id,user,title,description,startTime,endTime,timeZone,featuredGameId,featuredGameName,roomCode,attendanceLimit,now,now
      );
      await this.state.storage.sql.exec('UPDATE cosmic_chat_communities SET updated_at=? WHERE id=?',now,id);
      
      // Notify community members
      const members=await this.state.storage.sql.exec("SELECT username FROM cosmic_chat_community_members WHERE community_id=? AND status='accepted' AND username<>?",id,user).toArray();
      for(const member of members){
        await this.featureNotify(member.username,'community_event_created','New community event',title,'chat.html',{community_id:id,event_id:eventId});
      }
      
      return this.json({ok:true,event:{id:eventId,community_id:id,created_by:user,title,description,start_time:startTime,end_time:endTime,time_zone:timeZone,featured_game_id:featuredGameId,featured_game_name:featuredGameName,room_code:roomCode,attendance_limit:attendanceLimit,created_at:now,updated_at:now}},201);
    }
    
    if(action==='community-event-list'){
      if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'community-membership-required'},403);
      const includePast=body.include_past===true;
      const timeFilter=includePast?'':'AND start_time > ?';
      const params=[id];
      if(!includePast)params.push(now);
      params.push(50);
      const rows=await this.state.storage.sql.exec(
        `SELECT id,community_id,created_by,title,description,start_time,end_time,time_zone,featured_game_id,featured_game_name,room_code,attendance_limit,created_at,updated_at FROM cosmic_community_events WHERE community_id=? ${timeFilter} ORDER BY start_time ASC LIMIT ?`,
        ...params
      ).toArray();
      
      // Get RSVP counts for each event
      const events=[];
      for(const row of rows){
        const rsvps=await this.state.storage.sql.exec("SELECT status,COUNT(*) AS count FROM cosmic_community_event_rsvps WHERE event_id=? GROUP BY status",row.id).toArray();
        const rsvpCounts={going:0,maybe:0,not_going:0};
        for(const r of rsvps){
          if(r.status==='going')rsvpCounts.going=r.count;
          else if(r.status==='maybe')rsvpCounts.maybe=r.count;
          else if(r.status==='not_going')rsvpCounts.not_going=r.count;
        }
        const userRsvp=await this.state.storage.sql.exec("SELECT status FROM cosmic_community_event_rsvps WHERE event_id=? AND username=?",row.id,user).toArray()[0];
        const atCapacity=row.attendance_limit && rsvpCounts.going>=row.attendance_limit;
        events.push({...row,start_time:Number(row.start_time),end_time:row.end_time?Number(row.end_time):null,attendance_limit:row.attendance_limit,rsvp_counts:rsvpCounts,user_rsvp:userRsvp?.status||null,at_capacity:atCapacity});
      }
      
      return this.json({ok:true,events});
    }
    
    if(action==='community-event-rsvp'){
      if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'community-membership-required'},403);
      if(!(await this.consumeRateLimit('community-event-rsvp:'+user,20,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const eventId=String(body.event_id||'').trim().slice(0,100);
      const status=String(body.status||'').trim();
      if(!['going','maybe','not_going'].includes(status))return this.json({ok:false,error:'invalid-rsvp-status'},400);
      
      const event=await this.state.storage.sql.exec('SELECT id,community_id,attendance_limit FROM cosmic_community_events WHERE id=?',eventId).toArray()[0];
      if(!event||event.community_id!==id)return this.json({ok:false,error:'event-not-found'},404);
      
      // Check capacity if going
      if(status==='going' && event.attendance_limit){
        const goingCount=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_community_event_rsvps WHERE event_id=? AND status='going'",eventId).toArray()[0]?.n)||0);
        if(goingCount>=event.attendance_limit){
          const existing=await this.state.storage.sql.exec("SELECT status FROM cosmic_community_event_rsvps WHERE event_id=? AND username=?",eventId,user).toArray()[0];
          if(!existing || existing.status!=='going'){
            return this.json({ok:false,error:'event-at-capacity'},409);
          }
        }
      }
      
      const existing=await this.state.storage.sql.exec("SELECT status FROM cosmic_community_event_rsvps WHERE event_id=? AND username=?",eventId,user).toArray()[0];
      if(existing){
        await this.state.storage.sql.exec("UPDATE cosmic_community_event_rsvps SET status=?,created_at=? WHERE event_id=? AND username=?",status,now,eventId,user);
      }else{
        await this.state.storage.sql.exec("INSERT INTO cosmic_community_event_rsvps(event_id,username,status,created_at) VALUES (?,?,?,?)",eventId,user,status,now);
      }
      
      return this.json({ok:true,status});
    }
    
    if(action==='community-event-rsvp-list'){
      if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'community-membership-required'},403);
      const eventId=String(body.event_id||'').trim().slice(0,100);
      const event=await this.state.storage.sql.exec('SELECT id FROM cosmic_community_events WHERE id=? AND community_id=?',eventId,id).toArray()[0];
      if(!event)return this.json({ok:false,error:'event-not-found'},404);
      
      const rows=await this.state.storage.sql.exec("SELECT username,status,created_at FROM cosmic_community_event_rsvps WHERE event_id=? ORDER BY created_at",eventId).toArray();
      const rsvps=[];
      for(const row of rows){
        const profile=await this.state.storage.sql.exec('SELECT display_name,name_color FROM cosmic_chat_profiles WHERE username=?',row.username).toArray()[0];
        rsvps.push({username:row.username,display_name:profile?.display_name||row.username,name_color:profile?.name_color||'#c52ac5',status:row.status,created_at:Number(row.created_at)});
      }
      
      return this.json({ok:true,rsvps});
    }
    
    // Community Polls
    if(action==='community-poll-create'){
      if(!canModerate)return this.json({ok:false,error:'community-admin-required'},403);
      if(!(await this.consumeRateLimit('community-poll-create:'+user,5,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const question=String(body.question||'').normalize('NFC').trim().slice(0,200);
      const options=Array.isArray(body.options)?body.options.slice(0,8).map(o=>String(o||'').trim().slice(0,60)).filter(Boolean):[];
      const closesAt=body.closes_at?Number(body.closes_at):null;
      
      if(!question||question.length<3)return this.json({ok:false,error:'invalid-poll-question'},400);
      if(options.length<2)return this.json({ok:false,error:'poll-needs-2-options'},400);
      if(options.length>8)return this.json({ok:false,error:'poll-max-8-options'},400);
      if(closesAt && closesAt<=now)return this.json({ok:false,error:'invalid-poll-close-time'},400);
      
      const pollId='poll_'+crypto.randomUUID();
      await this.state.storage.sql.exec(
        "INSERT INTO cosmic_community_polls(id,community_id,created_by,question,options,closes_at,created_at,updated_at,status) VALUES (?,?,?,?,?,?,?,?,'open')",
        pollId,id,user,question,JSON.stringify(options),closesAt,now,now
      );
      await this.state.storage.sql.exec('UPDATE cosmic_chat_communities SET updated_at=? WHERE id=?',now,id);
      
      // Notify community members
      const members=await this.state.storage.sql.exec("SELECT username FROM cosmic_chat_community_members WHERE community_id=? AND status='accepted' AND username<>?",id,user).toArray();
      for(const member of members){
        await this.featureNotify(member.username,'community_poll_created','New community poll',question,'chat.html',{community_id:id,poll_id:pollId});
      }
      
      return this.json({ok:true,poll:{id:pollId,community_id:id,created_by:user,question,options,closes_at:closesAt,created_at:now,updated_at:now,status:'open'}},201);
    }
    
    if(action==='community-poll-list'){
      if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'community-membership-required'},403);
      const includeClosed=body.include_closed===true;
      const statusFilter=includeClosed?'':"AND status='open'";
      const rows=await this.state.storage.sql.exec(
        `SELECT id,community_id,created_by,question,options,closes_at,created_at,updated_at,status FROM cosmic_community_polls WHERE community_id=? ${statusFilter} ORDER BY created_at DESC LIMIT 50`,
        id
      ).toArray();
      
      const polls=[];
      for(const row of rows){
        const options=JSON.parse(row.options||'[]');
        // Get vote counts
        const votes=await this.state.storage.sql.exec("SELECT option_index,COUNT(*) AS count FROM cosmic_community_poll_votes WHERE poll_id=? GROUP BY option_index",row.id).toArray();
        const voteCounts=options.map((_,i)=>votes.find(v=>v.option_index===i)?.count||0);
        const userVote=await this.state.storage.sql.exec("SELECT option_index FROM cosmic_community_poll_votes WHERE poll_id=? AND username=?",row.id,user).toArray()[0];
        const isClosed=row.status==='closed' || (row.closes_at && row.closes_at<=now);
        polls.push({...row,options,vote_counts:voteCounts,user_vote:userVote?.option_index??null,is_closed:isClosed});
      }
      
      return this.json({ok:true,polls});
    }
    
    if(action==='community-poll-vote'){
      if(!membership||membership.status!=='accepted')return this.json({ok:false,error:'community-membership-required'},403);
      if(!(await this.consumeRateLimit('community-poll-vote:'+user,10,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const pollId=String(body.poll_id||'').trim().slice(0,100);
      const optionIndex=Number(body.option_index);
      
      const poll=await this.state.storage.sql.exec('SELECT id,community_id,closes_at,status FROM cosmic_community_polls WHERE id=?',pollId).toArray()[0];
      if(!poll||poll.community_id!==id)return this.json({ok:false,error:'poll-not-found'},404);
      if(poll.status==='closed')return this.json({ok:false,error:'poll-closed'},409);
      if(poll.closes_at && poll.closes_at<=now){
        await this.state.storage.sql.exec("UPDATE cosmic_community_polls SET status='closed' WHERE id=?",pollId);
        return this.json({ok:false,error:'poll-closed'},409);
      }
      if(optionIndex<0 || optionIndex>=JSON.parse(poll.options||'[]').length)return this.json({ok:false,error:'invalid-option'},400);
      
      const existing=await this.state.storage.sql.exec("SELECT option_index FROM cosmic_community_poll_votes WHERE poll_id=? AND username=?",pollId,user).toArray()[0];
      if(existing)return this.json({ok:false,error:'already-voted'},409);
      await this.state.storage.sql.exec("INSERT INTO cosmic_community_poll_votes(poll_id,username,option_index,created_at) VALUES (?,?,?,?)",pollId,user,optionIndex,now);
      
      return this.json({ok:true,voted:optionIndex});
    }
    
    if(action==='community-poll-close'){
      if(!canModerate)return this.json({ok:false,error:'community-admin-required'},403);
      const pollId=String(body.poll_id||'').trim().slice(0,100);
      const poll=await this.state.storage.sql.exec('SELECT id,community_id,status FROM cosmic_community_polls WHERE id=?',pollId).toArray()[0];
      if(!poll||poll.community_id!==id)return this.json({ok:false,error:'poll-not-found'},404);
      if(poll.status==='closed')return this.json({ok:true,already_closed:true});
      await this.state.storage.sql.exec("UPDATE cosmic_community_polls SET status='closed',updated_at=? WHERE id=?",now,pollId);
      return this.json({ok:true,closed:true});
    }
    
    return this.json({ok:false,error:'unknown-community-action'},400);
  }

  async chatReadMessages(auth,role,channelInput,peerInput,beforeInput=null) {
    const user=auth.key;
    let channel=String(channelInput||'general').slice(0,120),peer='',group=null,community=null;
    if(channel.startsWith('group:')){
      const groupId=channel.slice(6);
      group=await this.state.storage.sql.exec('SELECT id,name,created_by FROM cosmic_chat_groups WHERE id=?',groupId).toArray()[0];
      const membership=await this.state.storage.sql.exec("SELECT status FROM cosmic_chat_group_members WHERE group_id=? AND username=?",groupId,user).toArray()[0];
      if(!group||!membership||membership.status!=='accepted')return {ok:false,error:'group-membership-required'};
    } else if(channel.startsWith('community:')){
      const parts=channel.split(':');
      const communityId=String(parts[1]||'').slice(0,100),channelId=String(parts[2]||'').slice(0,40);
      if(parts.length!==3||!communityId||!channelId)return {ok:false,error:'invalid-community-channel'};
      community=await this.state.storage.sql.exec('SELECT id,name,created_by,visibility FROM cosmic_chat_communities WHERE id=?',communityId).toArray()[0];
      const membership=await this.state.storage.sql.exec("SELECT role,status FROM cosmic_chat_community_members WHERE community_id=? AND username=?",communityId,user).toArray()[0];
      const communityChannel=await this.state.storage.sql.exec('SELECT channel_id,name,topic,position FROM cosmic_chat_community_channels WHERE community_id=? AND channel_id=?',communityId,channelId).toArray()[0];
      if(!community||community.visibility!=='private'||!membership||membership.status!=='accepted'||!communityChannel)return {ok:false,error:'community-membership-required'};
      community={...community,role:membership.role,channel:communityChannel};
    } else if(channel==='dm'||channel.startsWith('dm:')){
      peer=String(peerInput||'').trim().replace(/^@/,'').toLowerCase();
      if(!peer||peer===user||!(await this.chatAccountExists(peer)))return {ok:false,error:'dm-user-not-found'};
      if(await this.chatBlocked(user,peer))return {ok:false,error:'dm-blocked'};
      if(!(await this.chatAllowedDm(user,peer)))return {ok:false,error:'dm-disabled'};
      channel='dm:'+([user,peer].sort().join(':'));
    } else if(!COSMIC_CHAT_CHANNELS.some(item=>item.id===channel)){
      return {ok:false,error:'unknown-channel'};
    }
    if(channel==='mod-chat'&&!cosmicChatStaff(role))return {ok:false,error:'staff-channel-required'};
    let rows;
    const beforeCreated=Number(beforeInput?.created_at||0);
    const beforeId=String(beforeInput?.id||'').slice(0,80);
    if(beforeCreated>0&&beforeId){
      rows=await this.state.storage.sql.exec(
        'SELECT id,channel,username,recipient,content,created_at,edited_at,deleted_at,pinned,reply_to,is_system,CASE WHEN attachment IS NOT NULL THEN 1 ELSE 0 END AS has_attachment FROM cosmic_chat_messages WHERE channel = ? AND deleted_at IS NULL AND (created_at < ? OR (created_at = ? AND id < ?)) ORDER BY created_at DESC,id DESC LIMIT 80',
        channel,beforeCreated,beforeCreated,beforeId
      ).toArray();
    }else{
      rows=await this.state.storage.sql.exec(
        'SELECT id,channel,username,recipient,content,created_at,edited_at,deleted_at,pinned,reply_to,is_system,CASE WHEN attachment IS NOT NULL THEN 1 ELSE 0 END AS has_attachment FROM cosmic_chat_messages WHERE channel = ? AND deleted_at IS NULL ORDER BY created_at DESC,id DESC LIMIT 80',
        channel
      ).toArray();
    }
    rows.reverse();
    const ids=rows.map(row=>row.id);
    const reactionsByMessage=new Map();
    if(ids.length){
      const placeholders=ids.map(()=>'?').join(',');
      const reactions=await this.state.storage.sql.exec(
        'SELECT message_id,username,emoji FROM cosmic_chat_reactions WHERE message_id IN ('+placeholders+')',...ids
      ).toArray();
      for(const reaction of reactions){
        if(!reactionsByMessage.has(reaction.message_id))reactionsByMessage.set(reaction.message_id,new Map());
        const map=reactionsByMessage.get(reaction.message_id);
        if(!map.has(reaction.emoji))map.set(reaction.emoji,{emoji:reaction.emoji,count:0,mine:false});
        const item=map.get(reaction.emoji);item.count++;if(reaction.username===user)item.mine=true;
      }
    }
    const roleRows=await this.state.storage.sql.exec(
      'SELECT username,role,expires_at FROM cosmic_chat_roles'
    ).toArray();
    const roles=new Map(roleRows.map(row=>[row.username,row]));
    const suspensionRows=await this.state.storage.sql.exec('SELECT username,expires_at FROM cosmic_chat_role_suspensions').toArray();
    const suspensionMap=new Map(suspensionRows.map(row=>[row.username,Number(row.expires_at)]));
    const messageUsers=[...new Set(rows.map(row=>row.username).filter(name=>name!=='cosmic-system'))];
    const badgeRows=messageUsers.length?await this.state.storage.sql.exec(
      'SELECT username,badge_id FROM cosmic_chat_badges WHERE username IN ('+messageUsers.map(()=>'?').join(',')+')',
      ...messageUsers
    ).toArray():[];
    const badgeMap=new Map();
    for(const item of badgeRows){if(!badgeMap.has(item.username))badgeMap.set(item.username,[]);badgeMap.get(item.username).push(item.badge_id);}
    const profileRows=messageUsers.length?await this.state.storage.sql.exec("SELECT username,display_name,name_color,title,CASE WHEN avatar_data<>'' THEN 1 ELSE 0 END AS has_avatar,xp FROM cosmic_chat_profiles WHERE username IN ("+messageUsers.map(()=>'?').join(',')+")",...messageUsers).toArray():[];
    const profileMap=new Map(profileRows.map(row=>[row.username,row]));
    const achievementXpRows=messageUsers.length?await this.state.storage.sql.exec(
      'SELECT username,COALESCE(SUM(xp_awarded),0) AS xp FROM cosmic_user_achievements WHERE username IN ('+messageUsers.map(()=>'?').join(',')+') GROUP BY username',
      ...messageUsers
    ).toArray():[];
    const achievementXpMap=new Map(achievementXpRows.map(row=>[row.username,Number(row.xp)||0]));
    const xpAdjustmentRows=messageUsers.length?await this.state.storage.sql.exec('SELECT username,COALESCE(SUM(delta),0) AS delta FROM cosmic_chat_xp_adjustments WHERE username IN ('+messageUsers.map(()=>'?').join(',')+') GROUP BY username',...messageUsers).toArray():[];
    const xpAdjustmentMap=new Map(xpAdjustmentRows.map(row=>[row.username,Number(row.delta)||0]));
    const levelMap=new Map(messageUsers.map(name=>[name,cosmicChatEffectiveXp(profileMap.get(name)?.xp,achievementXpMap.get(name),xpAdjustmentMap.get(name))]));
    const publicRows=messageUsers.length?await this.state.storage.sql.exec('SELECT username,display_name FROM cosmic_profile_public WHERE enabled=1 AND username IN ('+messageUsers.map(()=>'?').join(',')+')',...messageUsers).toArray():[];
    const publicMap=new Map(publicRows.map(row=>[row.username,row.display_name]));
    const messages=rows.map(row=>{
      const name=String(row.username||'');
      const roleRow=roles.get(name),profile=profileMap.get(name);
      const messageRole=name===COSMIC_CHAT_OWNER?'owner':(suspensionMap.get(name)||0)>Date.now()?'member':roleRow&&(!roleRow.expires_at||Number(roleRow.expires_at)>Date.now())&&['admin','mod','temp_mod'].includes(roleRow.role)?roleRow.role:'member';
      const roleBadge=cosmicChatRoleBadge(messageRole);
      const idsForUser=[...(badgeMap.get(name)||[])];
      if(roleBadge)idsForUser.unshift(roleBadge.id);
      return {
        id:row.id,channel:row.channel,username:name,display_name:profile?.display_name||publicMap.get(name)||name,name_color:profile?.name_color||'#c52ac5',title:profile?.title||'',has_avatar:!!profile?.has_avatar,level:cosmicChatLevel(levelMap.get(name)||0).level,xp:levelMap.get(name)||0,content:row.content,has_attachment:!!row.has_attachment,created_at:Number(row.created_at),
        edited_at:row.edited_at?Number(row.edited_at):null,pinned:!!row.pinned,reply_to:row.reply_to||'',
        is_system:!!row.is_system,role:messageRole,badges:idsForUser,
        reactions:[...(reactionsByMessage.get(row.id)?.values()||[])]
      };
    });
    return {ok:true,channel,peer:peer||null,group:group?{id:group.id,name:group.name,created_by:group.created_by}:null,community:community?{id:community.id,name:community.name,created_by:community.created_by,role:community.role,channel:community.channel}:null,messages,slowmode:Number((await this.state.storage.sql.exec(
      'SELECT value FROM cosmic_chat_settings WHERE key = ?', 'slowmode:'+channel
    ).toArray()[0]?.value)||0),locked:(await this.state.storage.sql.exec(
      'SELECT value FROM cosmic_chat_settings WHERE key = ?', 'locked:'+channel
    ).toArray()[0]?.value)==='1',topic:(await this.state.storage.sql.exec(
      'SELECT value FROM cosmic_chat_settings WHERE key = ?', 'topic:'+channel
    ).toArray()[0]?.value)||''};
  }

  async chatRunCommand(auth,role,channel,raw) {
    const actor=auth.key;
    const parts=String(raw||'').trim().split(/\s+/);
    const command=(parts.shift()||'').replace(/^\//,'').toLowerCase();
    const args=parts;
    const remainder=String(raw||'').trim().replace(/^\S+\s*/,'');
    const reply=(message,extra={})=>({ok:true,command:true,system_message:String(message||'').slice(0,1500),...extra});
    const isOwner=role==='owner';
    const isAdmin=role==='admin';
    const isStaff=cosmicChatStaff(role);
    const canMod=role==='owner'||role==='admin'||role==='mod';
    const targetKey=rawName=>cosmicUsernameKey(String(rawName||'').normalize('NFC').trim().replace(/^@/,''));
    const authorizeTarget=async(username,consumed=1)=>{
      const target=targetKey(username);
      if(!target||!isValidCosmicUsername(target))return {error:'I could not find that Cosmic account.'};
      if(target===COSMIC_CHAT_OWNER&&actor!==COSMIC_CHAT_OWNER)return {error:'The owner account is protected.'};
      const targetRole=await this.chatRole(target);
      if(target!==actor&&!(await this.chatRoleCanTouch(role,targetRole)))return {error:'Your role cannot moderate that member.'};
      return {key:target,role:targetRole,consumed};
    };
    const resolveTarget=async(rawName)=>{
      const key=targetKey(rawName);
      const row=this.state.storage.sql.exec('SELECT username FROM accounts WHERE username=? COLLATE NOCASE',key).toArray()[0];
      return row?authorizeTarget(row.username,1):{error:'I could not find that Cosmic account.'};
    };
    const resolveTargetArgs=async(tokens)=>{
      const values=Array.isArray(tokens)?tokens.map(String):[];
      if(!values.length)return {error:'I could not find that Cosmic account.'};
      const joined=values.join(' '),quoted=/^"([^"]+)"(?:\s+|$)/.exec(joined);
      if(quoted){
        const consumed=quoted[0].trim().split(/\s+/).length;
        const row=this.state.storage.sql.exec('SELECT username FROM accounts WHERE username=? COLLATE NOCASE',targetKey(quoted[1])).toArray()[0];
        if(row)return authorizeTarget(row.username,consumed);
      }
      for(let count=values.length;count>=1;count--){
        const key=targetKey(values.slice(0,count).join(' ').replace(/^"|"$/g,''));
        const row=this.state.storage.sql.exec('SELECT username FROM accounts WHERE username=? COLLATE NOCASE',key).toArray()[0];
        if(row)return authorizeTarget(row.username,count);
      }
      return {error:'I could not find that Cosmic account.'};
    };
    const announceSystem=message=>this.chatAppendSystem('general','🛡️ '+String(message||'').slice(0,900));
    const log=async(action,target,reason='',details='')=>this.chatModerationLog(actor,action,target,reason,details);
    if(command==='help'||command==='commands'){
      return reply('Cosmic Chat commands\nEveryone: /commands, /whois [@username], /warnings [@username], /badges, /block @username, /unblock @username, /dm @username\nAll staff: /warn @username reason, /mute @username [10m] reason, /unmute @username\nAdmin/Mod/Owner: /ban @username reason, /unban @username, /purge [1-50], /pin message-id, /unpin message-id, /slowmode 10s|1m|off, /lock [channel], /unlock [channel], /topic text, /announce text, /modlog [count], /resolve report-id [note]\nOwner/Admin: /suspendmod @username 2h reason, /unsuspendmod @username. Admin can temporarily suspend a Mod; only Owner can suspend an Admin.\nOwner only: /role @username admin|mod|temp_mod duration|member, /badge @username badge_id, /unbadge @username badge_id, /title @username title, /clearwarnings @username\nAdmins may assign/remove Temp Mod only. Messages earn +1 XP in the chat profile. Owner only: /removexp @username amount [reason] — remove XP without taking the total below zero.\nTemp Mod duration: 1m, 30m, 1h, 1d, 7d, up to 30d; minimum 1 minute.');
    }
    if(command==='removexp'){
      if(!isOwner)return reply('Only the Cosmic owner can remove XP.');
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      const amountIndex=target.consumed,rawAmount=String(args[amountIndex]||'');
      if(!/^[0-9]+$/.test(rawAmount)||Number(rawAmount)<1||Number(rawAmount)>100000)return reply('Usage: /removexp @username amount [reason] — amount must be 1–100000 XP.');
      const reason=args.slice(amountIndex+1).join(' ').trim().slice(0,300)||'Owner XP adjustment';
      const now=Date.now();
      // Clamp and insert in one synchronous transaction so two owner actions
      // cannot overdraw a member's XP between reading and writing the balance.
      const adjustment=this.state.storage.transactionSync(()=>{
        const totals=this.state.storage.sql.exec(
          'SELECT COALESCE((SELECT xp FROM cosmic_chat_profiles WHERE username=?),0) AS profile_xp, COALESCE((SELECT SUM(xp_awarded) FROM cosmic_user_achievements WHERE username=?),0) AS achievement_xp, COALESCE((SELECT SUM(delta) FROM cosmic_chat_xp_adjustments WHERE username=?),0) AS adjustment_xp',
          target.key,target.key,target.key
        ).toArray()[0];
        const before=cosmicChatEffectiveXp(totals?.profile_xp,totals?.achievement_xp,totals?.adjustment_xp);
        const amount=Math.min(Number(rawAmount),before);
        if(amount<=0)return {removed:0,before};
        const adjustmentId=crypto.randomUUID();
        // Cloudflare SQLite rowsWritten includes affected index entries, not just
        // the table row. Verify the adjustment by its unique ID instead.
        this.state.storage.sql.exec(
          'INSERT INTO cosmic_chat_xp_adjustments (id,username,delta,reason,actor,created_at) VALUES (?,?,?,?,?,?)',
          adjustmentId,target.key,-amount,reason,actor,now
        );
        const saved=this.state.storage.sql.exec(
          'SELECT id FROM cosmic_chat_xp_adjustments WHERE id=? AND username=? AND delta=?',
          adjustmentId,target.key,-amount
        ).toArray()[0];
        if(!saved)throw new Error('xp-adjustment-verification-failed');
        return {removed:amount,before};
      });
      const removed=adjustment.removed,remaining=Math.max(0,adjustment.before-removed);
      if(removed<=0)return reply('@'+target.key+' has no XP available to remove.');
      await this.chatModerationLog(actor,'xp-remove',target.key,reason,'xp_removed='+removed);
      await this.featureNotify(target.key,'chat_xp_removed','Cosmic Chat XP adjusted','The Cosmic owner removed '+removed+' XP from your account. Reason: '+reason,'chat.html',{actor,delta:-removed,remaining_xp:remaining,reason});
      await this.chatAppendSystem('general','⭐ The Cosmic owner adjusted XP for @'+target.key+' by −'+removed+'.');
      return reply('Removed '+removed+' XP from @'+target.key+'. Their new total is '+remaining+' XP.',{target:target.key,xp_removed:removed,remaining_xp:remaining});
    }

    if(command==='dm'){
      const target=targetKey(args[0]);
      if(!await this.chatAccountExists(target)||target===actor)return reply('Usage: /dm @username — start a direct message with another account.');
      if(await this.chatBlocked(actor,target))return reply('You have blocked this account. Use /unblock @username first.');
      if(await this.chatBlocked(target,actor))return reply('This account is not accepting direct messages from you.');
      return reply('Opening a direct message with @'+target+'.',{open_dm:target});
    }
    if(command==='whois'){
      const targetName=args[0]?targetKey(args[0]):actor;
      if(targetName!==actor&&!isStaff)return reply('You can only inspect your own account with /whois.');
      if(!await this.chatAccountExists(targetName))return reply('I could not find that account.');
      const targetRole=await this.chatRole(targetName);
      const badgeRows=await this.state.storage.sql.exec('SELECT badge_id FROM cosmic_chat_badges WHERE username = ? ORDER BY awarded_at DESC',targetName).toArray();
      const warningRows=await this.state.storage.sql.exec('SELECT id,reason,moderator,created_at FROM cosmic_chat_warnings WHERE username = ? ORDER BY created_at DESC LIMIT 30',targetName).toArray();
      return reply(targetName+' · role: '+targetRole+' · warnings: '+warningRows.length+' · badges: '+(badgeRows.map(b=>b.badge_id).join(', ')||'none'),{target:targetName,warnings:warningRows});
    }
    if(command==='warnings'||command==='warns'){
      const targetName=args[0]?targetKey(args[0]):actor;
      if(targetName!==actor&&!isStaff)return reply('You can only view your own warnings.');
      if(!await this.chatAccountExists(targetName))return reply('I could not find that account.');
      const rows=await this.state.storage.sql.exec('SELECT id,reason,moderator,created_at FROM cosmic_chat_warnings WHERE username = ? ORDER BY created_at DESC LIMIT 30',targetName).toArray();
      return reply(targetName+' has '+rows.length+' active recorded warning(s).'+(rows.length?' Recent reasons: '+rows.slice(0,5).map((x,i)=>(i+1)+'. '+x.reason+' — '+x.moderator).join(' | '):' No warnings.'),{target:targetName,warnings:rows});
    }
    if(command==='badges'){
      return reply('Owner-awarded badges: '+COSMIC_CHAT_BADGES.map(item=>item.icon+' '+item.id+' ('+item.name+')').join(' · '));
    }
    if(command==='block'||command==='unblock'){
      const target=targetKey(args[0]);
      if(!await this.chatAccountExists(target)||target===actor)return reply('Use /'+command+' @username for another existing account.');
      if(command==='block'){
        await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_blocks (username,blocked_username,created_at) VALUES (?,?,?)',actor,target,Date.now());
      }else{
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_blocks WHERE username = ? AND blocked_username = ?',actor,target);
      }
      return reply('@'+target+' '+(command==='block'?'blocked. Their direct messages will not reach you.':'unblocked.'));
    }
    if(['warn','mute','unmute','ban','unban','role','badge','unbadge','clearwarnings','purge','pin','unpin','slowmode','lock','unlock','topic','announce','modlog','resolve','suspendmod','unsuspendmod'].includes(command)){
      if(!isStaff)return reply('That command is reserved for chat moderators.');
      if(['ban','unban','purge','pin','unpin','slowmode','lock','unlock','topic','announce','modlog','resolve'].includes(command)&&!canMod)return reply('That command requires Admin, Mod, or Owner.');
      if(['role','badge','unbadge','clearwarnings','title'].includes(command)&&!isOwner&&!isAdmin)return reply('Only the owner or admin can use that command.');
      if(['suspendmod','unsuspendmod'].includes(command)&&!isOwner&&!isAdmin)return reply('Only the owner or admin can suspend or restore a staff role.');
      if(isAdmin&&['badge','unbadge','clearwarnings','title'].includes(command))return reply('Only the owner can award badges or custom titles and clear warnings.');
    }
    if(command==='warn'){
      if(!args[0])return reply('Usage: /warn @username reason');
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      const reason=(args.slice(target.consumed).join(' ').trim()||'No reason supplied.').slice(0,500);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_warnings (id,username,moderator,reason,created_at) VALUES (?,?,?,?,?)',crypto.randomUUID(),target.key,actor,reason,Date.now());
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_chat_warnings WHERE username = ?',target.key).toArray()[0]?.count)||0);
      await log('warn',target.key,reason,'warning_count='+count);
      await this.featureNotify(target.key,'chat_warning','Cosmic Chat warning','You received a warning from @'+actor+'. Reason: '+reason,'chat.html',{moderator:actor,reason,warning_count:count});
      await this.chatAppendSystem('general','⚠️ @'+target.key+' was warned by @'+actor+'. Reason: '+reason);
      if(count>=3){
        const expiry=Date.now()+10*60*1000;
        await this.state.storage.sql.exec('INSERT INTO cosmic_chat_mutes (username,muted_by,reason,created_at,expires_at) VALUES (?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET muted_by=excluded.muted_by,reason=excluded.reason,created_at=excluded.created_at,expires_at=excluded.expires_at',target.key,actor,'Automatic 10-minute mute after three warnings',Date.now(),expiry);
        await announceSystem('@'+target.key+' was automatically muted for 10 minutes after receiving three warnings.');
        return reply('@'+target.key+' has received warning '+count+'. Automatic 10-minute chat mute applied after three warnings.');
      }
      return reply('@'+target.key+' has received warning '+count+'.'+(count===2?' One more warning triggers a temporary chat mute.':''));
    }
    if(command==='mute'){
      if(!args[0])return reply('Usage: /mute @username [10m] reason');
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      let duration=10*60*1000,reason='No reason supplied.',idx=target.consumed;
      if(args[target.consumed]&&/^\d+\s*[smhd]$/i.test(args[target.consumed])){
        duration=cosmicChatDuration(args[target.consumed].replace(/\s/g,''));if(!duration)return reply('Duration must be 1m–30d.');idx=target.consumed+1;
      }
      reason=args.slice(idx).join(' ').trim()||'No reason supplied.';
      const expiry=Date.now()+duration;
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_mutes (username,muted_by,reason,created_at,expires_at) VALUES (?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET muted_by=excluded.muted_by,reason=excluded.reason,created_at=excluded.created_at,expires_at=excluded.expires_at',target.key,actor,reason,Date.now(),expiry);
      await log('mute',target.key,reason,'expires_at='+expiry);
      await announceSystem('@'+target.key+' was muted by @'+actor+' for '+Math.round(duration/60000)+' minute(s). Reason: '+reason);
      return reply('@'+target.key+' is muted for '+Math.round(duration/60000)+' minute(s).');
    }
    if(command==='unmute'){
      if(!args[0])return reply('Usage: /unmute @username');
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_mutes WHERE username = ?',target.key);
      await log('unmute',target.key);
      await announceSystem('@'+target.key+' was unmuted by @'+actor+'.');
      return reply('@'+target.key+' has been unmuted.');
    }
    if(command==='ban'||command==='unban'){
      if(!args[0])return reply('Usage: /'+command+' @username'+(command==='ban'?' reason':'')+'.');
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      if(target.key===actor)return reply('You cannot '+command+' yourself.');
      if(command==='ban'){
        const reason=args.slice(target.consumed).join(' ').trim()||'No reason supplied.';
        const bannedAt=Date.now();
        await this.state.storage.sql.exec('INSERT INTO cosmic_chat_bans (username,banned_by,reason,created_at) VALUES (?,?,?,?) ON CONFLICT(username) DO UPDATE SET banned_by=excluded.banned_by,reason=excluded.reason,created_at=excluded.created_at',target.key,actor,reason,bannedAt);
        await this.state.storage.sql.exec('INSERT INTO cosmic_chat_site_bans(username,banned_by,reason,created_at) VALUES (?,?,?,?) ON CONFLICT(username) DO UPDATE SET banned_by=excluded.banned_by,reason=excluded.reason,created_at=excluded.created_at',target.key,actor,reason,bannedAt);
        await this.state.storage.sql.exec('UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL',bannedAt,target.key);
        const visited=await this.state.storage.sql.exec('SELECT visitor_key FROM cosmic_chat_visitor_sessions WHERE username=?',target.key).toArray();
        let networkKeysBlocked=0;
        for(const item of visited){
          const shared=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_visitor_sessions WHERE visitor_key=? AND username<>? LIMIT 1',item.visitor_key,target.key).toArray()[0];
          if(shared)continue;
          await this.state.storage.sql.exec('INSERT OR REPLACE INTO cosmic_chat_ip_bans(visitor_key,username,banned_by,reason,created_at) VALUES (?,?,?,?,?)',item.visitor_key,target.key,actor,reason,bannedAt);
          networkKeysBlocked++;
        }
        const devices=await this.state.storage.sql.exec('SELECT device_key FROM cosmic_chat_device_sessions WHERE username=?',target.key).toArray();
        let deviceKeysBlocked=0;
        for(const item of devices){
          const shared=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_device_sessions WHERE device_key=? AND username<>? LIMIT 1',item.device_key,target.key).toArray()[0];
          if(shared)continue;
          await this.state.storage.sql.exec('INSERT OR REPLACE INTO cosmic_chat_device_bans(device_key,username,banned_by,reason,created_at) VALUES (?,?,?,?,?)',item.device_key,target.key,actor,reason,bannedAt);
          deviceKeysBlocked++;
        }
        await this.featureNotify(target.key,'site_ban','Cosmic site ban','Your Cosmic account and known exclusive browser profiles/networks have been permanently banned from Cosmic. Reason: '+reason,'chat.html',{moderator:actor,reason,permanent:true,device_profiles_blocked:deviceKeysBlocked,network_keys_blocked:networkKeysBlocked});
        await this.chatAppendSystem('general','⛔ @'+target.key+' was permanently site-banned by @'+actor+'. Reason: '+reason);
        await log('site-ban',target.key,reason,'exclusive_network_keys_blocked='+networkKeysBlocked+';exclusive_device_profiles_blocked='+deviceKeysBlocked);
        return reply('@'+target.key+' was permanently banned from Cosmic. The account, '+deviceKeysBlocked+' exclusive browser profile(s), and '+networkKeysBlocked+' exclusive previously observed network identifier(s) are blocked. Shared browser profiles and networks are skipped to avoid blocking unrelated users. Use /unban @username to reverse the ban.');
      }
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_bans WHERE username = ?',target.key);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_site_bans WHERE username = ?',target.key);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_ip_bans WHERE username = ?',target.key);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_device_bans WHERE username = ?',target.key);
      await log('unban',target.key);
      await announceSystem('@'+target.key+' was unbanned by @'+actor+'.');
      return reply('@'+target.key+' was unbanned from Cosmic. The account, known browser-profile, and network bans are removed; previously revoked login sessions must sign in again.');
    }
    if(command==='suspendmod'){
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      const targetRole=await this.chatRole(target.key);
      if(target.key===COSMIC_CHAT_OWNER||target.key===actor)return reply('You cannot suspend your own role or the owner.');
      if(targetRole!=='mod'&&!(isOwner&&targetRole==='admin'))return reply('Admin can suspend a Mod. Only the owner can suspend an Admin.');
      const duration=cosmicChatDuration(args[target.consumed]||'1h',60*60*1000);
      if(!duration)return reply('Use a duration from 1m to 30d, e.g. /suspendmod @username 2h reason.');
      const expires=Date.now()+duration,reason=args.slice(target.consumed+1).join(' ').slice(0,300)||'Temporary staff suspension';
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_role_suspensions(username,expires_at,suspended_by,created_at) VALUES (?,?,?,?) ON CONFLICT(username) DO UPDATE SET expires_at=excluded.expires_at,suspended_by=excluded.suspended_by,created_at=excluded.created_at',target.key,expires,actor,Date.now());
      await log('role-suspend',target.key,reason,'expires_at='+expires);
      await this.featureNotify(target.key,'role_suspended','Staff role temporarily suspended','Your staff permissions were temporarily suspended by @'+actor+'. Duration: '+(args[1]||'1h')+'.','chat.html',{moderator:actor,expires_at:expires,reason});
      await this.chatAppendSystem('general','🛡️ Staff permissions for @'+target.key+' were temporarily suspended by @'+actor+'.');
      return reply('Staff permissions for @'+target.key+' are suspended until '+new Date(expires).toLocaleString()+'.');
    }
    if(command==='unsuspendmod'){
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_role_suspensions WHERE username=?',target.key);
      await log('role-unsuspend',target.key,'restored');
      await this.chatAppendSystem('general','🛡️ Staff permissions for @'+target.key+' were restored by @'+actor+'.');
      return reply('Staff permissions restored for @'+target.key+'.');
    }
    if(command==='role'){
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      const newRole=String(args[target.consumed]||'').toLowerCase().replace(/-/g,'_');
      if(!['member','admin','mod','temp_mod'].includes(newRole))return reply('Usage: /role @username admin|mod|temp_mod|member [2d]');
      if(target.key===COSMIC_CHAT_OWNER)return reply('The owner role is permanent.');
      if(isAdmin&&(newRole==='admin'||newRole==='mod'||(newRole==='member'&&target.role!=='temp_mod')))return reply('Admins may assign Temp Mod or remove Temp Mod only. The owner manages Admin and Mod roles.');
      if(newRole==='admin'&&!isOwner)return reply('Only the owner can assign Admin.');
      if(newRole==='mod'&&!isOwner)return reply('Only the owner can assign Mod.');
      if(newRole==='member'){
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_roles WHERE username = ?',target.key);
        await log('role-remove',target.key,'member');
        await announceSystem('@'+target.key+' was returned to Member by @'+actor+'.');
        return reply('@'+target.key+' is now a regular member.');
      }
      let expiresAt=null;
      if(newRole==='temp_mod'){
        const duration=cosmicChatDuration(args[target.consumed+1]||'1d',24*60*60*1000);
        if(!duration)return reply('Temp Mod duration must be 1m–30d, e.g. /role @username temp_mod 2d.');
        expiresAt=Date.now()+duration;
      }
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_roles (username,role,expires_at,assigned_by,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET role=excluded.role,expires_at=excluded.expires_at,assigned_by=excluded.assigned_by,updated_at=excluded.updated_at',target.key,newRole,expiresAt,actor,Date.now());
      if(newRole==='mod'&&target.role!=='mod')await this.featureCounter(target.key,'moderator_role',1,false);
      await log('role-set',target.key,newRole,expiresAt?'expires_at='+expiresAt:'permanent');
      await announceSystem('@'+target.key+' was assigned the '+(newRole==='temp_mod'?'Temp Mod':newRole==='admin'?'Admin':'Mod')+' role by @'+actor+'.');
      return reply('@'+target.key+' is now '+(newRole==='temp_mod'?'Temp Mod until '+new Date(expiresAt).toLocaleString():newRole==='admin'?'Admin':'Mod')+'.');
    }
    if(command==='title'){
      if(!isOwner)return reply('Only the owner can award custom titles.');
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      const title=args.slice(target.consumed).join(' ').trim();
      if(!title)return reply('Usage: /title @username title text, or /title @username clear');
      const next=title.toLowerCase()==='clear'?'':title.slice(0,32);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_profiles (username,display_name,title,joined_at,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET title=excluded.title,updated_at=excluded.updated_at',target.key,target.key,next,Date.now(),Date.now());
      await log('title-set',target.key,next||'cleared');
      await announceSystem(next?'@'+target.key+' received the custom title "'+next+'" from @'+actor+'.':'@'+target.key+' had their custom title removed by @'+actor+'.');
      return reply(next?'Custom title awarded to @'+target.key+'.':'Custom title removed from @'+target.key+'.');
    }
    if(command==='badge'||command==='unbadge'){
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      const username=target.key;
      if(username===COSMIC_CHAT_OWNER)return reply('Owner role badges cannot be manually changed.');
      const badgeId=String(args[target.consumed]||'').toLowerCase().replace(/-/g,'_');
      const definition=COSMIC_CHAT_BADGES.find(item=>item.id===badgeId);
      if(!definition)return reply('Unknown badge. Use /badges to list badge IDs.');
      if(command==='badge'){
        await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_badges (username,badge_id,awarded_by,awarded_at) VALUES (?,?,?,?)',username,badgeId,actor,Date.now());
        await log('badge-award',username,badgeId,definition.name);
        await announceSystem(definition.icon+' '+definition.name+' badge was awarded to @'+username+' by @'+actor+'.');
        return reply(definition.icon+' '+definition.name+' awarded to @'+username+'.');
      }
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_badges WHERE username = ? AND badge_id = ?',username,badgeId);
      await log('badge-remove',username,badgeId);
      await announceSystem(definition.name+' badge was removed from @'+username+' by @'+actor+'.');
      return reply(definition.name+' removed from @'+username+'.');
    }
    if(command==='clearwarnings'){
      const target=await resolveTargetArgs(args);if(target.error)return reply(target.error);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_warnings WHERE username = ?',target.key);
      await log('warnings-clear',target.key);
      await announceSystem('Warnings for @'+target.key+' were cleared by @'+actor+'.');
      return reply('Warnings cleared for @'+target.key+'.');
    }
    if(command==='purge'){
      if(args[0]&&(!/^\d{1,2}$/.test(args[0])||Number(args[0])<1||Number(args[0])>50))return reply('Usage: /purge [1–50]. Omit the count to remove up to 10 recent messages.');
      const amount=Math.max(1,Math.min(50,Number(args[0])||10));
      if(channel.startsWith('dm:'))return reply('Bulk delete is not available in DMs.');
      const rows=await this.state.storage.sql.exec('SELECT id,username FROM cosmic_chat_messages WHERE channel = ? AND is_system = 0 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ?',channel,amount).toArray();
      let removed=0;
      for(const row of rows){
        const targetRole=await this.chatRole(row.username);
        if(row.username!==actor&&!(await this.chatRoleCanTouch(role,targetRole)))continue;
        await this.state.storage.sql.exec('UPDATE cosmic_chat_messages SET deleted_at=?,attachment=NULL WHERE id=?',Date.now(),row.id);
        removed++;
      }
      await log('purge',channel,'count='+removed);
      await announceSystem('@'+actor+' purged '+removed+' recent message(s) from #'+channel+'.');
      return reply('Removed '+removed+' recent message(s) from #'+channel+'. Higher-ranking staff messages were protected.');
    }
    if(command==='pin'||command==='unpin'){
      const id=String(args[0]||'').slice(0,80);if(!id)return reply('Usage: /'+command+' message-id');
      const row=await this.state.storage.sql.exec('SELECT id,channel FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!row||row.channel!==channel)return reply('That message was not found in this channel.');
      await this.state.storage.sql.exec('UPDATE cosmic_chat_messages SET pinned=? WHERE id=?',command==='pin'?1:0,id);
      await log(command,id);
      await announceSystem('@'+actor+' '+(command==='pin'?'pinned':'unpinned')+' a message in #'+channel+'.');
      return reply('Message '+(command==='pin'?'pinned':'unpinned')+'.');
    }
    if(command==='slowmode'){
      const value=String(args[0]||'off').toLowerCase();
      let seconds=0;
      if(value!=='off'&&value!=='0'){
        const match=value.match(/^(\d{1,4})(s|m)$/);
        if(!match)return reply('Usage: /slowmode 10s, /slowmode 1m, or /slowmode off.');
        seconds=Number(match[1])*(match[2]==='m'?60:1);
        if(seconds<5||seconds>3600)return reply('Slowmode range is 5 seconds–1 hour.');
      }
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','slowmode:'+channel,String(seconds));
      await log('slowmode',channel,String(seconds));
      await announceSystem('@'+actor+' set slowmode in #'+channel+' to '+(seconds?seconds+' seconds':'off')+'.');
      return reply('Slowmode for #'+channel+': '+(seconds?seconds+' seconds':'off')+'.');
    }
    if(command==='lock'||command==='unlock'){
      if(args[0]&&!COSMIC_CHAT_CHANNELS.some(item=>item.id===args[0]))return reply('Unknown channel. Use a valid channel ID or omit it for the current channel.');
      const chosen=args[0]||channel;
      if(chosen.startsWith('dm:'))return reply('DMs cannot be locked.');
      if(chosen==='mod-chat'&&role==='temp_mod')return reply('Only Mod or Owner can change staff-chat settings.');
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','locked:'+chosen,command==='lock'?'1':'0');
      await log(command,chosen);
      await announceSystem('#'+chosen+' was '+(command==='lock'?'locked':'unlocked')+' by @'+actor+'.');
      return reply('#'+chosen+' is now '+(command==='lock'?'locked for members':'unlocked')+'.');
    }
    if(command==='topic'){
      const topic=remainder.trim().slice(0,160);
      if(!topic)return reply('Usage: /topic the new channel topic');
      if(channel.startsWith('dm:'))return reply('DMs do not have channel topics.');
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','topic:'+channel,cosmicChatFilter(topic));
      await log('topic',channel,topic);
      await announceSystem('@'+actor+' updated the topic for #'+channel+'.');
      return reply('Updated #'+channel+' topic.');
    }
    if(command==='announce'){
      if(!isOwner&&!isAdmin)return reply('Only the Owner or Admin can post announcements.');
      const text=cosmicChatFilter(remainder.trim());
      if(!text)return reply('Usage: /announce announcement text');
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_messages (id,channel,username,recipient,content,created_at,is_system) VALUES (?,?,?,?,?,?,0)',crypto.randomUUID(),'announcements',actor,'',text,Date.now());
      await log('announce','announcements',text);
      await announceSystem('@'+actor+' posted a new announcement.');
      return reply('Announcement posted in #announcements.');
    }
    if(command==='resolve'){
      const id=String(args[0]||'').slice(0,80);
      if(!id)return reply('Usage: /resolve report-id [note]');
      const report=await this.state.storage.sql.exec('SELECT id,status FROM cosmic_chat_reports WHERE id=?',id).toArray()[0];
      if(!report)return reply('Report not found. Copy the report ID from the moderation console.');
      await this.state.storage.sql.exec('UPDATE cosmic_chat_reports SET status=?,handled_by=?,handled_at=? WHERE id=?','resolved',actor,Date.now(),id);
      await log('resolve-report',id,args.slice(1).join(' '));
      await announceSystem('@'+actor+' marked moderation report '+id+' as resolved.');
      return reply('Report '+id+' marked resolved.');
    }
    if(command==='modlog'){
      if(args[0]&&(!/^\d{1,2}$/.test(args[0])||Number(args[0])<1||Number(args[0])>30))return reply('Usage: /modlog [1–30]. Omit the count to show the latest 15 actions.');
      const count=Math.max(1,Math.min(30,Number(args[0])||15));
      const rows=await this.state.storage.sql.exec('SELECT actor,action,target,reason,created_at FROM cosmic_chat_mod_log ORDER BY created_at DESC LIMIT ?',count).toArray();
      return reply(rows.map(row=>new Date(Number(row.created_at)).toLocaleString()+' · '+row.actor+' '+row.action+' '+row.target+' '+row.reason).join('\n')||'No moderation actions yet.');
    }
    return reply('Unknown command. Use /help for the command list.');
  }

  async chat(request) {
    const parsed=await this.readLimitedJson(request,760*1024);
    if(!parsed.ok)return this.json({ok:false,error:parsed.error},parsed.status);
    const body=parsed.value;
    const action=String(body.action||'bootstrap');
    if(!['send','profile-save'].includes(action)&&parsed.byteLength>16*1024)return this.json({ok:false,error:'request-too-large'},413);
    const auth=await this.authenticatedAccount(request,body);
    if(!auth){
      const named=cosmicUsernameKey(String(body.username||''));
      if(named){
        const blocked=await this.cosmicSiteBanForUsername(named,request);
        if(blocked)return this.json({ok:false,error:'site-banned',reason:blocked.reason,banned_by:blocked.banned_by,created_at:Number(blocked.created_at)||0},403);
      }
      return this.json({ok:false,error:'unauthorized'},401);
    }
    const user=auth.key;
    if(user===COSMIC_TEST_ACCOUNT)return this.json({ok:false,error:'test-account-chat-disabled'},403);
    const role=await this.chatRole(user);
    if(!(await this.consumeRateLimit('chat-read:'+user,90,60*1000)))return this.json({ok:false,error:'rate-limited',message:'Cosmic Chat is refreshing too quickly. Wait a moment.'},429);
    const now=Date.now();
    if(user!==COSMIC_CHAT_OWNER){
      const ban=await this.state.storage.sql.exec('SELECT reason,banned_by,created_at FROM cosmic_chat_bans WHERE username = ?',user).toArray()[0];
      if(ban)return this.json({ok:false,error:'chat-banned',reason:ban.reason,banned_by:ban.banned_by,created_at:ban.created_at},403);
    }
    if(action==='realtime-ticket'){
      if(!(await this.consumeRateLimit('chat-realtime-ticket:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const ticket=crypto.randomUUID()+crypto.randomUUID(),hash=await this.hashSessionToken('cosmic-chat-realtime:'+ticket),now=Date.now();
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_ws_tickets WHERE expires_at<?',now);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_ws_tickets(ticket_hash,username,session_id,expires_at,created_at) VALUES (?,?,?,?,?)',hash,user,String(auth.session?.id||''),now+60000,now);
      return this.json({ok:true,ticket,expires_at:now+60000});
    }
    if(action==='bootstrap'){
      const data=await this.chatBootstrap(auth,role);
      return this.json(data,data.ok?200:403);
    }
    if(action==='presence-heartbeat'){
      // Rate limit: max 1 heartbeat per 10 seconds per user
      if(!(await this.consumeRateLimit('presence-heartbeat:'+user,6,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      
      // Check if user has opted into live presence
      const profile=await this.state.storage.sql.exec('SELECT presence_settings FROM cosmic_chat_profiles WHERE username=?',user).toArray()[0];
      let presenceEnabled=false;
      try{
        const settings=JSON.parse(profile?.presence_settings||'{}');
        presenceEnabled=settings.live_presence_enabled===true;
      }catch(_){}
      
      if(!presenceEnabled && !body.ended){
        // User hasn't opted in, just return ok without storing presence
        return this.json({ok:true,opted_in:false});
      }
      
      const gameId=String(body.game_id||'').trim().slice(0,128);
      const gameName=String(body.game_name||'Unknown Game').trim().slice(0,128);
      const roomCode=body.room_code?String(body.room_code).trim().toUpperCase().slice(0,8):null;
      const ended=body.ended===true;
      const activeTimeMs=Number(body.active_time_ms||0);
      
      if(!gameId && !ended)return this.json({ok:false,error:'missing-game-id'},400);
      
      const now=Date.now();
      const expiresAt=now+90000; // 90 seconds expiration
      
      if(ended){
        // Clear presence
        await this.state.storage.sql.exec('DELETE FROM cosmic_friend_presence WHERE username=?',user);
      }else{
        // Update or insert presence
        await this.state.storage.sql.exec(
          'INSERT INTO cosmic_friend_presence (username,game_id,game_name,room_code,last_heartbeat,expires_at,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET game_id=excluded.game_id,game_name=excluded.game_name,room_code=excluded.room_code,last_heartbeat=excluded.last_heartbeat,expires_at=excluded.expires_at,updated_at=excluded.updated_at',
          user,gameId,gameName,roomCode,now,expiresAt,now
        );
      }
      
      // Also track playtime in user's activity stats if provided
      if(activeTimeMs>0 && !ended){
        await this.featureCounter(user,'game_playtime',Math.floor(activeTimeMs/1000),false);
      }
      
      return this.json({ok:true});
    }
    if(action==='presence-opt-in'){
      // Toggle live presence sharing (opt-in/opt-out)
      if(!(await this.consumeRateLimit('presence-opt-in:'+user,5,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const enabled=body.enabled===true;
      // Store preference in profile
      const profile=await this.ensureChatProfile(user)||{};
      let settings={};
      try{
        const raw=profile.presence_settings;
        settings=typeof raw==='string'?JSON.parse(raw||'{}'):(raw&&typeof raw==='object'?{...raw}:{});
      }catch(_){settings={};}
      settings.live_presence_enabled=enabled;
      await this.state.storage.sql.exec(
        'UPDATE cosmic_chat_profiles SET presence_settings=?, updated_at=? WHERE username=?',
        JSON.stringify(settings),now,user
      );
      return this.json({ok:true,enabled});
    }
    if(action==='streak-status'){
      const profile=await this.ensureChatProfile(user)||{};
      const today=new Date(now).toISOString().slice(0,10),yesterday=new Date(now-86400000).toISOString().slice(0,10);
      const streak=cosmicChatStreakState(profile,today,yesterday);
      return this.json({ok:true,streak_days:streak.streak_days,claimed_today:streak.claimed_today,can_claim:streak.can_claim,next_streak_days:streak.next_streak_days});
    }
    if(action==='streak-claim'){
      await this.ensureChatProfile(user);
      const today=new Date(now).toISOString().slice(0,10),yesterday=new Date(now-86400000).toISOString().slice(0,10);
      const result=this.state.storage.transactionSync(()=>{
        const profile=this.state.storage.sql.exec('SELECT streak_days,last_message_day,streak_claim_day FROM cosmic_chat_profiles WHERE username=?',user).toArray()[0]||{};
        const streak=cosmicChatStreakState(profile,today,yesterday);
        if(streak.claimed_today)return {streak_days:streak.streak_days,claimed_today:true,can_claim:false,already_claimed:true,advanced:false};
        this.state.storage.sql.exec('UPDATE cosmic_chat_profiles SET streak_days=?,last_message_day=?,streak_claim_day=?,updated_at=? WHERE username=?',streak.next_streak_days,today,today,now,user);
        const saved=this.state.storage.sql.exec('SELECT streak_days,last_message_day,streak_claim_day FROM cosmic_chat_profiles WHERE username=?',user).toArray()[0]||{};
        if(String(saved.streak_claim_day||'')!==today||String(saved.last_message_day||'')!==today)throw new Error('streak-claim-not-saved');
        return {streak_days:Math.max(0,Number(saved.streak_days)||0),claimed_today:true,can_claim:false,already_claimed:false,advanced:streak.advances_streak};
      });
      return this.json({ok:true,...result});
    }
    if(['group-list','group-invites','group-create','group-accept','group-decline','group-invite','group-remove','group-leave','group-rename'].includes(action)){
      return this.chatGroupAction(auth,body,action);
    }
    if(['community-list','community-create','community-invite','community-accept','community-decline','community-channel-create','community-role-set','community-member-remove','community-leave','community-rename','community-directory','community-join-request','community-join-requests','community-join-decide','community-qa-list','community-qa-create','community-qa-answer','community-qa-upvote','community-qa-accept','community-event-create','community-event-list','community-event-rsvp','community-event-rsvp-list','community-poll-create','community-poll-list','community-poll-vote','community-poll-close','handoff-send','handoff-list','handoff-mark-read','handoff-dismiss','quest-board-get','quest-board-update'].includes(action)){
      return this.chatCommunityAction(auth,body,action);
    }
    if(action.startsWith('voice-call-'))return this.chatVoiceCallAction(auth,body,action);
    if(action==='messages'){
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_presence (username,last_seen_at) VALUES (?,?) ON CONFLICT(username) DO UPDATE SET last_seen_at=excluded.last_seen_at',user,now);
      const result=await this.chatReadMessages(auth,role,body.channel||'general',body.peer||'');
      if(!result.ok)return this.json(result,400);
      const deleted=await this.state.storage.sql.exec(
        'SELECT id FROM cosmic_chat_messages WHERE channel=? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 1000',
        result.channel
      ).toArray();
      return this.json({...result,deleted_ids:deleted.map(row=>row.id)});
    }
    if(action==='history'){
      const result=await this.chatReadMessages(auth,role,body.channel||'general',body.peer||'',body.before||null);
      return this.json({...result,has_more:(result.messages||[]).length===80});
    }
    if(action==='pins'){
      const current=await this.chatReadMessages(auth,role,body.channel||'general',body.peer||'');
      if(!current.ok)return this.json(current,403);
      const rows=await this.state.storage.sql.exec('SELECT id,username,content,created_at,CASE WHEN attachment IS NOT NULL THEN 1 ELSE 0 END AS has_attachment FROM cosmic_chat_messages WHERE channel=? AND pinned=1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 50',current.channel).toArray();
      return this.json({ok:true,pins:rows});
    }
    if(action==='attachment'){
      const id=String(body.message_id||'').slice(0,80);
      const row=await this.state.storage.sql.exec('SELECT id,channel,attachment,deleted_at FROM cosmic_chat_messages WHERE id=?',id).toArray()[0];
      if(!row||row.deleted_at||!row.attachment)return this.json({ok:false,error:'image-attachment-not-found'},404);
      const visible=String(row.channel||'').startsWith('dm:')
        ? await this.chatReadMessages(auth,role,'dm',body.peer||'')
        : await this.chatReadMessages(auth,role,row.channel,'');
      if(!visible?.ok||visible.channel!==row.channel)return this.json({ok:false,error:'forbidden'},403);
      return this.json({ok:true,attachment:row.attachment});
    }
    if(action==='send'){
      if(!(await this.consumeRateLimit('chat-send:'+user,12,60*1000)))return this.json({ok:false,error:'rate-limited',message:'You are sending messages too quickly. Try again in a moment.'},429);
      const muted=await this.state.storage.sql.exec('SELECT reason,expires_at FROM cosmic_chat_mutes WHERE username = ?',user).toArray()[0];
      if(muted&&Number(muted.expires_at)>now)return this.json({ok:false,error:'chat-muted',reason:muted.reason,expires_at:Number(muted.expires_at)},403);
      if(muted)await this.state.storage.sql.exec('DELETE FROM cosmic_chat_mutes WHERE username = ?',user);
      const channelResult=await this.chatReadMessages(auth,role,body.channel||'general',body.peer||'');
      if(!channelResult.ok)return this.json(channelResult,400);
      const channel=channelResult.channel,peer=channelResult.peer||'';
      if(channel==='announcements'&&!['owner','admin'].includes(role))return this.json({ok:false,error:'staff-channel-required',message:'Only the owner and admins can post in announcements.'},403);
      if(channel==='mod-chat'&&!cosmicChatStaff(role))return this.json({ok:false,error:'staff-channel-required'},403);
      if(channelResult.community&&channelResult.community.channel.channel_id==='announcements'&&!['owner','admin','mod'].includes(channelResult.community.role))return this.json({ok:false,error:'community-announcements-moderator-required'},403);
      const locked=(await this.state.storage.sql.exec('SELECT value FROM cosmic_chat_settings WHERE key=?','locked:'+channel).toArray()[0]?.value)==='1';
      if(locked&&!cosmicChatStaff(role))return this.json({ok:false,error:'channel-locked'},403);
      const slowmode=Number((await this.state.storage.sql.exec('SELECT value FROM cosmic_chat_settings WHERE key=?','slowmode:'+channel).toArray()[0]?.value)||0);
      if(slowmode&&!cosmicChatStaff(role)){
        const last=await this.state.storage.sql.exec('SELECT created_at FROM cosmic_chat_messages WHERE channel=? AND username=? AND is_system=0 ORDER BY created_at DESC LIMIT 1',channel,user).toArray()[0];
        if(last&&now-Number(last.created_at)<slowmode*1000)return this.json({ok:false,error:'slowmode',retry_after_ms:slowmode*1000-(now-Number(last.created_at))},429);
      }
      if(peer&&await this.chatBlocked(peer,user))return this.json({ok:false,error:'dm-blocked'},403);
      if(peer&&!(await this.chatAllowedDm(user,peer)))return this.json({ok:false,error:'dm-disabled',message:'This member does not accept direct messages from you.'},403);
      const content=cosmicChatFilter(body.content);
      const suppliedAttachment=body.attachment===undefined||body.attachment===null?'':body.attachment;
      let attachment='';
      if(suppliedAttachment!==''){
        const error=cosmicChatAttachmentError(suppliedAttachment);
        if(error)return this.json({ok:false,error},error==='image-too-large'?413:400);
        attachment=suppliedAttachment;
      }
      if(!content.trim()&&!attachment)return this.json({ok:false,error:'empty-message'},400);
      const id=crypto.randomUUID();
      const replyTo=String(body.reply_to||'').slice(0,80);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_messages (id,channel,username,recipient,content,created_at,reply_to,attachment) VALUES (?,?,?,?,?,?,?,?)',id,channel,user,peer,content,now,replyTo,attachment||null);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_profiles (username,display_name,joined_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(username) DO NOTHING',user,user,now,now);
      const profileStats=await this.state.storage.sql.exec('SELECT last_message_day,streak_days FROM cosmic_chat_profiles WHERE username=?',user).toArray()[0]||{last_message_day:'',streak_days:0};
      const day=new Date(now).toISOString().slice(0,10),yesterday=new Date(now-86400000).toISOString().slice(0,10);
      const streak=profileStats.last_message_day===day?Number(profileStats.streak_days)||1:profileStats.last_message_day===yesterday?(Number(profileStats.streak_days)||0)+1:1;
      const rewards=cosmicChatMessageReward(channel,peer);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_profiles SET xp=xp+?,messages_sent=messages_sent+1,streak_days=?,last_message_day=?,updated_at=? WHERE username=?',rewards.levelXp,streak,day,now,user);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_presence (username,last_seen_at) VALUES (?,?) ON CONFLICT(username) DO UPDATE SET last_seen_at=excluded.last_seen_at',user,now);
      let newlyUnlocked=rewards.chatMessageAchievement?await this.featureCounter(user,'chat_message',1,false):[];
      if(rewards.dmMessageAchievement)newlyUnlocked.push(...await this.featureCounter(user,'dm_message',1,false));
      if(peer){
        await this.featureNotify(peer,'direct_message','New message from @'+user,(content||'Sent an image').slice(0,220),'chat.html',{channel:'dm',peer:user,message_id:id});
      } else if(channel.startsWith('group:')){
        const groupId=channel.slice(6);
        const recipients=await this.state.storage.sql.exec("SELECT username FROM cosmic_chat_group_members WHERE group_id=? AND status='accepted' AND username<>?",groupId,user).toArray();
        for(const recipient of recipients)await this.featureNotify(recipient.username,'group_dm_message','New group message','Open Cosmic Chat to read your group message.','chat.html',{group_id:groupId,message_id:id});
      } else if(channel.startsWith('community:')){
        const communityId=channel.split(':')[1];
        const recipients=await this.state.storage.sql.exec("SELECT username FROM cosmic_chat_community_members WHERE community_id=? AND status='accepted' AND username<>?",communityId,user).toArray();
        for(const recipient of recipients)await this.featureNotify(recipient.username,'community_message','New community message','There is a new message in '+(channelResult.community?.name||'your community')+'.','chat.html',{community_id:communityId,channel,message_id:id});
      }
      await this.chatBroadcast(channel,{type:'message',id,at:now});
      return this.json({ok:true,id,channel,peer,content,created_at:now,filtered:content!==String(body.content||'').trim(),newly_unlocked:newlyUnlocked});
    }
    if(action==='command'){
      const text=String(body.content||'').trim();
      if(!text.startsWith('/'))return this.json({ok:false,error:'not-a-command'},400);
      if(!(await this.consumeRateLimit('chat-command:'+user,15,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const channelResult=await this.chatReadMessages(auth,role,body.channel||'general',body.peer||'');
      if(!channelResult.ok)return this.json(channelResult,400);
      return this.json(await this.chatRunCommand(auth,role,channelResult.channel,text));
    }
    if(action==='edit'){
      const id=String(body.message_id||'').slice(0,80);
      const content=cosmicChatFilter(body.content);
      if(!id||!content.trim())return this.json({ok:false,error:'empty-message'},400);
      const message=await this.state.storage.sql.exec('SELECT id,username,created_at,channel FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!message)return this.json({ok:false,error:'message-not-found'},404);
      const visible=await this.chatReadMessages(auth,role,message.channel,body.peer||'');
      if(!visible.ok||visible.channel!==message.channel)return this.json({ok:false,error:'forbidden'},403);
      if(message.username!==user)return this.json({ok:false,error:'forbidden'},403);
      if(now-Number(message.created_at)>15*60*1000)return this.json({ok:false,error:'edit-window-expired'},403);
      await this.state.storage.sql.exec('UPDATE cosmic_chat_messages SET content=?,edited_at=? WHERE id=?',content,now,id);
      await this.chatBroadcast(message.channel,{type:'message-updated',id,at:now});
      return this.json({ok:true,content,edited_at:now,filtered:content!==String(body.content||'').trim()});
    }
    if(action==='report'){
      if(!(await this.consumeRateLimit('chat-report:'+user,5,60*60*1000)))return this.json({ok:false,error:'rate-limited',message:'You can file up to five message reports per hour.'},429);
      const id=String(body.message_id||'').slice(0,80);
      const message=await this.state.storage.sql.exec('SELECT id,channel,username,is_system FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!message||message.is_system||message.username===user)return this.json({ok:false,error:'message-not-reportable'},400);
      const visible=await this.chatReadMessages(auth,role,message.channel,body.peer||'');
      if(!visible.ok)return this.json({ok:false,error:'message-not-reportable'},403);
      const reportId=crypto.randomUUID();
      const reason=cosmicChatFilter(String(body.reason||'Inappropriate or concerning message').trim()).slice(0,300);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_reports (id,reporter,message_id,message_author,channel,reason,status,created_at) VALUES (?,?,?,?,?,?,?,?)',reportId,user,id,message.username,message.channel,reason||'Message report','open',now);
      await this.chatModerationLog(user,'message-report',message.username,reason,'report='+reportId+';message='+id);
      return this.json({ok:true,report_id:reportId});
    }
    if(action==='react'){
      const id=String(body.message_id||'').slice(0,80),emoji=String(body.emoji||'');
      if(!id||!COSMIC_CHAT_REACTIONS.has(emoji))return this.json({ok:false,error:'invalid-reaction'},400);
      const message=await this.state.storage.sql.exec('SELECT id,channel FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!message)return this.json({ok:false,error:'message-not-found'},404);
      const current=await this.chatReadMessages(auth,role,message.channel,body.peer||'');
      if(!current.ok)return this.json(current,403);
      const existing=await this.state.storage.sql.exec('SELECT message_id FROM cosmic_chat_reactions WHERE message_id=? AND username=? AND emoji=?',id,user,emoji).toArray()[0];
      if(existing)await this.state.storage.sql.exec('DELETE FROM cosmic_chat_reactions WHERE message_id=? AND username=? AND emoji=?',id,user,emoji);
      else await this.state.storage.sql.exec('INSERT INTO cosmic_chat_reactions (message_id,username,emoji,created_at) VALUES (?,?,?,?)',id,user,emoji,now);
      const newlyUnlocked=existing?[]:await this.featureCounter(user,'chat_reaction',1,false);
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_chat_reactions WHERE username=?',user).toArray()[0]?.count)||0);
      await this.chatBroadcast(message.channel,{type:'reaction-updated',id,at:now});
      return this.json({ok:true,count,newly_unlocked:newlyUnlocked});
    }
    if(action==='delete'){
      const id=String(body.message_id||'').slice(0,80);
      const message=await this.state.storage.sql.exec('SELECT id,channel,username,is_system FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!message)return this.json({ok:false,error:'message-not-found'},404);
      if(message.is_system)return this.json({ok:false,error:'protected-message'},403);
      const visible=await this.chatReadMessages(auth,role,message.channel,body.peer||'');
      if(!visible.ok||visible.channel!==message.channel)return this.json({ok:false,error:'forbidden'},403);
      if(message.username!==user){
        if(!cosmicChatStaff(role))return this.json({ok:false,error:'forbidden'},403);
        const targetRole=await this.chatRole(message.username);
        if(!(await this.chatRoleCanTouch(role,targetRole)))return this.json({ok:false,error:'forbidden'},403);
      }
      await this.state.storage.sql.exec('UPDATE cosmic_chat_messages SET deleted_at=?,attachment=NULL WHERE id=?',now,id);
      await this.chatModerationLog(user,'delete-message',message.username,'','message='+id);
      await this.chatBroadcast(message.channel,{type:'message-deleted',id,at:now});
      return this.json({ok:true,deleted:true});
    }
    if(action==='react')return this.json({ok:false,error:'invalid-action'},400);
    if(action==='dm-start'){
      const peer=String(body.peer||'').trim().replace(/^@/,'').toLowerCase();
      if(!peer||peer===user||!(await this.chatAccountExists(peer)))return this.json({ok:false,error:'dm-user-not-found'},404);
      if(await this.chatBlocked(user,peer))return this.json({ok:false,error:'dm-blocked'},403);
      if(!(await this.chatAllowedDm(user,peer)))return this.json({ok:false,error:'dm-disabled'},403);
      return this.json({ok:true,peer,channel:'dm:'+([user,peer].sort().join(':'))});
    }
    if(action==='block'||action==='unblock'){
      const peer=String(body.peer||'').trim().replace(/^@/,'').toLowerCase();
      if(!peer||peer===user||!(await this.chatAccountExists(peer)))return this.json({ok:false,error:'dm-user-not-found'},404);
      if(action==='block')await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_blocks (username,blocked_username,created_at) VALUES (?,?,?)',user,peer,now);
      else await this.state.storage.sql.exec('DELETE FROM cosmic_chat_blocks WHERE username=? AND blocked_username=?',user,peer);
      return this.json({ok:true});
    }
    if(action==='profile'){
      const target=String(body.target||body.username_to_view||user).trim().toLowerCase(),result=await this.chatProfileView(user,target);
      return this.json(result,result.ok?200:404);
    }
    if(action==='avatar'){
      const target=String(body.target||'').trim().toLowerCase();
      if(!target||!(await this.chatAccountExists(target)))return this.json({ok:false,error:'member-not-found'},404);
      const p=await this.ensureChatProfile(target);
      return this.json({ok:true,avatar_data:p?.avatar_data||'',display_name:p?.display_name||target,name_color:p?.name_color||'#c52ac5'});
    }
    if(action==='profile-save'){const result=await this.chatSaveProfile(user,body);return this.json(result,result.ok?200:400);}
    if(action==='profile-like'){
      const target=String(body.target||'').trim().toLowerCase();
      if(!target||target===user||!(await this.chatAccountExists(target)))return this.json({ok:false,error:'invalid-target'},400);
      const found=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_profile_likes WHERE username=? AND liked_username=?',target,user).toArray()[0];
      if(found)await this.state.storage.sql.exec('DELETE FROM cosmic_chat_profile_likes WHERE username=? AND liked_username=?',target,user);
      else await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_profile_likes(username,liked_username,created_at) VALUES (?,?,?)',target,user,now);
      const likes=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_chat_profile_likes WHERE username=?',target).toArray()[0]?.count)||0);
      return this.json({ok:true,liked:!found,likes});
    }
    if(action==='notifications'){
      const rows=await this.state.storage.sql.exec('SELECT id,type,title,body,href,details,created_at,read_at FROM cosmic_notifications WHERE username=? ORDER BY created_at DESC LIMIT 100',user).toArray();
      return this.json({ok:true,notifications:rows.map(row=>({id:row.id,type:row.type,title:row.title,body:row.body,href:row.href,details:row.details,created_at:Number(row.created_at)||0,read:!!row.read_at}))});
    }
    if(action==='notification-read'){
      const id=String(body.notification_id||'').slice(0,100);if(!id)return this.json({ok:false,error:'missing-notification-id'},400);
      await this.state.storage.sql.exec('UPDATE cosmic_notifications SET read_at=? WHERE id=? AND username=?',now,id,user);
      return this.json({ok:true});
    }
     if(action==='blocked-list'){
      const rows=await this.state.storage.sql.exec('SELECT blocked_username,created_at FROM cosmic_chat_blocks WHERE username=? ORDER BY created_at DESC LIMIT 250',user).toArray();
      return this.json({ok:true,blocked:rows.map(row=>({username:row.blocked_username,created_at:Number(row.created_at)||0}))});
    }
    if(action==='unblock-user'){
      const target=String(body.target||'').trim().toLowerCase();if(!target||target===user)return this.json({ok:false,error:'invalid-target'},400);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_blocks WHERE username=? AND blocked_username=?',user,target);
      return this.json({ok:true});
    }
    if(action==='backup-codes-generate'){
      const codes=Array.from({length:10},()=>crypto.randomUUID().replace(/-/g,'').slice(0,16).toLowerCase());
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_backup_codes WHERE username=?',user);
      for(const code of codes)await this.state.storage.sql.exec('INSERT INTO cosmic_chat_backup_codes(username,code_hash,created_at,used_at) VALUES (?,?,?,NULL)',user,await this.hashSessionToken(code),now);
      return this.json({ok:true,codes,remaining:codes.length});
    }
    if(action==='mentions'){
      const profile=await this.ensureChatProfile(user),names=[user,String(profile?.display_name||'').trim().toLowerCase()].filter(Boolean);
      const channels=COSMIC_CHAT_CHANNELS.filter(item=>item.id!=='mod-chat'||cosmicChatStaff(role)).map(item=>item.id),matches=[];
      for(const channel of channels){
        if(channel==='announcements'&&!cosmicChatAdmin(role))continue;
        const rows=await this.state.storage.sql.exec('SELECT id,channel,username,content,created_at FROM cosmic_chat_messages WHERE channel=? AND deleted_at IS NULL AND is_system=0 ORDER BY created_at DESC LIMIT 120',channel).toArray();
        for(const row of rows){const lower=String(row.content||'').toLowerCase();if(row.username!==user&&(lower.includes('@everyone')||names.some(name=>name&&lower.includes('@'+name))))matches.push({id:row.id,channel:row.channel,username:row.username,content:String(row.content||'').slice(0,500),created_at:Number(row.created_at)||0});}
      }
      matches.sort((a,b)=>b.created_at-a.created_at);
      return this.json({ok:true,mentions:matches.slice(0,100)});
    }
    if(action==='nickname-save'||action==='nickname-delete'){
      const target=cosmicUsernameKey(String(body.target||'').normalize('NFC').trim().replace(/^@/,''));
      if(!isValidCosmicUsername(target)||target===user)return this.json({ok:false,error:'invalid-target'},400);
      if(!(await this.chatAccountExists(target)))return this.json({ok:false,error:'member-not-found'},404);
      if(action==='nickname-delete'){
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_nicknames WHERE owner_username=? AND target_username=?',user,target);
        return this.json({ok:true,deleted:true,target});
      }
      const nickname=typeof body.nickname==='string'?body.nickname.normalize('NFC').trim():'';
      if(!nickname||Array.from(nickname).length>32||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(nickname))return this.json({ok:false,error:'invalid-nickname'},400);
      await this.state.storage.sql.exec('INSERT INTO cosmic_chat_nicknames(owner_username,target_username,nickname,updated_at) VALUES (?,?,?,?) ON CONFLICT(owner_username,target_username) DO UPDATE SET nickname=excluded.nickname,updated_at=excluded.updated_at',user,target,nickname,Date.now());
      return this.json({ok:true,target,nickname});
    }
    if(action==='member-search'){
      const query=String(body.query||'').trim().toLowerCase().slice(0,80);
      const members=await this.chatMemberSummaries(user,80,query);
      return this.json({ok:true,members:members.filter(member=>member.username!==user)});
    }
    if(action==='leaderboard'){
      const rows=await this.state.storage.sql.exec("SELECT p.username,p.display_name,p.xp,p.messages_sent,p.streak_days,COALESCE(a.achievement_xp,0) AS achievement_xp,COALESCE(x.xp_adjustment,0) AS xp_adjustment FROM cosmic_chat_profiles p LEFT JOIN (SELECT username,SUM(xp_awarded) AS achievement_xp FROM cosmic_user_achievements GROUP BY username) a ON a.username=p.username LEFT JOIN (SELECT username,SUM(delta) AS xp_adjustment FROM cosmic_chat_xp_adjustments GROUP BY username) x ON x.username=p.username ORDER BY MAX(0,p.xp+COALESCE(a.achievement_xp,0)+COALESCE(x.xp_adjustment,0)) DESC LIMIT 300").toArray();
      const normalized=rows.map(row=>{const xp=cosmicChatEffectiveXp(row.xp,row.achievement_xp,row.xp_adjustment);return {username:row.username,display_name:row.display_name||row.username,xp,level:cosmicChatLevel(xp).level,messages_sent:Number(row.messages_sent)||0,streak_days:Number(row.streak_days)||0};});
      return this.json({ok:true,levels:[...normalized].sort((a,b)=>b.xp-a.xp).slice(0,50),messages:[...normalized].sort((a,b)=>b.messages_sent-a.messages_sent).slice(0,50),streaks:[...normalized].sort((a,b)=>b.streak_days-a.streak_days).slice(0,50)});
    }
    if(action==='friend-list'){
      const rows=await this.state.storage.sql.exec('SELECT user_a,user_b FROM cosmic_chat_friends WHERE user_a=? OR user_b=? ORDER BY created_at DESC LIMIT 250',user,user).toArray();
      const friends=rows.map(row=>row.user_a===user?row.user_b:row.user_a);
      const incoming=await this.state.storage.sql.exec('SELECT sender FROM cosmic_chat_friend_requests WHERE recipient=? ORDER BY created_at DESC LIMIT 100',user).toArray();
      const outgoing=await this.state.storage.sql.exec('SELECT recipient FROM cosmic_chat_friend_requests WHERE sender=? ORDER BY created_at DESC LIMIT 100',user).toArray();
      return this.json({ok:true,friends,incoming:incoming.map(row=>row.sender),outgoing:outgoing.map(row=>row.recipient)});
    }
    if(action==='friend-request'){
      const target=String(body.target||'').trim().toLowerCase();
      if(!target||target===user||!(await this.chatAccountExists(target)))return this.json({ok:false,error:'invalid-target'},400);
      if(await this.chatBlocked(user,target))return this.json({ok:false,error:'dm-blocked'},403);
      const targetProfile=await this.ensureChatProfile(target);
      const friendPolicy=targetProfile?.friend_policy||'everyone';
      if(friendPolicy==='nobody')return this.json({ok:false,error:'friend-requests-disabled'},403);
      if(friendPolicy==='friends'){
        const previousDm=await this.state.storage.sql.exec("SELECT id FROM cosmic_chat_messages WHERE channel=? AND ((username=? AND recipient=?) OR (username=? AND recipient=?)) LIMIT 1",'dm:'+([user,target].sort().join(':')),user,target,target,user).toArray()[0];
        if(!previousDm)return this.json({ok:false,error:'friend-requests-limited',message:'This member only accepts requests from people they have messaged.'},403);
      }
      const reverse=await this.state.storage.sql.exec('SELECT sender FROM cosmic_chat_friend_requests WHERE sender=? AND recipient=?',target,user).toArray()[0];
      if(reverse){
        const a=user<target?user:target,b=user<target?target:user;
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_friend_requests WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',user,target,target,user);
        await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_friends(user_a,user_b,created_at) VALUES (?,?,?)',a,b,now);
        await this.featureNotify(target,'friend_accepted','Friend request accepted','@'+user+' accepted your friend request.','chat.html',{username:user});
        return this.json({ok:true,accepted:true});
      }
      await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_friend_requests(sender,recipient,created_at) VALUES (?,?,?)',user,target,now);
      await this.featureNotify(target,'friend_request','New friend request','@'+user+' sent you a friend request.','chat.html',{username:user});
      return this.json({ok:true,pending:true});
    }
    if(action==='friend-cancel'){
      const target=String(body.target||'').trim().toLowerCase();
      if(!target||target===user)return this.json({ok:false,error:'invalid-target'},400);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_friend_requests WHERE sender=? AND recipient=?',user,target);
      return this.json({ok:true});
    }
     if(action==='friend-accept'||action==='friend-decline'){
      const sender=String(body.target||'').trim().toLowerCase();
      const found=await this.state.storage.sql.exec('SELECT sender FROM cosmic_chat_friend_requests WHERE sender=? AND recipient=?',sender,user).toArray()[0];
      if(!found)return this.json({ok:false,error:'friend-request-not-found'},404);
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_friend_requests WHERE sender=? AND recipient=?',sender,user);
      if(action==='friend-accept'){
        const a=user<sender?user:sender,b=user<sender?sender:user;
        await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_friends(user_a,user_b,created_at) VALUES (?,?,?)',a,b,now);
      }
      return this.json({ok:true,accepted:action==='friend-accept'});
    }
    if(action==='friend-remove'){
      const target=String(body.target||'').trim().toLowerCase();
      if(!target||target===user)return this.json({ok:false,error:'invalid-target'},400);
      const a=user<target?user:target,b=user<target?target:user;
      await this.state.storage.sql.exec('DELETE FROM cosmic_chat_friends WHERE user_a=? AND user_b=?',a,b);
      return this.json({ok:true});
    }
    if(action==='staff-dashboard'){
      if(!cosmicChatStaff(role))return this.json({ok:false,error:'staff-channel-required'},403);
      const bans=await this.state.storage.sql.exec('SELECT username,banned_by,reason,created_at FROM cosmic_chat_bans ORDER BY created_at DESC LIMIT 100').toArray();
      const mutes=await this.state.storage.sql.exec('SELECT username,muted_by,reason,created_at,expires_at FROM cosmic_chat_mutes ORDER BY created_at DESC LIMIT 100').toArray();
      const warnings=await this.state.storage.sql.exec('SELECT username,COUNT(*) AS count FROM cosmic_chat_warnings GROUP BY username ORDER BY count DESC LIMIT 100').toArray();
      const logs=await this.state.storage.sql.exec('SELECT actor,action,target,reason,created_at FROM cosmic_chat_mod_log ORDER BY created_at DESC LIMIT 100').toArray();
      const reports=await this.state.storage.sql.exec('SELECT r.id,r.reporter,r.message_id,r.message_author,r.channel,r.reason,r.status,r.created_at,r.handled_by,r.handled_at,m.content AS message_content FROM cosmic_chat_reports r LEFT JOIN cosmic_chat_messages m ON m.id=r.message_id ORDER BY CASE r.status WHEN \'open\' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100').toArray();
      return this.json({ok:true,bans,mutes,warnings,logs,reports});
    }
    return this.json({ok:false,error:'unknown-action'},400);
  }


  async featureProgress(username) {
    const row=await this.state.storage.sql.exec(
      'SELECT COALESCE((SELECT SUM(xp_awarded) FROM cosmic_user_achievements WHERE username=?),0) AS achievement_xp, COALESCE((SELECT xp FROM cosmic_chat_profiles WHERE username=?),0) AS profile_xp, COALESCE((SELECT SUM(delta) FROM cosmic_chat_xp_adjustments WHERE username=?),0) AS adjustment_xp',
      username,username,username
    ).toArray()[0];
    const messageXp=Math.max(0,Math.floor(Number(row?.profile_xp)||0));
    const achievementXp=Math.max(0,Math.floor(Number(row?.achievement_xp)||0));
    const ownerAdjustments=Math.floor(Number(row?.adjustment_xp)||0);
    const totalXp=cosmicChatEffectiveXp(messageXp,achievementXp,ownerAdjustments);
    return {...cosmicLevelForXp(totalXp),xp_breakdown:{
      chat_messages:messageXp,achievements:achievementXp,owner_adjustments:ownerAdjustments,total:totalXp
    }};
  }

  async pushHkdfExtract(salt,ikm){
    const key=await crypto.subtle.importKey('raw',salt,{name:'HMAC',hash:'SHA-256'},false,['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC',key,ikm));
  }
  async pushHkdfExpand(prk,info,length){
    const key=await crypto.subtle.importKey('raw',prk,{name:'HMAC',hash:'SHA-256'},false,['sign']);
    let output=new Uint8Array(0),previous=new Uint8Array(0),counter=1;
    while(output.length<length){
      const input=new Uint8Array(previous.length+info.length+1);input.set(previous);input.set(info,previous.length);input[input.length-1]=counter++;
      previous=new Uint8Array(await crypto.subtle.sign('HMAC',key,input));
      const next=new Uint8Array(output.length+previous.length);next.set(output);next.set(previous,output.length);output=next;
    }
    return output.slice(0,length);
  }
  pushBase64Url(bytes){
    let binary='';for(const value of bytes)binary+=String.fromCharCode(value);
    return btoa(binary).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
  }
  pushFromBase64Url(value){
    const normalized=String(value||'').replace(/-/g,'+').replace(/_/g,'/');
    const binary=atob(normalized+'='.repeat((4-normalized.length%4)%4));
    return Uint8Array.from(binary,c=>c.charCodeAt(0));
  }
  pushConcat(...parts){
    const total=parts.reduce((n,p)=>n+p.length,0),out=new Uint8Array(total);let offset=0;
    for(const part of parts){out.set(part,offset);offset+=part.length;}
    return out;
  }
  async deliverWebPush(username,notification){
    const privateJwkRaw=this.env?.COSMIC_VAPID_PRIVATE_JWK,publicKeyRaw=this.env?.COSMIC_VAPID_PUBLIC_KEY;
    if(!privateJwkRaw||!publicKeyRaw)return;
    const preferencesRow=await this.state.storage.sql.exec('SELECT value FROM cosmic_push_preferences WHERE username=?',username).toArray()[0];
    let preferences={friend_request:true,support_reply:true};
    try{if(preferencesRow)preferences=JSON.parse(preferencesRow.value||'{}')}catch(_){}
    if(preferences[notification.type]!==true)return;
    const rows=await this.state.storage.sql.exec('SELECT id,endpoint,subscription FROM cosmic_push_subscriptions WHERE username=? ORDER BY last_seen_at DESC LIMIT 5',username).toArray();
    let privateJwk;try{privateJwk=JSON.parse(privateJwkRaw)}catch(_){return;}
    const signingKey=await crypto.subtle.importKey('jwk',privateJwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    for(const row of rows){
      try{
        const subscription=JSON.parse(row.subscription),endpoint=new URL(row.endpoint);
        const p256dh=this.pushFromBase64Url(subscription.keys.p256dh),authSecret=this.pushFromBase64Url(subscription.keys.auth);
        const uaKey=await crypto.subtle.importKey('raw',p256dh,{name:'ECDH',namedCurve:'P-256'},false,[]);
        const serverPair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
        const serverPublic=new Uint8Array(await crypto.subtle.exportKey('raw',serverPair.publicKey));
        const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:uaKey},serverPair.privateKey,256));
        const authPrk=await this.pushHkdfExtract(authSecret,shared);
        const authInfo=this.pushConcat(new TextEncoder().encode('WebPush: info\0'),p256dh,serverPublic);
        const ikm=await this.pushHkdfExpand(authPrk,authInfo,32);
        const salt=crypto.getRandomValues(new Uint8Array(16));
        const prk=await this.pushHkdfExtract(salt,ikm);
        const cek=await this.pushHkdfExpand(prk,new TextEncoder().encode('Content-Encoding: aes128gcm\0'),16);
        const nonce=await this.pushHkdfExpand(prk,new TextEncoder().encode('Content-Encoding: nonce\0'),12);
        const aesKey=await crypto.subtle.importKey('raw',cek,{name:'AES-GCM'},false,['encrypt']);
        const requestedHref=String(notification?.href||'/cosmic-features.html');
        const safeHref=requestedHref.startsWith('/')&&!requestedHref.startsWith('//')?requestedHref:'/cosmic-features.html';
        const safePayload=JSON.stringify({
          title:String(notification?.title||'Cosmic notification').slice(0,100),
          body:String(notification?.body||'Open Cosmic to view your update.').slice(0,180),
          href:safeHref
        });
        const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,tagLength:128},aesKey,this.pushConcat(new TextEncoder().encode(safePayload),new Uint8Array([2]))));
        const recordHeader=new Uint8Array(21+serverPublic.length);
        recordHeader.set(salt,0);recordHeader.set([0,0,16,0],16);recordHeader[20]=serverPublic.length;recordHeader.set(serverPublic,21);
        const payload=this.pushConcat(recordHeader,encrypted);
        const audience=endpoint.origin;
        const jwtHeader=this.pushBase64Url(new TextEncoder().encode(JSON.stringify({typ:'JWT',alg:'ES256'})));
        const jwtBody=this.pushBase64Url(new TextEncoder().encode(JSON.stringify({aud:audience,exp:Math.floor(Date.now()/1000)+43200,sub:String(this.env?.COSMIC_VAPID_SUBJECT||'mailto:admin@cosmic.example')})));
        const unsigned=jwtHeader+'.'+jwtBody;
        const signature=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signingKey,new TextEncoder().encode(unsigned)));
        const token=unsigned+'.'+this.pushBase64Url(signature);
        const response=await fetch(endpoint.href,{method:'POST',headers:{'Authorization':'vapid t='+token+', k='+publicKeyRaw,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream','TTL':'60','Urgency':'normal'},body:payload});
        if(response.status===404||response.status===410)await this.state.storage.sql.exec('DELETE FROM cosmic_push_subscriptions WHERE id=?',row.id);
        else if(response.ok)await this.state.storage.sql.exec('UPDATE cosmic_push_subscriptions SET last_seen_at=? WHERE id=?',Date.now(),row.id);
      }catch(_){}
    }
  }

  async featureNotify(username,type,title,body,href='',details={}) {
    const now=Date.now(),id=crypto.randomUUID();
    await this.state.storage.sql.exec('INSERT INTO cosmic_notifications (id,username,type,title,body,href,details,created_at) VALUES (?,?,?,?,?,?,?,?)',id,username,type,String(title||'').slice(0,100),String(body||'').slice(0,500),String(href||'').slice(0,300),JSON.stringify(details||{}),now);
    const notification={id,username,type,title:String(title||'').slice(0,100),body:String(body||'').slice(0,500),href:String(href||'').slice(0,300),details,created_at:now,read_at:null};
    try{await this.deliverWebPush(username,notification);}catch(_){}
    return notification;
  }
  async featureCounter(username,event,delta=1,absolute=false) {
    if(!COSMIC_ACHIEVEMENT_TRIGGERS.has(event))return [];
    const now=Date.now(),amount=Math.max(0,Math.min(100000,Math.floor(Number(delta)||0)));
    const priorRow=await this.state.storage.sql.exec(
      'SELECT count FROM cosmic_user_counters WHERE username=? AND event=?',username,event
    ).toArray()[0];
    const priorCount=Math.max(0,Number(priorRow?.count)||0);
    const earnedDelta=absolute?Math.max(0,amount-priorCount):amount;
    await this.state.storage.sql.exec(
      'INSERT INTO cosmic_user_counters (username,event,count,updated_at) VALUES (?,?,?,?) ON CONFLICT(username,event) DO UPDATE SET count = CASE WHEN ? THEN excluded.count ELSE cosmic_user_counters.count + excluded.count END, updated_at=excluded.updated_at',
      username,event,amount,now,absolute?1:0
    );
    // Custom achievements have their own counter. A definition starts at zero
    // for every user when it is created; a user's lifetime history is never
    // retroactively counted toward a new custom achievement.
    if(earnedDelta>0){
      const rows=await this.state.storage.sql.exec(
        'SELECT id,title,created_at FROM cosmic_custom_achievements WHERE trigger_type=? AND created_at<=?',
        event,now
      ).toArray();
      for(const achievement of cosmicUniqueCustomAchievements(rows)){
        if(absolute){
          const existingProgress=await this.state.storage.sql.exec(
            'SELECT source_count FROM cosmic_custom_achievement_progress WHERE username=? AND achievement_id=?',
            username,achievement.id
          ).toArray()[0];
          const baseline=existingProgress?Math.max(0,Number(existingProgress.source_count)||0):priorCount;
          const progressDelta=Math.max(0,amount-baseline);
          await this.state.storage.sql.exec(
            'INSERT INTO cosmic_custom_achievement_progress (username,achievement_id,count,source_count,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(username,achievement_id) DO UPDATE SET count=cosmic_custom_achievement_progress.count+excluded.count,source_count=MAX(cosmic_custom_achievement_progress.source_count,excluded.source_count),updated_at=excluded.updated_at',
            username,achievement.id,progressDelta,Math.max(baseline,amount),now
          );
        }else{
          await this.state.storage.sql.exec(
            'INSERT INTO cosmic_custom_achievement_progress (username,achievement_id,count,source_count,updated_at) VALUES (?,?,?,0,?) ON CONFLICT(username,achievement_id) DO UPDATE SET count=cosmic_custom_achievement_progress.count+excluded.count,updated_at=excluded.updated_at',
            username,achievement.id,earnedDelta,now
          );
        }
      }
    }
    return this.featureEvaluateAchievements(username);
  }
  async featureEvaluateAchievements(username) {
    const builtIn=COSMIC_ACHIEVEMENTS;
    const rawCustomRows=await this.state.storage.sql.exec('SELECT id,title,description,xp,trigger_type,threshold,secret,created_at,ai_polished FROM cosmic_custom_achievements').toArray();
    const customRows=cosmicUniqueCustomAchievements(rawCustomRows);
    const catalog=[...builtIn,...customRows.map(row=>({...row,xp:Number(row.xp),threshold:Number(row.threshold),secret:!!row.secret,custom:true,created_at:Number(row.created_at)}))];
    const counters=await this.state.storage.sql.exec('SELECT event,count,updated_at FROM cosmic_user_counters WHERE username=?',username).toArray();
    const countByEvent=new Map(counters.map(row=>[row.event,{count:Number(row.count)||0,updated_at:Number(row.updated_at)||0}]));
    const customProgressRows=await this.state.storage.sql.exec('SELECT achievement_id,count FROM cosmic_custom_achievement_progress WHERE username=?',username).toArray();
    const customProgress=new Map(customProgressRows.map(row=>[row.achievement_id,Number(row.count)||0]));
    const earned=await this.state.storage.sql.exec('SELECT achievement_id,xp_awarded FROM cosmic_user_achievements WHERE username=?',username).toArray();
    const already=new Map(earned.map(row=>[row.achievement_id,{xp_awarded:Number(row.xp_awarded)||0}]));
    const unlocked=[];
    for(const achievement of catalog){
      const counter=countByEvent.get(achievement.trigger_type);
      const current=achievement.custom?(customProgress.get(achievement.id)||0):(counter?.count||0);
      const threshold=Math.max(1,Number(achievement.threshold)||1);
      if(already.has(achievement.id)){
        const prior=already.get(achievement.id);
        // An old chat achievement may have unlocked from a non-general message.
        // Restore its XP only after #general itself reaches the achievement threshold.
        if(achievement.trigger_type==='chat_message'&&counter&&counter.count>=threshold&&prior.xp_awarded===0&&Number(achievement.xp)>0){
          await this.state.storage.sql.exec('UPDATE cosmic_user_achievements SET xp_awarded=? WHERE username=? AND achievement_id=? AND xp_awarded=0',Number(achievement.xp)||0,username,achievement.id);
        }
        continue;
      }
      if(current<threshold)continue;
      const now=Date.now(),xpAwarded=cosmicAchievementXpAward(achievement.trigger_type,achievement.xp);
      const result=await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_user_achievements (username,achievement_id,unlocked_at,xp_awarded) VALUES (?,?,?,?)',username,achievement.id,now,xpAwarded);
      if(Number(result?.rowsWritten||0)>0){
        const item={id:achievement.id,title:achievement.title,description:achievement.description,xp:xpAwarded,secret:!!achievement.secret,custom:!!achievement.custom,unlocked_at:now};
        unlocked.push(item);
        const xpNote=xpAwarded>0?'  +'+xpAwarded+' XP':'';
        await this.featureNotify(username,'achievement','Achievement unlocked: '+item.title,item.description+xpNote,'chat.html#achievements',{achievement_id:item.id,xp:xpAwarded,unlocked_at:now});
        await this.recordSocialActivity(username,'achievement_unlocked',{title:item.title,achievement_id:item.id});
      }
    }
    return unlocked;
  }
  async featureCatalog(username) {
    await this.featureEvaluateAchievements(username);
    const counters=await this.state.storage.sql.exec('SELECT event,count FROM cosmic_user_counters WHERE username=?',username).toArray();
    const values=new Map(counters.map(row=>[row.event,Number(row.count)||0]));
    const awards=await this.state.storage.sql.exec('SELECT achievement_id,unlocked_at,xp_awarded FROM cosmic_user_achievements WHERE username=?',username).toArray();
    const earned=new Map(awards.map(row=>[row.achievement_id,{unlocked_at:Number(row.unlocked_at),xp_awarded:Number(row.xp_awarded)}]));
    const rawCustomRows=await this.state.storage.sql.exec('SELECT id,title,description,xp,trigger_type,threshold,secret,created_at,ai_polished FROM cosmic_custom_achievements ORDER BY created_at ASC,id ASC').toArray();
    const customRows=cosmicUniqueCustomAchievements(rawCustomRows);
    const customProgressRows=await this.state.storage.sql.exec('SELECT achievement_id,count FROM cosmic_custom_achievement_progress WHERE username=?',username).toArray();
    const customProgress=new Map(customProgressRows.map(row=>[row.achievement_id,Number(row.count)||0]));
    const all=[...COSMIC_ACHIEVEMENTS,...customRows.map(row=>({...row,xp:Number(row.xp),threshold:Number(row.threshold),secret:!!row.secret,custom:true,created_at:Number(row.created_at)}))];
    return all.map(item=>{
      const award=earned.get(item.id),current=item.custom?(customProgress.get(item.id)||0):(values.get(item.trigger_type)||0),threshold=Math.max(1,Number(item.threshold)||1);
      const hidden=!!item.secret&&!award;
      return {id:item.id,title:hidden?'???':item.title,description:hidden?'A hidden achievement. Discover how to unlock it.':item.description,xp:Number(item.xp)||0,trigger_type:item.trigger_type,threshold,secret:!!item.secret,custom:!!item.custom,unlocked:!!award,unlocked_at:award?.unlocked_at||null,xp_awarded:award?.xp_awarded||0,progress:hidden?null:Math.min(current,threshold),progress_percent:hidden?null:Math.max(0,Math.min(100,Math.floor(current/threshold*100)))};
    });
  }
  async updateAccountRequestNotifications(requestId,status,reviewedBy='',reviewedAt=Date.now()) {
    try{
      const rows=await this.state.storage.sql.exec(
        "SELECT id,details FROM cosmic_notifications WHERE username='thedevilangel' AND type='account_signup_request' AND details LIKE ?",
        '%'+String(requestId||'')+'%'
      ).toArray();
      let updated=0;
      for(const row of rows){
        let details={};try{details=JSON.parse(row.details||'{}')}catch(_){}
        if(String(details.request_id||'')!==String(requestId))continue;
        details.request_status=String(status||'missing');
        if(['approved','blocked','cancelled'].includes(details.request_status))details.request_decision=details.request_status;
        else delete details.request_decision;
        if(reviewedAt)details.request_reviewed_at=Number(reviewedAt);
        if(reviewedBy)details.request_reviewed_by=String(reviewedBy);
        const result=await this.state.storage.sql.exec(
          'UPDATE cosmic_notifications SET details=? WHERE id=? AND username=?',
          JSON.stringify(details),row.id,'thedevilangel'
        );
        updated+=Number(result?.rowsWritten||0);
      }
      return updated;
    }catch(error){
      console.warn('Cosmic signup notification update failed:',String(error?.name||'Error'));
      return 0;
    }
  }
  async cosmicFeatures(request) {
    const parsed=await this.readLimitedJson(request,32768);
    if(!parsed.ok)return this.json({ok:false,error:parsed.error},parsed.status);
    const body=parsed.value,action=String(body.action||'');
    const isSafeWorkspacePath=value=>{
      if(typeof value!=='string'||!value.startsWith('/')||value.startsWith('//')||/[\\?#\\u0000-\\u001f\\u007f]/.test(value))return false;
      try{
        const parsedUrl=new URL(value,'https://cosmic.internal');
        const decoded=decodeURIComponent(parsedUrl.pathname);
        if(parsedUrl.origin!=='https://cosmic.internal'||decoded.includes('\\\\')||decoded.split('/').some(part=>part==='.'||part==='..'))return false;
        return ['/','/index.html','/chat.html','/cosmic-features.html','/cosmic-studio.html','/cosmic-repair.html'].includes(decoded)
          || ['/pages/lessons/','/apps/','/youtube/','/settings/'].some(prefix=>decoded.startsWith(prefix));
      }catch(_){return false;}
    };
    if(action==='account_request_status'){
      const requestId=String(body.request_id||'').trim().slice(0,80),requestToken=String(body.request_token||'');
      if(!requestId||!requestToken)return this.json({ok:false,error:'invalid-request'},400);
      if(!(await this.consumeRateLimit('account-request-status:'+requestId,720,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const requestRow=await this.state.storage.sql.exec('SELECT request_token_hash,username,status FROM cosmic_account_requests WHERE id=?',requestId).toArray()[0];
      if(!requestRow||requestRow.request_token_hash!==await this.hashSessionToken(requestToken))return this.json({ok:false,error:'invalid-request'},403);
      return this.json({ok:true,status:requestRow.status,username:requestRow.username});
    }
    if(action==='device_login_request_status'){
      const requestId=String(body.request_id||'').trim().slice(0,80),requestToken=String(body.request_token||'');
      if(!requestId||!requestToken)return this.json({ok:false,error:'invalid-request'},400);
      if(!(await this.consumeRateLimit('device-login-status:'+requestId,720,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const row=await this.state.storage.sql.exec(
        'SELECT request_token_hash,username,status,expires_at FROM cosmic_device_login_requests WHERE id=?',requestId
      ).toArray()[0];
      if(!row||row.request_token_hash!==await this.hashSessionToken(requestToken))return this.json({ok:false,error:'invalid-request'},403);
      let status=String(row.status||'missing');
      if(status==='pending'&&Number(row.expires_at)<=Date.now()){
        await this.state.storage.sql.exec(
          "UPDATE cosmic_device_login_requests SET status='expired',reviewed_at=?,reviewed_by='system' WHERE id=? AND status='pending'",
          Date.now(),requestId
        );
        status=String((await this.state.storage.sql.exec('SELECT status FROM cosmic_device_login_requests WHERE id=?',requestId).toArray()[0]?.status)||'expired');
      }
      return this.json({ok:true,status,username:row.username});
    }
    if(action==='account_request_cancel'){
      const requestId=String(body.request_id||'').trim().slice(0,80),requestToken=String(body.request_token||'');
      if(!requestId||!requestToken)return this.json({ok:false,error:'invalid-request'},400);
      if(!(await this.consumeRateLimit('account-request-cancel:'+requestId,4,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const requestRow=await this.state.storage.sql.exec('SELECT request_token_hash,status FROM cosmic_account_requests WHERE id=?',requestId).toArray()[0];
      if(!requestRow||requestRow.request_token_hash!==await this.hashSessionToken(requestToken))return this.json({ok:false,error:'invalid-request'},403);
      // A lost response must not make a successful cancellation appear to fail
      // when the same private request token retries the action.
      if(requestRow.status==='cancelled')return this.json({ok:true,status:'cancelled',already_cancelled:true});
      if(requestRow.status!=='pending')return this.json({ok:false,error:'request-not-cancellable',status:requestRow.status},409);
      await this.state.storage.sql.exec("UPDATE cosmic_account_requests SET status='cancelled',password_salt='',password_hash='',review_started_at=0 WHERE id=? AND status='pending'",requestId);
      const latest=await this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',requestId).toArray()[0];
      if(latest?.status!=='cancelled')return this.json({ok:false,error:'request-not-cancellable',status:latest?.status||'missing'},409);
      await this.updateAccountRequestNotifications(requestId,'cancelled','',Date.now());
      return this.json({ok:true,status:'cancelled'});
    }
    const auth=await this.authenticatedAccount(request,body);
    if(!auth&&action!=='public_profile_get')return this.json({ok:false,error:'unauthorized'},401);
    const user=auth?.key||'';
    if(action==='owner_cloud_gaming'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      return this.json({ok:true,app:{name:'Cosmic Cloud Gaming',description:'Discover and launch games through a third-party cloud streaming service.',path:'cosmic-cloud-gaming/index.html',entry:'',icon:'fas fa-gamepad',category:'Games',tags:['gaming','cloud','streaming'],featured:true}});
    }
    const sharedCommunityActions=new Set([
      'community-list','community-create','community-invite','community-accept','community-decline',
      'community-channel-create','community-role-set','community-member-remove','community-leave',
      'community-rename','community-directory','community-join-request','community-join-requests',
      'community-join-decide','community-qa-list','community-qa-create','community-qa-answer',
      'community-qa-upvote','community-qa-accept','community-event-create','community-event-list',
      'community-event-rsvp','community-event-rsvp-list','community-poll-create','community-poll-list',
      'community-poll-vote','community-poll-close','handoff-send','handoff-list','handoff-mark-read',
      'handoff-dismiss','quest-board-get','quest-board-update'
    ]);
    if(sharedCommunityActions.has(action)){
      if(!(await this.consumeRateLimit('community-feature-api:'+user,120,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      return this.chatCommunityAction(auth,body,action);
    }
    if(action==='device_login_requests_list'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const now=Date.now(),retention=30*24*60*60*1000;
      await this.state.storage.sql.exec(
        "UPDATE cosmic_device_login_requests SET status='expired',reviewed_at=?,reviewed_by='system' WHERE status='pending' AND expires_at<=?",
        now,now
      );
      // IP addresses are shown only in this owner-only queue and are retained
      // for at most 30 days so old request metadata is not kept indefinitely.
      await this.state.storage.sql.exec('DELETE FROM cosmic_device_login_requests WHERE created_at<?',now-retention);
      const requests=await this.state.storage.sql.exec(
        "SELECT id,username,ip_address,user_agent,created_at,expires_at,status FROM cosmic_device_login_requests WHERE status='pending' AND expires_at>? ORDER BY created_at ASC LIMIT 100",
        now
      ).toArray();
      return this.json({ok:true,requests,pending_count:requests.length});
    }
    if(action==='device_login_request_decide'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const requestId=String(body.request_id||'').trim().slice(0,80);
      const decision=String(body.decision||'').toLowerCase();
      if(!requestId||!['allow','block'].includes(decision))return this.json({ok:false,error:'invalid-request-decision'},400);
      const now=Date.now();
      try{
        const result=this.state.storage.transactionSync(()=>{
          const row=this.state.storage.sql.exec(
            'SELECT id,username,device_key,status,expires_at FROM cosmic_device_login_requests WHERE id=?',requestId
          ).toArray()[0];
          if(!row)throw new Error('request-not-found');
          if(row.status==='approved'){
            if(decision==='allow')return {status:'approved',username:row.username,already_reviewed:true};
            throw new Error('request-already-approved');
          }
          if(row.status==='blocked'){
            if(decision==='block')return {status:'blocked',username:row.username,already_reviewed:true};
            throw new Error('request-already-blocked');
          }
          if(row.status!=='pending')throw new Error('request-not-actionable');
          if(Number(row.expires_at)<=now){
            this.state.storage.sql.exec(
              "UPDATE cosmic_device_login_requests SET status='expired',reviewed_at=?,reviewed_by='system' WHERE id=? AND status='pending'",
              now,requestId
            );
            return {status:'expired',username:row.username};
          }
          const trustedUsername=String(row.username||'').normalize('NFC').trim().toLowerCase();
          if(decision==='allow'){
            this.state.storage.sql.exec(
              'INSERT INTO cosmic_chat_device_sessions(username,device_key,last_seen_at) VALUES (?,?,?) ON CONFLICT(username,device_key) DO UPDATE SET last_seen_at=excluded.last_seen_at',
              trustedUsername,row.device_key,now
            );
          }
          this.state.storage.sql.exec(
            'UPDATE cosmic_device_login_requests SET status=?,reviewed_at=?,reviewed_by=? WHERE id=? AND status=\'pending\'',
            decision==='allow'?'approved':'blocked',now,user,requestId
          );
          const saved=this.state.storage.sql.exec(
            'SELECT status FROM cosmic_device_login_requests WHERE id=?',requestId
          ).toArray()[0];
          if(saved?.status!==(decision==='allow'?'approved':'blocked'))throw new Error('request-state-changed');
          if(decision==='allow'){
            const trusted=this.state.storage.sql.exec(
              'SELECT device_key FROM cosmic_chat_device_sessions WHERE username=? AND device_key=?',trustedUsername,row.device_key
            ).toArray()[0];
            if(!trusted)throw new Error('device-trust-not-saved');
          }
          return {status:saved.status,username:row.username};
        });
        if(result.status==='expired')return this.json({ok:false,error:'request-expired',status:'expired'},409);
        return this.json({ok:true,...result});
      }catch(error){
        const code=String(error?.message||'device-login-request-failed');
        const statuses={
          'request-not-found':404,
          'request-already-approved':409,
          'request-already-blocked':409,
          'request-not-actionable':409,
          'request-state-changed':409,
          'device-trust-not-saved':503
        };
        return this.json({ok:false,error:statuses[code]?code:'device-login-request-failed'},statuses[code]||503);
      }
    }
    if(action==='account_requests_list'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const rows=await this.state.storage.sql.exec(
        "SELECT id,username,password_salt,password_hash,preferred_name,private_name_prompted,request_message,status,created_at,reviewed_at,review_started_at FROM cosmic_account_requests WHERE status IN ('pending','approving','approved') ORDER BY created_at ASC LIMIT 250"
      ).toArray();
      const now=Date.now(),requests=[];
      for(const row of rows){
        let status=String(row.status||'unknown'),stale=false,statusMessage='';
        const account=await this.state.storage.sql.exec(
          'SELECT username,account_token,password_salt,password_hash,created_at FROM accounts WHERE username=? COLLATE NOCASE',row.username
        ).toArray()[0];
        const credentialsMatch=!!(account&&account.account_token&&row.password_salt&&row.password_hash&&
          account.password_salt===row.password_salt&&account.password_hash===row.password_hash);
        if(status==='approved'){
          // Approval creates the account and records review at the same time.
          // A later password reset rotates the hash/salt; it does not reopen an
          // already completed request. Never change or restore account credentials.
          const createdByApproval=!!(account?.account_token&&Number(row.reviewed_at)>0&&Number(account.created_at)===Number(row.reviewed_at));
          if(credentialsMatch||createdByApproval)continue;
          if(!account&&row.password_salt&&row.password_hash){
            this.state.storage.sql.exec(
              "UPDATE cosmic_account_requests SET status='pending',review_started_at=0 WHERE id=? AND status='approved' AND password_salt=? AND password_hash=?",
              row.id,row.password_salt,row.password_hash
            );
            status=String((await this.state.storage.sql.exec(
              'SELECT status FROM cosmic_account_requests WHERE id=?',row.id
            ).toArray()[0]?.status||'approved'));
            stale=status==='pending';
            statusMessage=stale?'A previous approval did not create the account. This request has been reset and can be retried now.':'The request changed while Cosmic was recovering it. Refresh the queue.';
          }else{
            status='account-mismatch';
            statusMessage=account
              ?'An account with this username exists, but its saved credentials do not match this request. Cosmic will not overwrite an existing account.'
              :'This older approval has no recoverable password record. Ask the applicant to submit a fresh signup request.';
          }
        }else if(status==='approving'){
          if(credentialsMatch){
            const finalized=this.state.storage.transactionSync(()=>{
              this.state.storage.sql.exec(
                "UPDATE cosmic_account_requests SET status='approved',reviewed_at=COALESCE(reviewed_at,?),reviewed_by=CASE WHEN reviewed_by='' THEN ? ELSE reviewed_by END,review_started_at=0 WHERE id=? AND status='approving'",
                now,user,row.id
              );
              const latest=this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',row.id).toArray()[0];
              return latest?.status==='approved';
            });
            if(finalized){
              await this.updateAccountRequestNotifications(row.id,'approved',user,now);
              continue;
            }
            status=String((await this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',row.id).toArray()[0]?.status)||'approving');
            statusMessage='Cosmic could not verify the final approval state. Refresh the queue before retrying.';
          }else if(account){
            status='account-mismatch';
            statusMessage='An account with this username exists, but its credentials do not match this request. Cosmic will not overwrite it.';
          }else if(row.password_salt&&row.password_hash){
            this.state.storage.sql.exec(
              "UPDATE cosmic_account_requests SET status='pending',review_started_at=0 WHERE id=? AND status='approving'",
              row.id
            );
            status=String((await this.state.storage.sql.exec(
              'SELECT status FROM cosmic_account_requests WHERE id=?',row.id
            ).toArray()[0]?.status||'approving'));
            stale=status==='pending';
            statusMessage=stale?'An earlier approval attempt was interrupted. The request is now retryable; no waiting period is required.':'The request changed while Cosmic was recovering it. Refresh the queue.';
          }else{
            status='account-mismatch';
            statusMessage='This interrupted request has no recoverable password record. Ask the applicant to submit a fresh signup request.';
          }
        }
        if(!['pending','approving','account-mismatch'].includes(status))continue;
        requests.push({
          id:String(row.id),
          username:String(row.username),
          preferred_name:String(row.preferred_name||''),
          private_name_prompted:!!Number(row.private_name_prompted),
          request_message:String(row.request_message||''),
          status,
          stale,
          status_message:statusMessage,
          created_at:Number(row.created_at)||0,
          review_started_at:Number(row.review_started_at)||0
        });
      }
      return this.json({
        ok:true,
        requests,
        pending_count:requests.filter(row=>row.status==='pending').length,
        processing_count:requests.filter(row=>row.status==='approving').length,
        needs_attention_count:requests.filter(row=>row.status==='account-mismatch').length,
        checked_at:now
      });
    }
    if(action==='account_request_decide'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const requestId=String(body.request_id||'').trim().slice(0,80),decision=String(body.decision||'').toLowerCase();
      if(!requestId||!['allow','block'].includes(decision))return this.json({ok:false,error:'invalid-request-decision'},400);
      const now=Date.now();
      const syncNotifications=status=>this.updateAccountRequestNotifications(requestId,status,user,now);
      const accountMatchesRequest=(account,row)=>!!(account&&account.account_token&&row?.password_salt&&row?.password_hash&&
        account.password_salt===row.password_salt&&account.password_hash===row.password_hash);
      try{
        // There is no separate "approving" claim anymore. The account write and
        // terminal request update happen together, so a failed click never leaves
        // a two-minute lock behind. A repeated click safely reads the saved row.
        const committed=this.state.storage.transactionSync(()=>{
          const requestRow=this.state.storage.sql.exec(
            'SELECT id,username,password_salt,password_hash,preferred_name,private_name_prompted,status FROM cosmic_account_requests WHERE id=?',
            requestId
          ).toArray()[0];
          if(!requestRow)throw new Error('request-not-found');
          if(cosmicUsernameKey(requestRow.username)===COSMIC_TEST_ACCOUNT)throw new Error('username-reserved');
          if(requestRow.status==='cancelled')throw new Error('request-cancelled');
          if(requestRow.status==='blocked'){
            if(decision==='block')return {status:'blocked',username:requestRow.username,already_reviewed:true};
            throw new Error('request-not-actionable');
          }
          const existing=this.state.storage.sql.exec(
            'SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username=? COLLATE NOCASE',
            requestRow.username
          ).toArray()[0];
          if(requestRow.status==='approved'&&accountMatchesRequest(existing,requestRow)){
            if(decision==='block')throw new Error('request-already-approved');
            return {status:'approved',username:existing.username,account_verified:true,already_reviewed:true};
          }
          if(existing&&!accountMatchesRequest(existing,requestRow))throw new Error('account-credential-mismatch');
          if(!requestRow.password_salt||!requestRow.password_hash)throw new Error('account-not-verified');
          if(decision==='block'){
            this.state.storage.sql.exec(
              "UPDATE cosmic_account_requests SET status='blocked',password_salt='',password_hash='',reviewed_at=?,reviewed_by=?,review_started_at=0 WHERE id=? AND status IN ('pending','approving','approved')",
              now,user,requestId
            );
            const saved=this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',requestId).toArray()[0];
            if(saved?.status!=='blocked')throw new Error('request-state-changed');
            return {status:'blocked',username:requestRow.username};
          }
          if(!existing){
            // Do not infer insert success from rowsWritten: Cloudflare counts
            // primary-key/index writes as well as the table row. Verify the actual
            // persisted credentials with the SELECT immediately below instead.
            this.state.storage.sql.exec(
              'INSERT INTO accounts (username,created_at,account_token,password_salt,password_hash) VALUES (?,?,?,?,?)',
              requestRow.username,now,crypto.randomUUID(),requestRow.password_salt,requestRow.password_hash
            );
          }
          const savedAccount=this.state.storage.sql.exec(
            'SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username=? COLLATE NOCASE',
            requestRow.username
          ).toArray()[0];
          if(!accountMatchesRequest(savedAccount,requestRow))throw new Error('account-verification-failed');
          this.state.storage.sql.exec(
            'INSERT OR IGNORE INTO usernames (username, created_at) VALUES (?, ?)',requestRow.username,now
          );
          if(requestRow.device_key){
            this.state.storage.sql.exec(
              'INSERT INTO cosmic_chat_device_sessions(username,device_key,last_seen_at) VALUES (?,?,?) ON CONFLICT(username,device_key) DO UPDATE SET last_seen_at=excluded.last_seen_at',
              String(requestRow.username||'').normalize('NFC').trim().toLowerCase(),requestRow.device_key,now
            );
          }
          if(requestRow.preferred_name||Number(requestRow.private_name_prompted)){
            this.state.storage.sql.exec(
              'INSERT INTO cosmic_private_identity (username,preferred_name,dismissed_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(username) DO UPDATE SET preferred_name=excluded.preferred_name,dismissed_at=excluded.dismissed_at,updated_at=excluded.updated_at',
              requestRow.username,requestRow.preferred_name||'',requestRow.preferred_name?null:now,now
            );
          }
          this.state.storage.sql.exec(
            "UPDATE cosmic_account_requests SET status='approved',reviewed_at=COALESCE(reviewed_at,?),reviewed_by=CASE WHEN reviewed_by='' THEN ? ELSE reviewed_by END,review_started_at=0 WHERE id=? AND status IN ('pending','approving','approved')",
            now,user,requestId
          );
          const latest=this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',requestId).toArray()[0];
          const verified=this.state.storage.sql.exec(
            'SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username=? COLLATE NOCASE',
            requestRow.username
          ).toArray()[0];
          if(latest?.status!=='approved'||!accountMatchesRequest(verified,requestRow))throw new Error('account-verification-failed');
          return {status:'approved',username:verified.username,account_verified:true};
        });
        await syncNotifications(committed.status);
        return this.json({ok:true,...committed});
      }catch(error){
        console.error('Cosmic account approval failed:',String(error?.message||error?.name||'Error'));
        const code=['username-reserved','request-not-found','request-cancelled','request-not-actionable','request-already-approved','account-not-verified','account-credential-mismatch','account-verification-failed','request-state-changed'].includes(error?.message)
          ?error.message:'account-storage-write-unavailable';
        const status=code==='request-not-found'?404:code==='account-storage-write-unavailable'?503:409;
        return this.json({ok:false,error:code,message:code==='account-not-verified'
          ?'The old request no longer has a recoverable password record. Ask the applicant to submit a fresh signup request.'
          :undefined},status);
      }
    }
    const actionFlag = action.startsWith('achievement_')&&action!=='achievement_create' ? 'achievements'
      : action.startsWith('accessibility_') ? 'accessibility'
      : action.startsWith('quiz_pack_') ? 'quiz_packs'
      : action.startsWith('support_ticket_') ? 'help_tickets'
      : action.startsWith('youtube_') ? 'youtube_library'
      : action.startsWith('sync_preferences_') ? 'sync_controls'
      : action.startsWith('workspace_') ? 'spaces_workspaces'
      : action.startsWith('public_profile_') ? 'public_profiles'
      : action.startsWith('showcase_') ? 'public_profiles'
      : action.startsWith('notification') ? 'notifications'
      : '';
    if(actionFlag){
      const flag=await this.state.storage.sql.exec('SELECT enabled FROM cosmic_feature_flags WHERE flag_key=?',actionFlag).toArray()[0];
      if(flag&&Number(flag.enabled)!==1)return this.json({ok:false,error:'feature-disabled',feature:actionFlag},404);
    }
    if(action==='achievement_list'){
      const unlocked=body.record_visit===false?[]:await this.featureCounter(user,'visit',1,false);
      const progress=await this.featureProgress(user),achievements=await this.featureCatalog(user);
      return this.json({ok:true,progress,achievements,newly_unlocked:unlocked,admin:user==='thedevilangel'});
    }
    if(action==='achievement_create'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const title=typeof body.title==='string'?body.title.trim().slice(0,100):'';
      const description=typeof body.description==='string'?body.description.trim().slice(0,500):'';
      const xp=Math.floor(Number(body.xp)||0),trigger=String(body.trigger_type||''),threshold=Math.floor(Number(body.threshold)||0),secret=!!body.secret;
      if(!title||!description)return this.json({ok:false,error:'missing-fields'},400);
      if(!Number.isInteger(xp)||xp<1||xp>1000||!Number.isInteger(threshold)||threshold<1||threshold>10000||!COSMIC_ACHIEVEMENT_TRIGGERS.has(trigger))return this.json({ok:false,error:'invalid-achievement-config'},400);
      const id='custom_'+crypto.randomUUID(),now=Date.now(),titleKey=cosmicAchievementTitleKey(title);
      let saved;
      try{
        saved=this.state.storage.transactionSync(()=>{
          const existing=this.state.storage.sql.exec('SELECT id,title,created_at FROM cosmic_custom_achievements').toArray();
          if(existing.some(row=>cosmicAchievementTitleKey(row.title)===titleKey))return {duplicate:true};
          this.state.storage.sql.exec(
            'INSERT INTO cosmic_custom_achievements (id,title,description,xp,trigger_type,threshold,secret,created_by,created_at,ai_polished) VALUES (?,?,?,?,?,?,?,?,?,?)',
            id,title,description,xp,trigger,threshold,secret?1:0,user,now,body.ai_polished===true?1:0
          );
          const row=this.state.storage.sql.exec(
            'SELECT id,title,description,xp,trigger_type,threshold,secret,created_by,created_at,ai_polished FROM cosmic_custom_achievements WHERE id=?',
            id
          ).toArray()[0];
          if(!row)throw new Error('achievement-write-not-confirmed');
          this.state.storage.sql.exec(
            'INSERT OR IGNORE INTO cosmic_custom_achievement_progress (username,achievement_id,count,source_count,updated_at) SELECT username,?,0,count,? FROM cosmic_user_counters WHERE event=?',
            id,now,trigger
          );
          return row;
        });
      }catch(error){
        console.error('Custom achievement creation failed:',String(error?.name||'Error'));
        return this.json({ok:false,error:'achievement-write-unavailable'},503);
      }
      if(saved?.duplicate)return this.json({ok:false,error:'achievement-title-exists'},409);
      if(!saved)return this.json({ok:false,error:'achievement-write-not-confirmed'},503);
      return this.json({ok:true,achievement:{id:saved.id,title:saved.title,description:saved.description,xp:Number(saved.xp),trigger_type:saved.trigger_type,threshold:Number(saved.threshold),secret:!!Number(saved.secret),custom:true,created_at:Number(saved.created_at)}});
    }
    if(action==='notifications_list'){
      const rows=await this.state.storage.sql.exec('SELECT id,type,title,body,href,details,created_at,read_at FROM cosmic_notifications WHERE username=? ORDER BY created_at DESC LIMIT 100',user).toArray();
      const notifications=[];
      for(const row of rows){
        let details={};try{details=JSON.parse(row.details||'{}')}catch(_){}
        if(row.type==='account_signup_request'&&details.request_id){
          const request=await this.state.storage.sql.exec('SELECT status,created_at,review_started_at,username,password_salt,password_hash FROM cosmic_account_requests WHERE id=?',String(details.request_id)).toArray()[0];
          let requestStatus=String(request?.status||'missing');
          let requestStale=false;
          if(request&&['approving','approved'].includes(requestStatus)){
            const existing=await this.state.storage.sql.exec(
              'SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username=? COLLATE NOCASE',request.username
            ).toArray()[0];
            const matches=!!(existing&&existing.account_token&&request.password_salt&&request.password_hash&&
              existing.password_salt===request.password_salt&&existing.password_hash===request.password_hash);
            if(matches){
              if(requestStatus!=='approved'){
                const reviewedAt=Date.now();
                const recovered=this.state.storage.transactionSync(()=>{
                  this.state.storage.sql.exec(
                    "UPDATE cosmic_account_requests SET status='approved',reviewed_at=COALESCE(reviewed_at,?),reviewed_by=CASE WHEN reviewed_by='' THEN ? ELSE reviewed_by END,review_started_at=0 WHERE id=? AND status='approving'",
                    reviewedAt,'thedevilangel',String(details.request_id)
                  );
                  const latest=this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',String(details.request_id)).toArray()[0];
                  return latest?.status==='approved';
                });
                if(recovered)await this.updateAccountRequestNotifications(String(details.request_id),'approved','thedevilangel',reviewedAt);
                requestStatus=recovered?'approved':String((await this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',String(details.request_id)).toArray()[0]?.status||'approving'));
              }
            }else if(!existing&&request.password_salt&&request.password_hash){
              // Persist recovery: merely displaying "pending" while the database
              // still says "approving" causes the next click to say "wait" again.
              this.state.storage.sql.exec(
                "UPDATE cosmic_account_requests SET status='pending',review_started_at=0 WHERE id=? AND status=?",
                String(details.request_id),requestStatus
              );
              requestStatus=String(
                (await this.state.storage.sql.exec('SELECT status FROM cosmic_account_requests WHERE id=?',String(details.request_id)).toArray()[0]?.status)||'missing'
              );
              requestStale=requestStatus==='pending';
              if(requestStale)await this.updateAccountRequestNotifications(String(details.request_id),'pending','',0);
            }else{
              requestStatus='account-mismatch';
            }
          }
          details.request_status=requestStatus;
          details.request_stale=requestStale;
          if(requestStale)details.request_status_message='An earlier approval attempt was interrupted. The request is now retryable; no waiting period is required.';
          else delete details.request_status_message;
          if(['approved','blocked','cancelled'].includes(requestStatus))details.request_decision=requestStatus;
          else delete details.request_decision;
        }
        notifications.push({...row,created_at:Number(row.created_at),read_at:row.read_at?Number(row.read_at):null,details});
      }
      return this.json({ok:true,unread_count:rows.filter(row=>!row.read_at).length,notifications});
    }
    if(action==='notification_read'){
      const id=String(body.id||'').slice(0,80);if(!id)return this.json({ok:false,error:'missing-id'},400);
      const row=await this.state.storage.sql.exec('SELECT id,type FROM cosmic_notifications WHERE id=? AND username=?',id,user).toArray()[0];
      if(row){await this.state.storage.sql.exec('UPDATE cosmic_notifications SET read_at=? WHERE id=? AND username=? AND read_at IS NULL',Date.now(),id,user);if(!['direct_message','group_dm_message'].includes(String(row.type||'')))await this.featureCounter(user,'notification_read',1,false);}
      return this.json({ok:true,marked:!!row});
    }
    if(action==='notifications_clear'){
      await this.state.storage.sql.exec('DELETE FROM cosmic_notifications WHERE username=? AND read_at IS NOT NULL',user);
      return this.json({ok:true});
    }
    if(action==='chat_search'){
      if(!(await this.consumeRateLimit('chat-search:'+user,20,60000)))return this.json({ok:false,error:'rate-limited'},429);
      const query=String(body.query||'').trim().slice(0,100);if(query.length<2)return this.json({ok:false,error:'query-too-short'},400);
      const role=await this.chatRole(user),peer=String(body.peer||'').trim();
      const selected=await this.chatReadMessages(auth,role,body.channel||'general',peer);
      if(!selected.ok)return this.json(selected,403);
      const clauses=['channel=?','deleted_at IS NULL','is_system=0','content LIKE ?'],args=[selected.channel,'%'+query.replace(/[\\%_]/g,'\\$&')+'%'];
      const sender=String(body.sender||'').trim().toLowerCase();if(sender){clauses.push('username=?');args.push(sender.slice(0,128));}
      const after=Number(body.after)||0,before=Number(body.before)||0;if(after>0){clauses.push('created_at>=?');args.push(after);}if(before>0){clauses.push('created_at<=?');args.push(before);}
      args.push(Math.max(1,Math.min(50,Number(body.limit)||30)));
      const rows=await this.state.storage.sql.exec('SELECT id,channel,username,content,created_at,edited_at FROM cosmic_chat_messages WHERE '+clauses.join(' AND ')+' ORDER BY created_at DESC LIMIT ?',...args).toArray();
      if(selected.channel==='general')await this.featureCounter(user,'search',1,false);
      return this.json({ok:true,query,channel:selected.channel,results:rows.map(row=>({...row,created_at:Number(row.created_at),edited_at:row.edited_at?Number(row.edited_at):null}))});
    }
    if(action==='bookmark_list'){
      const rows=await this.state.storage.sql.exec('SELECT b.message_id,b.channel,b.created_at,m.username,m.content,m.created_at AS message_created_at,m.deleted_at FROM cosmic_chat_bookmarks b JOIN cosmic_chat_messages m ON m.id=b.message_id WHERE b.username=? ORDER BY b.created_at DESC LIMIT 100',user).toArray();
      const filtered=[];
      for(const row of rows){
        if(row.deleted_at)continue;
        let peer='';
        if(String(row.channel).startsWith('dm:')){const participants=String(row.channel).split(':').slice(1);if(!participants.includes(user))continue;peer=participants.find(name=>name!==user)||'';if(!peer||await this.chatBlocked(user,peer))continue;}
        else if(!COSMIC_CHAT_CHANNELS.some(item=>item.id===row.channel&&item.id!=='mod-chat')){if(row.channel==='mod-chat'&&!(await cosmicChatStaff(await this.chatRole(user))))continue;else continue;}
        filtered.push({message_id:row.message_id,channel:row.channel,bookmark_created_at:Number(row.created_at),username:row.username,content:row.content,created_at:Number(row.message_created_at),peer:peer||null});
      }
      return this.json({ok:true,bookmarks:filtered});
    }
    if(action==='bookmark_add'){
      const id=String(body.message_id||'').slice(0,80);if(!id)return this.json({ok:false,error:'missing-id'},400);
      const row=await this.state.storage.sql.exec('SELECT id,channel FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL AND is_system=0',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'message-not-found'},404);
      let peer=String(body.peer||'').trim();
      if(String(row.channel).startsWith('dm:')){const pair=String(row.channel).split(':').slice(1);if(!pair.includes(user))return this.json({ok:false,error:'forbidden'},403);peer=pair.find(name=>name!==user)||'';}
      const visible=await this.chatReadMessages(auth,await this.chatRole(user),String(row.channel).startsWith('dm:')?'dm':row.channel,peer);
      if(!visible.ok||visible.channel!==row.channel)return this.json({ok:false,error:'forbidden'},403);
      const ins=await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_chat_bookmarks (username,message_id,channel,created_at) VALUES (?,?,?,?)',user,id,row.channel,Date.now());
      let unlocked=[];
      if(Number(ins?.rowsWritten||0)>0){
        const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_chat_bookmarks WHERE username=?',user).toArray()[0]?.count)||0);
        if(row.channel==='general')unlocked=await this.featureCounter(user,'bookmark',count,true);
      }
      return this.json({ok:true,bookmarked:true,newly_unlocked:unlocked});
    }
    if(action==='bookmark_remove'){
      const id=String(body.message_id||'').slice(0,80);await this.state.storage.sql.exec('DELETE FROM cosmic_chat_bookmarks WHERE username=? AND message_id=?',user,id);return this.json({ok:true});
    }
    if(action==='favorite_set'){
      const id=String(body.item_id||'').trim(),name=String(body.item_name||'').trim().slice(0,160),kind=body.kind==='app'?'app':'game';
      if(!id||id.length>180||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(id)||!name)return this.json({ok:false,error:'invalid-favorite'},400);
      if(body.favorite===false)await this.state.storage.sql.exec('DELETE FROM cosmic_feature_favorites WHERE username=? AND item_id=?',user,id);
      else await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_feature_favorites (username,item_id,item_name,kind,created_at) VALUES (?,?,?,?,?)',user,id,name,kind,Date.now());
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_feature_favorites WHERE username=? AND kind=?',user,kind).toArray()[0]?.count)||0);
      const unlocked=kind==='game'?await this.featureCounter(user,'favorite',count,true):[];
      return this.json({ok:true,count,newly_unlocked:unlocked});
    }
    if(action==='public_profile_get'){
      const target=cosmicUsernameKey(String(body.username||user));if(!await this.chatAccountExists(target))return this.json({ok:false,error:'profile-not-found'},404);
      const row=await this.state.storage.sql.exec('SELECT username,enabled,display_name,bio,avatar_color,selected_badges,show_favorites,updated_at FROM cosmic_profile_public WHERE username=?',target).toArray()[0];
      if(!row)return this.json({ok:true,profile:{username:target,enabled:false,display_name:target,bio:'',avatar_color:'#2dccff',selected_badges:[],favorites:[],showcase:{},updated_at:null}});
      if(target!==user&&!row.enabled)return this.json({ok:false,error:'profile-private'},403);
      let selected=[];try{selected=JSON.parse(row.selected_badges||'[]')}catch(_){}
      let favorites=[];
      if(!!row.show_favorites&&row.enabled||target===user&&!!row.show_favorites){
        favorites=await this.state.storage.sql.exec('SELECT item_id,item_name,kind FROM cosmic_feature_favorites WHERE username=? ORDER BY created_at DESC LIMIT 25',target).toArray();
      }
      let showcase={featured_games:[],featured_badges:[],featured_guides:[],featured_communities:[],introduction:'',preferred_categories:'',visibility:{favorites:false,badges:false,guides:false,communities:false,intro:false}};
      const showcaseRow=await this.state.storage.sql.exec('SELECT featured_games,featured_badges,featured_guides,featured_communities,introduction,preferred_categories,visibility_favorites,visibility_badges,visibility_guides,visibility_communities,visibility_intro FROM cosmic_player_showcase WHERE username=?',target).toArray()[0];
      if(showcaseRow){
        try{showcase.featured_games=JSON.parse(showcaseRow.featured_games||'[]')}catch(_){}
        try{showcase.featured_badges=JSON.parse(showcaseRow.featured_badges||'[]')}catch(_){}
        try{showcase.featured_guides=JSON.parse(showcaseRow.featured_guides||'[]')}catch(_){}
        try{showcase.featured_communities=JSON.parse(showcaseRow.featured_communities||'[]')}catch(_){}
        showcase.introduction=showcaseRow.introduction||'';
        showcase.preferred_categories=showcaseRow.preferred_categories||'';
        showcase.visibility={
          favorites:!!showcaseRow.visibility_favorites,
          badges:!!showcaseRow.visibility_badges,
          guides:!!showcaseRow.visibility_guides,
          communities:!!showcaseRow.visibility_communities,
          intro:!!showcaseRow.visibility_intro
        };
        if(!showcase.visibility.favorites)showcase.featured_games=[];
        if(!showcase.visibility.badges)showcase.featured_badges=[];
        if(!showcase.visibility.guides)showcase.featured_guides=[];
        if(!showcase.visibility.communities)showcase.featured_communities=[];
        if(!showcase.visibility.intro){showcase.introduction='';showcase.preferred_categories='';}
      }
      return this.json({ok:true,profile:{username:target,enabled:!!row.enabled,display_name:row.display_name||target,bio:row.bio||'',avatar_color:row.avatar_color||'#2dccff',selected_badges:selected,favorites,showcase,updated_at:Number(row.updated_at)||null}});
    }
    
if(action==='public_profile_save'){
      const display=String(body.display_name||'').trim().slice(0,60),bio=String(body.bio||'').trim().slice(0,180),color=String(body.avatar_color||'#2dccff').toLowerCase(),enabled=!!body.enabled,showFavorites=!!body.show_favorites;
      if(!/^#[0-9a-f]{6}$/.test(color))return this.json({ok:false,error:'invalid-color'},400);
      const requested=Array.isArray(body.selected_badges)?body.selected_badges.map(x=>String(x).slice(0,80)).slice(0,5):[];
      const owned=await this.state.storage.sql.exec('SELECT badge_id FROM cosmic_chat_badges WHERE username=?',user).toArray();
      const ownedSet=new Set(owned.map(x=>x.badge_id));
      const selected=requested.filter(id=>ownedSet.has(id)&&COSMIC_CHAT_BADGES.some(x=>x.id===id));
      const now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_profile_public (username,enabled,display_name,bio,avatar_color,selected_badges,show_favorites,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET enabled=excluded.enabled,display_name=excluded.display_name,bio=excluded.bio,avatar_color=excluded.avatar_color,selected_badges=excluded.selected_badges,show_favorites=excluded.show_favorites,updated_at=excluded.updated_at',user,enabled?1:0,display,bio,color,JSON.stringify(selected),showFavorites?1:0,now);
      const unlocked=[...await this.featureCounter(user,'profile_saved',1,false)];
      if(enabled)unlocked.push(...await this.featureCounter(user,'profile_public',1,false));
      if(display&&bio)unlocked.push(...await this.featureCounter(user,'profile_complete',1,false));
      return this.json({ok:true,profile:{username:user,enabled,display_name:display||user,bio,avatar_color:color,selected_badges:selected,show_favorites:showFavorites,updated_at:now},newly_unlocked:unlocked});
    }
    
    // Player Showcase
    if(action==='showcase-get'){
      const target=cosmicUsernameKey(String(body.username||user));
      const row=await this.state.storage.sql.exec('SELECT * FROM cosmic_player_showcase WHERE username=?',target).toArray()[0];
      if(!row)return this.json({ok:true,showcase:{username:target,featured_games:[],featured_badges:[],featured_guides:[],featured_communities:[],introduction:'',preferred_categories:'',visibility:{favorites:0,badges:0,guides:0,communities:0,intro:0},updated_at:null}});
      
      // Verify visibility
      if(target!==user){
        // Check if profile is public
        const pubRow=await this.state.storage.sql.exec('SELECT enabled FROM cosmic_profile_public WHERE username=?',target).toArray()[0];
        if(!pubRow || !pubRow.enabled)return this.json({ok:false,error:'profile-private'},403);
      }
      
      let featuredGames=[];try{featuredGames=JSON.parse(row.featured_games||'[]')}catch(_){}
      let featuredBadges=[];try{featuredBadges=JSON.parse(row.featured_badges||'[]')}catch(_){}
      let featuredGuides=[];try{featuredGuides=JSON.parse(row.featured_guides||'[]')}catch(_){}
      let featuredCommunities=[];try{featuredCommunities=JSON.parse(row.featured_communities||'[]')}catch(_){}
      
      // Filter by visibility
      const visibility={
        favorites:!!row.visibility_favorites,
        badges:!!row.visibility_badges,
        guides:!!row.visibility_guides,
        communities:!!row.visibility_communities,
        intro:!!row.visibility_intro
      };
      
      if(target!==user){
        if(!visibility.favorites)featuredGames=[];
        if(!visibility.badges)featuredBadges=[];
        if(!visibility.guides)featuredGuides=[];
        if(!visibility.communities)featuredCommunities=[];
        if(!visibility.intro){row.introduction='';row.preferred_categories='';}
      }
      
      return this.json({ok:true,showcase:{username:target,featured_games:featuredGames,featured_badges:featuredBadges,featured_guides:featuredGuides,featured_communities:featuredCommunities,introduction:row.introduction||'',preferred_categories:row.preferred_categories||'',visibility,updated_at:Number(row.updated_at)||null}});
    }
    
    if(action==='showcase-save'){
      const featuredGames=Array.isArray(body.featured_games)?body.featured_games.slice(0,10):[];
      const featuredBadges=Array.isArray(body.featured_badges)?body.featured_badges.slice(0,10):[];
      const featuredGuides=Array.isArray(body.featured_guides)?body.featured_guides.slice(0,10):[];
      const featuredCommunities=Array.isArray(body.featured_communities)?body.featured_communities.slice(0,10):[];
      const introduction=String(body.introduction||'').trim().slice(0,200);
      const preferredCategories=String(body.preferred_categories||'').trim().slice(0,300);
      const visibility=body.visibility||{};
      const visibilityFavorites=!!visibility.favorites;
      const visibilityBadges=!!visibility.badges;
      const visibilityGuides=!!visibility.guides;
      const visibilityCommunities=!!visibility.communities;
      const visibilityIntro=!!visibility.intro;
      const now=Date.now();
      
      await this.state.storage.sql.exec(
        'INSERT INTO cosmic_player_showcase(username,featured_games,featured_badges,featured_guides,featured_communities,introduction,preferred_categories,visibility_favorites,visibility_badges,visibility_guides,visibility_communities,visibility_intro,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET featured_games=excluded.featured_games,featured_badges=excluded.featured_badges,featured_guides=excluded.featured_guides,featured_communities=excluded.featured_communities,introduction=excluded.introduction,preferred_categories=excluded.preferred_categories,visibility_favorites=excluded.visibility_favorites,visibility_badges=excluded.visibility_badges,visibility_guides=excluded.visibility_guides,visibility_communities=excluded.visibility_communities,visibility_intro=excluded.visibility_intro,updated_at=excluded.updated_at',
        user,
        JSON.stringify(featuredGames),
        JSON.stringify(featuredBadges),
        JSON.stringify(featuredGuides),
        JSON.stringify(featuredCommunities),
        introduction,
        preferredCategories,
        visibilityFavorites?1:0,
        visibilityBadges?1:0,
        visibilityGuides?1:0,
        visibilityCommunities?1:0,
        visibilityIntro?1:0,
        now
      );
      
      return this.json({ok:true,showcase:{username:user,featured_games:featuredGames,featured_badges:featuredBadges,featured_guides:featuredGuides,featured_communities:featuredCommunities,introduction,preferred_categories:preferredCategories,visibility:{favorites:visibilityFavorites,badges:visibilityBadges,guides:visibilityGuides,communities:visibilityCommunities,intro:visibilityIntro},updated_at:now}});
    }
    if(action==='workspace_list'){
      const rows=await this.state.storage.sql.exec('SELECT workspace_id,name,layout,created_at,updated_at FROM cosmic_spaces_workspaces WHERE username=? ORDER BY updated_at DESC',user).toArray();
      return this.json({ok:true,workspaces:rows.map(row=>({...row,created_at:Number(row.created_at),updated_at:Number(row.updated_at),layout:(()=>{try{return JSON.parse(row.layout)}catch(_){return {items:[],active:null}}})()}))});
    }
    if(action==='workspace_save'){
      const name=String(body.name||'').trim().slice(0,50),raw=body.layout&&typeof body.layout==='object'?body.layout:null;
      if(!name||!raw||!Array.isArray(raw.items)||raw.items.length>12)return this.json({ok:false,error:'invalid-workspace'},400);
      const items=raw.items.map(item=>{const url=String(item?.url||'').trim();if(!/^https?:\/\//i.test(url)&&!url.startsWith('/'))return null;return {id:String(item.id||'').slice(0,100),name:String(item.name||'Cosmic Surface').slice(0,80),type:String(item.type||'external').slice(0,40),url,minimized:!!item.minimized,x:Number(item.x)||0,y:Number(item.y)||46,w:Number(item.w)||720,h:Number(item.h)||480};}).filter(Boolean);
      if(items.length!==raw.items.length)return this.json({ok:false,error:'invalid-workspace-url'},400);
      const id=String(body.workspace_id||'').trim()||crypto.randomUUID(),now=Date.now();
      const prior=await this.state.storage.sql.exec('SELECT workspace_id,created_at FROM cosmic_spaces_workspaces WHERE username=? AND workspace_id=?',user,id).toArray()[0];
      await this.state.storage.sql.exec('INSERT INTO cosmic_spaces_workspaces (username,workspace_id,name,layout,created_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(username,workspace_id) DO UPDATE SET name=excluded.name,layout=excluded.layout,updated_at=excluded.updated_at',user,id,name,JSON.stringify({items,active:String(raw.active||'').slice(0,100)}),Number(prior?.created_at)||now,now);
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_spaces_workspaces WHERE username=?',user).toArray()[0]?.count)||0);
      const unlocked=await this.featureCounter(user,'workspace',count,true);
      return this.json({ok:true,workspace_id:id,name,created_at:Number(prior?.created_at)||now,updated_at:now,newly_unlocked:unlocked});
    }
    if(action==='workspace_delete'){
      const id=String(body.workspace_id||'').slice(0,100);await this.state.storage.sql.exec('DELETE FROM cosmic_spaces_workspaces WHERE username=? AND workspace_id=?',user,id);
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_spaces_workspaces WHERE username=?',user).toArray()[0]?.count)||0);
      await this.featureCounter(user,'workspace',count,true);return this.json({ok:true});
    }
    if(action==='workspace_share_create'){
      if(!(await this.consumeRateLimit('workspace-share:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const workspaceId=String(body.workspace_id||'').trim().slice(0,100),target=cosmicUsernameKey(String(body.recipient||'').replace(/^@/,''));
      const row=await this.state.storage.sql.exec('SELECT name,layout FROM cosmic_spaces_workspaces WHERE username=? AND workspace_id=?',user,workspaceId).toArray()[0];
      if(!row)return this.json({ok:false,error:'workspace-not-found'},404);
      if(!isValidCosmicUsername(target)||target===user||!(await this.chatAccountExists(target)))return this.json({ok:false,error:'invalid-recipient'},400);
      if(!(await this.chatIsFriend(user,target))||await this.chatBlocked(user,target)||await this.chatBlocked(target,user))return this.json({ok:false,error:'workspace-share-friends-only'},403);
      let layout={items:[],active:null};try{layout=JSON.parse(row.layout||'{}')}catch(_){}
      const safeItems=(Array.isArray(layout.items)?layout.items:[]).filter(item=>isSafeWorkspacePath(item?.url)).slice(0,12).map(item=>({id:String(item.id||'').slice(0,100),name:String(item.name||'Cosmic Surface').slice(0,80),type:String(item.type||'page').slice(0,20),url:String(item.url),minimized:!!item.minimized,x:Math.max(0,Math.min(3000,Number(item.x)||0)),y:Math.max(46,Math.min(2000,Number(item.y)||46)),w:Math.max(220,Math.min(1600,Number(item.w)||720)),h:Math.max(160,Math.min(1200,Number(item.h)||480))}));
      if(!safeItems.length)return this.json({ok:false,error:'workspace-has-no-shareable-cosmic-pages'},400);
      const id='wshare_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_spaces_workspace_shares(id,workspace_id,owner_username,recipient_username,name,layout,status,created_at,expires_at) VALUES (?,?,?,?,?,?,'active',?,?)",id,workspaceId,user,target,row.name,JSON.stringify({items:safeItems,active:String(layout.active||'').slice(0,100)}),now,now+30*24*60*60*1000);
      await this.featureNotify(target,'workspace_shared','Cosmic Spaces workspace shared','@'+user+' shared a Cosmic Spaces workspace with you.','cosmic-features.html#workspace-shares',{share_id:id,owner:user});
      return this.json({ok:true,share_id:id,recipient:target,expires_at:now+30*24*60*60*1000});
    }
    if(action==='workspace_shared_list'){
      const rows=await this.state.storage.sql.exec("SELECT id,owner_username,recipient_username,name,created_at,expires_at FROM cosmic_spaces_workspace_shares WHERE status='active' AND expires_at>? AND (recipient_username=? OR owner_username=?) ORDER BY created_at DESC LIMIT 60",Date.now(),user,user).toArray();
      return this.json({ok:true,shares:rows.map(row=>({...row,created_at:Number(row.created_at),expires_at:Number(row.expires_at),incoming:row.recipient_username===user}))});
    }
    if(action==='workspace_shared_copy'){
      if(!(await this.consumeRateLimit('workspace-share-copy:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const shareId=String(body.share_id||'').trim().slice(0,100),share=await this.state.storage.sql.exec("SELECT owner_username,recipient_username,name,layout,expires_at FROM cosmic_spaces_workspace_shares WHERE id=? AND status='active'",shareId).toArray()[0];
      if(!share||share.recipient_username!==user||Number(share.expires_at)<=Date.now())return this.json({ok:false,error:'workspace-share-not-found'},404);
      if(!(await this.chatIsFriend(share.owner_username,user))||await this.chatBlocked(user,share.owner_username)||await this.chatBlocked(share.owner_username,user))return this.json({ok:false,error:'workspace-share-access-revoked'},403);
      let layout={items:[]};try{layout=JSON.parse(share.layout||'{}')}catch(_){}
      const items=(Array.isArray(layout.items)?layout.items:[]).filter(item=>isSafeWorkspacePath(item?.url)).slice(0,12);
      if(!items.length)return this.json({ok:false,error:'workspace-share-empty'},409);
      const name=String(body.name||('Copy of '+share.name)).trim().slice(0,50)||('Copy of '+share.name),id='workspace_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_spaces_workspaces(username,workspace_id,name,layout,created_at,updated_at) VALUES (?,?,?,?,?,?)',user,id,name,JSON.stringify({items,active:String(layout.active||'').slice(0,100)}),now,now);
      return this.json({ok:true,workspace_id:id,name,items:items.length,read_only_source:true});
    }
    if(action==='workspace_share_revoke'){
      const shareId=String(body.share_id||'').trim().slice(0,100);
      const result=await this.state.storage.sql.exec("UPDATE cosmic_spaces_workspace_shares SET status='revoked' WHERE id=? AND owner_username=? AND status='active'",shareId,user);
      if(!Number(result?.rowsWritten||0))return this.json({ok:false,error:'workspace-share-not-found'},404);
      return this.json({ok:true,revoked:true});
    }
    if(action==='learning_path_list'){
      const rows=await this.state.storage.sql.exec("SELECT p.id,p.title,p.description,p.difficulty,p.created_by,p.status,p.created_at,p.updated_at,e.started_at,e.completed_at FROM cosmic_learning_paths p LEFT JOIN cosmic_learning_enrollments e ON e.path_id=p.id AND e.username=? WHERE p.status='published' OR p.created_by=? ORDER BY p.updated_at DESC LIMIT 60",user,user).toArray();
      return this.json({ok:true,paths:rows.map(row=>({...row,created_at:Number(row.created_at),updated_at:Number(row.updated_at),started_at:Number(row.started_at)||null,completed_at:Number(row.completed_at)||null}))});
    }
    if(action==='learning_path_create'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const title=String(body.title||'').trim().slice(0,100),description=String(body.description||'').trim().slice(0,500),difficulty=['beginner','intermediate','advanced'].includes(body.difficulty)?body.difficulty:'beginner';
      const raw=Array.isArray(body.steps)?body.steps:[];
      if(!title||!description||raw.length<2||raw.length>20)return this.json({ok:false,error:'invalid-learning-path'},400);
      const steps=[];
      for(const item of raw){
        const type=String(item?.type||''),stepTitle=String(item?.title||'').trim().slice(0,100),stepDescription=String(item?.description||'').trim().slice(0,300),referenceId=String(item?.reference_id||'').trim().slice(0,120);
        if(!['guide','game','quiz'].includes(type)||!stepTitle||!referenceId||/[\\\s]/.test(referenceId)||! /^[a-zA-Z0-9._:-]{2,120}$/.test(referenceId))return this.json({ok:false,error:'invalid-learning-path-step'},400);
        if(type==='guide'){
          const guide=await this.state.storage.sql.exec("SELECT id FROM cosmic_game_guides WHERE id=? AND status='approved'",referenceId).toArray()[0];
          if(!guide)return this.json({ok:false,error:'learning-guide-not-published'},400);
        }
        if(type==='quiz'){
          const quiz=await this.state.storage.sql.exec("SELECT id FROM cosmic_quiz_packs WHERE id=? AND status='approved'",referenceId).toArray()[0];
          if(!quiz)return this.json({ok:false,error:'learning-quiz-not-published'},400);
        }
        steps.push({type,title:stepTitle,description:stepDescription,reference_id:referenceId});
      }
      const id='path_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_learning_paths(id,title,description,difficulty,created_by,status,created_at,updated_at) VALUES (?,?,?,?,?,'draft',?,?)",id,title,description,difficulty,user,now,now);
      for(let i=0;i<steps.length;i++){const step=steps[i];await this.state.storage.sql.exec('INSERT INTO cosmic_learning_path_steps(id,path_id,position,step_type,title,description,reference_id,created_at) VALUES (?,?,?,?,?,?,?,?)','step_'+crypto.randomUUID(),id,i,step.type,step.title,step.description,step.reference_id,now);}
      return this.json({ok:true,path:{id,title,status:'draft',steps:steps.length}});
    }
    if(action==='learning_path_publish'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.id||'').trim().slice(0,100),count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS n FROM cosmic_learning_path_steps WHERE path_id=?',id).toArray()[0]?.n)||0);
      if(count<2)return this.json({ok:false,error:'learning-path-needs-steps'},409);
      const result=await this.state.storage.sql.exec("UPDATE cosmic_learning_paths SET status='published',updated_at=? WHERE id=? AND created_by=?",Date.now(),id,user);
      if(!Number(result?.rowsWritten||0))return this.json({ok:false,error:'learning-path-not-found'},404);
      return this.json({ok:true,id,status:'published'});
    }
    if(action==='learning_path_detail'){
      const id=String(body.id||'').trim().slice(0,100),path=await this.state.storage.sql.exec('SELECT id,title,description,difficulty,created_by,status FROM cosmic_learning_paths WHERE id=?',id).toArray()[0];
      if(!path)return this.json({ok:false,error:'learning-path-not-found'},404);
      if(path.status!=='published'&&path.created_by!==user)return this.json({ok:false,error:'learning-path-not-published'},403);
      const steps=await this.state.storage.sql.exec('SELECT id,position,step_type,title,description,reference_id FROM cosmic_learning_path_steps WHERE path_id=? ORDER BY position LIMIT 20',id).toArray();
      const enrollment=await this.state.storage.sql.exec('SELECT started_at,updated_at,completed_at FROM cosmic_learning_enrollments WHERE path_id=? AND username=?',id,user).toArray()[0]||null;
      const progress=await this.state.storage.sql.exec('SELECT step_id,status,completed_at,proof FROM cosmic_learning_progress WHERE path_id=? AND username=?',id,user).toArray();
      return this.json({ok:true,path,steps,enrollment,progress});
    }
    if(action==='learning_group_create'){
      const pathId=String(body.path_id||'').trim().slice(0,100);
      const name=String(body.name||'').trim().slice(0,60);
      if(name.length<2)return this.json({ok:false,error:'invalid-group-name'},400);
      const path=await this.state.storage.sql.exec("SELECT id FROM cosmic_learning_paths WHERE id=? AND status='published'",pathId).toArray()[0];
      if(!path)return this.json({ok:false,error:'learning-path-not-published'},404);
      const gid='lgroup_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_learning_groups(id,name,path_id,created_by,created_at) VALUES (?,?,?,?,?)",gid,name,pathId,user,now);
      await this.state.storage.sql.exec("INSERT INTO cosmic_learning_group_members(group_id,username,joined_at) VALUES (?,?,?)",gid,user,now);
      return this.json({ok:true,group:{id:gid,name,path_id:pathId,created_by:user}},201);
    }
    if(action==='learning_group_join'){
      const gid=String(body.group_id||'').trim().slice(0,100);
      const g=await this.state.storage.sql.exec("SELECT id,path_id FROM cosmic_learning_groups WHERE id=?",gid).toArray()[0];
      if(!g)return this.json({ok:false,error:'group-not-found'},404);
      await this.state.storage.sql.exec("INSERT OR IGNORE INTO cosmic_learning_group_members(group_id,username,joined_at) VALUES (?,?,?)",gid,user,now);
      // auto-enroll in path
      await this.state.storage.sql.exec('INSERT INTO cosmic_learning_enrollments(path_id,username,started_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(path_id,username) DO UPDATE SET updated_at=excluded.updated_at',g.path_id,user,now,now);
      return this.json({ok:true,group_id:gid,path_id:g.path_id});
    }
    if(action==='learning_group_list'){
      const pathId=String(body.path_id||'').trim().slice(0,100);
      const rows=await this.state.storage.sql.exec("SELECT g.id,g.name,g.created_by,g.created_at,(SELECT COUNT(*) FROM cosmic_learning_group_members m WHERE m.group_id=g.id) AS member_count FROM cosmic_learning_groups g WHERE g.path_id=? ORDER BY g.created_at DESC LIMIT 40",pathId).toArray();
      return this.json({ok:true,groups:rows});
    }
    if(action==='learning_group_detail'){
      const gid=String(body.group_id||'').trim().slice(0,100);
      const g=await this.state.storage.sql.exec("SELECT id,name,path_id,created_by,created_at FROM cosmic_learning_groups WHERE id=?",gid).toArray()[0];
      if(!g)return this.json({ok:false,error:'group-not-found'},404);
      const members=await this.state.storage.sql.exec("SELECT username,joined_at FROM cosmic_learning_group_members WHERE group_id=? ORDER BY joined_at",gid).toArray();
      // leaderboard: completed steps count per member
      const leaderboard=[];
      for(const m of members){
        const done=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_learning_progress WHERE path_id=? AND username=? AND status='completed'",g.path_id,m.username).toArray()[0]?.n)||0);
        const total=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_learning_path_steps WHERE path_id=?",g.path_id).toArray()[0]?.n)||0);
        const completed=await this.state.storage.sql.exec("SELECT completed_at FROM cosmic_learning_enrollments WHERE path_id=? AND username=?",g.path_id,m.username).toArray()[0];
        leaderboard.push({username:m.username,completed_steps:done,total_steps:total,completed_at:completed?.completed_at||null});
      }
      leaderboard.sort((a,b)=>b.completed_steps-a.completed_steps||(a.completed_at||Infinity)-(b.completed_at||Infinity));
      return this.json({ok:true,group:g,members,leaderboard});
    }
    if(action==='learning_group_leave'){
      const gid=String(body.group_id||'').trim().slice(0,100);
      const g=await this.state.storage.sql.exec("SELECT created_by FROM cosmic_learning_groups WHERE id=?",gid).toArray()[0];
      if(!g)return this.json({ok:false,error:'group-not-found'},404);
      if(g.created_by===user)return this.json({ok:false,error:'owner-cannot-leave'},409);
      await this.state.storage.sql.exec("DELETE FROM cosmic_learning_group_members WHERE group_id=? AND username=?",gid,user);
      return this.json({ok:true});
    }
    if(action==='learning_path_enroll'){
      const id=String(body.id||'').trim().slice(0,100),path=await this.state.storage.sql.exec("SELECT id FROM cosmic_learning_paths WHERE id=? AND status='published'",id).toArray()[0];
      if(!path)return this.json({ok:false,error:'learning-path-not-published'},404);
      const now=Date.now();await this.state.storage.sql.exec('INSERT INTO cosmic_learning_enrollments(path_id,username,started_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(path_id,username) DO UPDATE SET updated_at=excluded.updated_at',id,user,now,now);
      return this.json({ok:true,enrolled:true,path_id:id});
    }
    if(action==='learning_path_complete_step'){
      const id=String(body.id||'').trim().slice(0,100),stepId=String(body.step_id||'').trim().slice(0,100);
      const enrollment=await this.state.storage.sql.exec('SELECT path_id FROM cosmic_learning_enrollments WHERE path_id=? AND username=?',id,user).toArray()[0];
      const path=await this.state.storage.sql.exec("SELECT id FROM cosmic_learning_paths WHERE id=? AND status='published'",id).toArray()[0];
      const step=await this.state.storage.sql.exec('SELECT step_type,reference_id FROM cosmic_learning_path_steps WHERE id=? AND path_id=?',stepId,id).toArray()[0];
      if(!enrollment||!path||!step)return this.json({ok:false,error:'learning-step-not-found'},404);
      let proof='user_acknowledged';
      if(step.step_type==='quiz'){
        const attempt=await this.state.storage.sql.exec('SELECT id,score,total FROM cosmic_quiz_attempts WHERE pack_id=? AND username=? AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 1',step.reference_id,user).toArray()[0];
        if(!attempt)return this.json({ok:false,error:'learning-quiz-not-completed'},409);
        proof='verified_quiz_attempt:'+attempt.id;
      }
      const now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_learning_progress(path_id,step_id,username,status,completed_at,proof) VALUES (?,?,?,'completed',?,?) ON CONFLICT(path_id,step_id,username) DO UPDATE SET status='completed',completed_at=excluded.completed_at,proof=excluded.proof",id,stepId,user,now,proof);
      const remaining=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_learning_path_steps s LEFT JOIN cosmic_learning_progress p ON p.path_id=s.path_id AND p.step_id=s.id AND p.username=? AND p.status='completed' WHERE s.path_id=? AND p.step_id IS NULL",user,id).toArray()[0]?.n)||0);
      if(remaining===0)await this.state.storage.sql.exec('UPDATE cosmic_learning_enrollments SET completed_at=?,updated_at=? WHERE path_id=? AND username=?',now,now,id,user);
      else await this.state.storage.sql.exec('UPDATE cosmic_learning_enrollments SET updated_at=? WHERE path_id=? AND username=?',now,id,user);
      return this.json({ok:true,step_id:stepId,proof,completed_path:remaining===0});
    }
    if(action==='accessibility_get'){
      const gameId=String(body.game_id||'').trim().slice(0,160);if(!gameId)return this.json({ok:false,error:'missing-game-id'},400);
      const row=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_accessibility_profiles WHERE username=? AND game_id=?',user,gameId).toArray()[0];
      let value={};try{value=JSON.parse(row?.value||'{}')}catch(_){}
      return this.json({ok:true,profile:value,updated_at:Number(row?.updated_at)||null,notice:'Only supported controls can be remapped. Cross-origin games do not allow Cosmic to inspect or inject internal controls.'});
    }
    if(action==='accessibility_save'){
      const gameId=String(body.game_id||'').trim().slice(0,160),p=body.profile&&typeof body.profile==='object'?body.profile:{};
      if(!gameId)return this.json({ok:false,error:'missing-game-id'},400);
      const scale=Math.max(0.75,Math.min(1.5,Number(p.touch_scale)||1)),color=String(p.high_contrast?'1':'0'),motion=String(p.reduced_motion?'1':'0');
      const allowedKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','w','a','s','d','W','A','S','D','Enter','Escape','Shift','Control']);
      const remaps={};if(p.remaps&&typeof p.remaps==='object')for(const [k,v] of Object.entries(p.remaps).slice(0,24)){if(allowedKeys.has(k)&&allowedKeys.has(String(v)))remaps[k]=String(v);}
      const value={touch_scale:scale,high_contrast:color==='1',reduced_motion:motion==='1',remaps};
      const now=Date.now();await this.state.storage.sql.exec('INSERT INTO cosmic_accessibility_profiles (username,game_id,value,updated_at) VALUES (?,?,?,?) ON CONFLICT(username,game_id) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',user,gameId,JSON.stringify(value),now);
      return this.json({ok:true,profile:value,updated_at:now});
    }
    if(action==='record_sync'){
      if(!(await this.consumeRateLimit('feature-sync:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const unlocked=await this.featureCounter(user,'cloud_sync',1,false);return this.json({ok:true,newly_unlocked:unlocked});
    }
    if(action==='record_report'){
      if(!(await this.consumeRateLimit('feature-report:'+user,10,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const unlocked=await this.featureCounter(user,'report',1,false);return this.json({ok:true,newly_unlocked:unlocked});
    }
    if(action==='sync_preferences_get'){
      const row=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_sync_preferences WHERE username=?',user).toArray()[0];
      let value={};try{value=JSON.parse(row?.value||'{}')}catch(_){}
      return this.json({ok:true,preferences:value,updated_at:Number(row?.updated_at)||null});
    }
    if(action==='sync_preferences_save'){
      const prefs=body.preferences&&typeof body.preferences==='object'?body.preferences:{},safe={};
      for(const key of ['games','settings','youtube','missions','other'])safe[key]=prefs[key]!==false;
      const now=Date.now();await this.state.storage.sql.exec('INSERT INTO cosmic_sync_preferences (username,value,updated_at) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',user,JSON.stringify(safe),now);
      return this.json({ok:true,preferences:safe,updated_at:now});
    }


    if(action==='quiz_challenge_create'){
      if(!(await this.consumeRateLimit('quiz-challenge-create:'+user,10,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const packId=String(body.pack_id||'').trim().slice(0,100),opponent=cosmicUsernameKey(String(body.opponent||'').replace(/^@/,''));
      if(!opponent||opponent===user||!(await this.chatAccountExists(opponent)))return this.json({ok:false,error:'invalid-opponent'},400);
      if(!(await this.chatIsFriend(user,opponent)))return this.json({ok:false,error:'quiz-duel-friends-only'},403);
      if(await this.chatBlocked(user,opponent))return this.json({ok:false,error:'dm-blocked'},403);
      const pack=await this.state.storage.sql.exec("SELECT id,title,questions FROM cosmic_quiz_packs WHERE id=? AND status='approved'",packId).toArray()[0];
      if(!pack)return this.json({ok:false,error:'quiz-pack-not-published'},404);
      let questions=[];try{questions=JSON.parse(pack.questions||'[]')}catch(_){}
      if(!Array.isArray(questions)||!questions.length||questions.length>30)return this.json({ok:false,error:'quiz-pack-invalid'},409);
      const order=questions.map((_,i)=>i);
      for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
      const id='duel_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_quiz_challenges(id,pack_id,challenger,opponent,status,question_order,created_at) VALUES (?,?,?,?,'pending',?,?)",id,packId,user,opponent,JSON.stringify(order),now);
      await this.featureNotify(opponent,'quiz_duel_challenge','New Cosmic Quiz Duel','@'+user+' challenged you to a quiz duel.','cosmic-features.html#quiz-duels',{challenge_id:id,challenger:user,pack_id:packId});
      return this.json({ok:true,challenge:{id,pack_id:packId,title:pack.title,challenger:user,opponent,status:'pending',created_at:now}});
    }
    if(action==='quiz_challenge_get'){
      const id=String(body.challenge_id||'').trim().slice(0,100),row=await this.state.storage.sql.exec('SELECT id,pack_id,challenger,opponent,status,question_order,challenger_answers,opponent_answers,challenger_score,opponent_score,created_at FROM cosmic_quiz_challenges WHERE id=? AND (challenger=? OR opponent=?)',id,user,user).toArray()[0];
      if(!row)return this.json({ok:false,error:'quiz-challenge-not-found'},404);
      const pack=await this.state.storage.sql.exec('SELECT title,questions FROM cosmic_quiz_packs WHERE id=?',row.pack_id).toArray()[0];
      let questions=[],order=[];try{questions=JSON.parse(pack?.questions||'[]');order=JSON.parse(row.question_order||'[]')}catch(_){}
      const side=row.challenger===user?'challenger':'opponent';
      return this.json({ok:true,challenge:{id:row.id,pack_id:row.pack_id,title:pack?.title||'Quiz duel',challenger:row.challenger,opponent:row.opponent,status:row.status,submitted:!!row[side+'_answers'],questions:row.status==='accepted'?order.map((index,position)=>({position,prompt:questions[index]?.prompt||'',choices:questions[index]?.choices||[],hint:questions[index]?.hint||''})):[],challenger_score:row.status==='completed'?Number(row.challenger_score)||0:null,opponent_score:row.status==='completed'?Number(row.opponent_score)||0:null,total:order.length,created_at:Number(row.created_at)||0}});
    }
    if(action==='quiz_challenge_list'){
      const rows=await this.state.storage.sql.exec('SELECT c.id,c.pack_id,c.challenger,c.opponent,c.status,c.challenger_score,c.opponent_score,c.created_at,c.accepted_at,c.completed_at,p.title FROM cosmic_quiz_challenges c LEFT JOIN cosmic_quiz_packs p ON p.id=c.pack_id WHERE c.challenger=? OR c.opponent=? ORDER BY c.created_at DESC LIMIT 100',user,user).toArray();
      return this.json({ok:true,challenges:rows.map(row=>({...row,created_at:Number(row.created_at)||0,accepted_at:Number(row.accepted_at)||0,completed_at:Number(row.completed_at)||0}))});
    }
    if(action==='quiz_challenge_accept'||action==='quiz_challenge_decline'){
      const id=String(body.challenge_id||'').trim().slice(0,100),row=await this.state.storage.sql.exec('SELECT id,challenger,opponent,status FROM cosmic_quiz_challenges WHERE id=?',id).toArray()[0];
      if(!row||row.opponent!==user||row.status!=='pending')return this.json({ok:false,error:'quiz-challenge-not-actionable'},404);
      const status=action==='quiz_challenge_accept'?'accepted':'declined',now=Date.now();
      await this.state.storage.sql.exec("UPDATE cosmic_quiz_challenges SET status=?,accepted_at=? WHERE id=? AND opponent=? AND status='pending'",status,action==='quiz_challenge_accept'?now:null,id,user);
      if(status==='accepted')await this.featureNotify(row.challenger,'quiz_duel_accepted','Quiz Duel accepted','@'+user+' accepted your quiz challenge.','cosmic-features.html#quiz-duels',{challenge_id:id});
      return this.json({ok:true,status});
    }
    if(action==='quiz_challenge_submit'){
      if(!(await this.consumeRateLimit('quiz-challenge-submit:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const id=String(body.challenge_id||'').trim().slice(0,100),row=await this.state.storage.sql.exec('SELECT * FROM cosmic_quiz_challenges WHERE id=?',id).toArray()[0];
      if(!row||row.status!=='accepted'||![row.challenger,row.opponent].includes(user))return this.json({ok:false,error:'quiz-challenge-not-active'},404);
      const side=row.challenger===user?'challenger':'opponent';
      if(row[side+'_answers'])return this.json({ok:false,error:'quiz-challenge-already-submitted'},409);
      const pack=await this.state.storage.sql.exec("SELECT questions FROM cosmic_quiz_packs WHERE id=? AND status='approved'",row.pack_id).toArray()[0];
      let questions=[],order=[];try{questions=JSON.parse(pack?.questions||'[]');order=JSON.parse(row.question_order||'[]')}catch(_){}
      if(!Array.isArray(questions)||!Array.isArray(order)||order.length!==questions.length)return this.json({ok:false,error:'quiz-challenge-invalid'},409);
      const supplied=body.answers&&typeof body.answers==='object'?body.answers:{},answers={};let score=0;
      for(let i=0;i<order.length;i++){const q=questions[Number(order[i])],choice=Number(supplied[String(i)]),selected=Number.isInteger(choice)&&choice>=0&&choice<(q?.choices||[]).length?choice:-1;answers[String(i)]=selected;if(selected>=0&&selected===Number(q?.answer_index))score++;}
      const now=Date.now();await this.state.storage.sql.exec('UPDATE cosmic_quiz_challenges SET '+side+'_answers=?,'+side+'_score=? WHERE id=? AND '+side+'_answers IS NULL',JSON.stringify(answers),score,id);
      const latest=await this.state.storage.sql.exec('SELECT challenger_answers,opponent_answers,challenger_score,opponent_score FROM cosmic_quiz_challenges WHERE id=?',id).toArray()[0];
      const complete=!!latest?.challenger_answers&&!!latest?.opponent_answers;
      if(complete){await this.state.storage.sql.exec("UPDATE cosmic_quiz_challenges SET status='completed',completed_at=? WHERE id=? AND status='accepted'",now,id);for(const recipient of [row.challenger,row.opponent])await this.featureNotify(recipient,'quiz_duel_complete','Quiz Duel complete','Both players finished. View the verified result.','cosmic-features.html#quiz-duels',{challenge_id:id});}
      return this.json({ok:true,submitted:true,complete,result:complete?{challenger_score:Number(latest.challenger_score)||0,opponent_score:Number(latest.opponent_score)||0,total:order.length}:null});
    }

    if(action==='quiz_attempt_start'){
      if(!(await this.consumeRateLimit('quiz-attempt-start:'+user,12,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const id=String(body.id||'').trim().slice(0,100);
      const row=await this.state.storage.sql.exec("SELECT id,title,description,questions,created_by,status,difficulty,category FROM cosmic_quiz_packs WHERE id=?",id).toArray()[0];
      if(!row||row.status!=='approved')return this.json({ok:false,error:'quiz-pack-not-published'},404);
      let questions=[];try{questions=JSON.parse(row.questions||'[]')}catch(_){}
      if(!Array.isArray(questions)||!questions.length||questions.length>30)return this.json({ok:false,error:'quiz-pack-invalid'},409);
      const order=questions.map((_,i)=>i);
      for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
      const rawLimit=Number(body.time_limit_seconds)||0;
      const limit=[0,30,60,90,120,180,300].includes(rawLimit)?rawLimit:0;
      const attemptId='attempt_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_quiz_attempts(id,pack_id,username,question_order,answers,total,started_at,time_limit_seconds) VALUES (?,?,?,?,?,?,?,?)",attemptId,id,user,JSON.stringify(order),'{}',order.length,now,limit);
      return this.json({ok:true,attempt:{id:attemptId,pack_id:id,title:row.title,description:row.description,difficulty:row.difficulty||'normal',category:row.category||'General',started_at:now,time_limit_seconds:limit,questions:order.map((index,position)=>({position,prompt:questions[index].prompt,choices:questions[index].choices,hint:questions[index].hint||''}))}});
    }
    if(action==='quiz_attempt_submit'){
      if(!(await this.consumeRateLimit('quiz-attempt-submit:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const id=String(body.attempt_id||'').trim().slice(0,100);
      const attempt=await this.state.storage.sql.exec('SELECT id,pack_id,username,question_order,started_at,time_limit_seconds,completed_at FROM cosmic_quiz_attempts WHERE id=? AND username=?',id,user).toArray()[0];
      if(!attempt)return this.json({ok:false,error:'quiz-attempt-not-found'},404);
      if(attempt.completed_at)return this.json({ok:false,error:'quiz-attempt-already-submitted'},409);
      const pack=await this.state.storage.sql.exec('SELECT questions,title FROM cosmic_quiz_packs WHERE id=?',attempt.pack_id).toArray()[0];
      if(!pack)return this.json({ok:false,error:'quiz-pack-not-found'},404);
      let questions=[],order=[];try{questions=JSON.parse(pack.questions||'[]');order=JSON.parse(attempt.question_order||'[]')}catch(_){}
      if(!Array.isArray(questions)||!Array.isArray(order)||order.length!==questions.length)return this.json({ok:false,error:'quiz-attempt-invalid'},409);
      const now=Date.now(),limit=Number(attempt.time_limit_seconds)||0,expired=limit>0&&now>Number(attempt.started_at)+limit*1000+3000;
      const supplied=body.answers&&typeof body.answers==='object'?body.answers:{};
      const answers={},results=[];let score=0;
      for(let i=0;i<order.length;i++){
        const sourceIndex=Number(order[i]),question=questions[sourceIndex];
        const choice=expired?-1:Number(supplied[String(i)]);
        const selected=Number.isInteger(choice)&&choice>=0&&choice<(question?.choices||[]).length?choice:-1;
        const correct=Number(question?.answer_index);
        if(selected>=0&&selected===correct)score++;
        answers[String(i)]=selected;
        results.push({position:i,prompt:question?.prompt||'',choices:question?.choices||[],selected_index:selected,correct_index:correct,correct:selected===correct,hint:question?.hint||''});
      }
      await this.state.storage.sql.exec('UPDATE cosmic_quiz_attempts SET answers=?,score=?,completed_at=? WHERE id=? AND username=? AND completed_at IS NULL',JSON.stringify(answers),score,now,id,user);
      return this.json({ok:true,result:{attempt_id:id,title:pack.title,score,total:order.length,percent:Math.round(score/order.length*100),expired,completed_at:now,questions:results}});
    }
    if(action==='quiz_attempt_history'){
      const rows=await this.state.storage.sql.exec(
        'SELECT a.id,a.pack_id,a.score,a.total,a.started_at,a.completed_at,a.time_limit_seconds,p.title FROM cosmic_quiz_attempts a LEFT JOIN cosmic_quiz_packs p ON p.id=a.pack_id WHERE a.username=? ORDER BY a.started_at DESC LIMIT 40',
        user
      ).toArray();
      return this.json({ok:true,attempts:rows.map(x=>({...x,score:x.score==null?null:Number(x.score),total:Number(x.total)||0,started_at:Number(x.started_at)||0,completed_at:Number(x.completed_at)||null,time_limit_seconds:Number(x.time_limit_seconds)||0}))});
    }

    if(action==='guide_collaborator_invite'){
      if(!(await this.consumeRateLimit('guide-collaborator-invite:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const guideId=String(body.id||'').trim().slice(0,100),target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      const guide=await this.state.storage.sql.exec("SELECT id,username,title,status FROM cosmic_game_guides WHERE id=?",guideId).toArray()[0];
      if(!guide||guide.username!==user||!['draft','rejected'].includes(guide.status))return this.json({ok:false,error:'guide-owner-draft-required'},403);
      if(!isValidCosmicUsername(target)||target===user||!(await this.chatIsFriend(user,target))||await this.chatBlocked(user,target)||await this.chatBlocked(target,user))return this.json({ok:false,error:'guide-collaborator-must-be-friend'},403);
      const inviteCount=Number((await this.state.storage.sql.exec("SELECT COUNT(*) AS n FROM cosmic_game_guide_collaborators WHERE guide_id=? AND status IN ('invited','accepted')",guideId).toArray()[0]?.n)||0);
      if(inviteCount>=5)return this.json({ok:false,error:'guide-collaborator-limit'},409);
      const now=Date.now();await this.state.storage.sql.exec("INSERT INTO cosmic_game_guide_collaborators(guide_id,owner_username,collaborator_username,status,invited_at) VALUES (?,?,?,'invited',?) ON CONFLICT(guide_id,collaborator_username) DO UPDATE SET status='invited',invited_at=excluded.invited_at,accepted_at=NULL",guideId,user,target,now);
      await this.featureNotify(target,'guide_collaborator_invite','Game Guide collaboration','@'+user+' invited you to collaborate on '+guide.title+'.','cosmic-features.html#game-guides',{guide_id:guideId,owner:user});
      return this.json({ok:true,invited:target});
    }
    if(action==='guide_collaborator_list'){
      const invites=await this.state.storage.sql.exec("SELECT c.guide_id,c.owner_username,c.collaborator_username,c.status,c.invited_at,g.title,g.game_name,g.status AS guide_status FROM cosmic_game_guide_collaborators c JOIN cosmic_game_guides g ON g.id=c.guide_id WHERE c.collaborator_username=? AND c.status='invited' ORDER BY c.invited_at DESC LIMIT 30",user).toArray();
      const collaborations=await this.state.storage.sql.exec("SELECT c.guide_id,c.owner_username,c.collaborator_username,c.status,c.accepted_at,g.title,g.game_name,g.status AS guide_status,g.revision FROM cosmic_game_guide_collaborators c JOIN cosmic_game_guides g ON g.id=c.guide_id WHERE c.collaborator_username=? AND c.status='accepted' AND g.status IN ('draft','rejected') ORDER BY c.accepted_at DESC LIMIT 30",user).toArray();
      return this.json({ok:true,invites,collaborations});
    }
    if(action==='guide_collaborator_accept'||action==='guide_collaborator_decline'){
      const guideId=String(body.id||'').trim().slice(0,100);
      const row=await this.state.storage.sql.exec("SELECT owner_username FROM cosmic_game_guide_collaborators c JOIN cosmic_game_guides g ON g.id=c.guide_id WHERE c.guide_id=? AND c.collaborator_username=? AND c.status='invited' AND g.status IN ('draft','rejected')",guideId,user).toArray()[0];
      if(!row)return this.json({ok:false,error:'guide-collaboration-invite-not-found'},404);
      const status=action==='guide_collaborator_accept'?'accepted':'declined';
      await this.state.storage.sql.exec('UPDATE cosmic_game_guide_collaborators SET status=?,accepted_at=? WHERE guide_id=? AND collaborator_username=?',status,action==='guide_collaborator_accept'?Date.now():null,guideId,user);
      if(status==='accepted')await this.featureNotify(row.owner_username,'guide_collaborator_accepted','Guide collaborator joined','@'+user+' accepted your Game Guide invitation.','cosmic-features.html#game-guides',{guide_id:guideId});
      return this.json({ok:true,status});
    }
    if(action==='guide_collaborator_remove'){
      const guideId=String(body.id||'').trim().slice(0,100),target=cosmicUsernameKey(String(body.member||'').replace(/^@/,''));
      const guide=await this.state.storage.sql.exec('SELECT username,status FROM cosmic_game_guides WHERE id=?',guideId).toArray()[0];
      if(!guide||guide.username!==user||!['draft','rejected'].includes(guide.status))return this.json({ok:false,error:'guide-owner-draft-required'},403);
      await this.state.storage.sql.exec('DELETE FROM cosmic_game_guide_collaborators WHERE guide_id=? AND collaborator_username=?',guideId,target);
      return this.json({ok:true,removed:target});
    }
    if(action==='guide_list'){
      const gameKey=String(body.game_key||'').trim().slice(0,160);
      const rows=gameKey?await this.state.storage.sql.exec("SELECT id,username,game_key,game_name,title,spoiler,revision,created_at,updated_at FROM cosmic_game_guides WHERE game_key=? AND status='approved' ORDER BY updated_at DESC LIMIT 50",gameKey).toArray():await this.state.storage.sql.exec("SELECT id,username,game_key,game_name,title,spoiler,revision,created_at,updated_at FROM cosmic_game_guides WHERE status='approved' ORDER BY updated_at DESC LIMIT 60").toArray();
      const mine=await this.state.storage.sql.exec("SELECT id,game_key,game_name,title,spoiler,status,revision,created_at,updated_at FROM cosmic_game_guides WHERE username=? AND status IN ('draft','pending','rejected') ORDER BY updated_at DESC LIMIT 30",user).toArray();
      return this.json({ok:true,guides:rows.map(x=>({...x,spoiler:!!x.spoiler})),mine:mine.map(x=>({...x,spoiler:!!x.spoiler}))});
    }
    if(action==='guide_get'){
      const id=String(body.id||'').slice(0,100);
      const row=await this.state.storage.sql.exec('SELECT id,username,game_key,game_name,title,body,spoiler,status,revision,created_at,updated_at,reviewed_at FROM cosmic_game_guides WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'guide-not-found'},404);
      const collaborator=!!(await this.state.storage.sql.exec("SELECT guide_id FROM cosmic_game_guide_collaborators WHERE guide_id=? AND collaborator_username=? AND status='accepted'",id,user).toArray()[0]);
      if(row.status!=='approved'&&row.username!==user&&!collaborator&&user!=='thedevilangel')return this.json({ok:false,error:'guide-not-published'},403);
      return this.json({ok:true,guide:{...row,spoiler:!!row.spoiler,created_at:Number(row.created_at),updated_at:Number(row.updated_at),revision:Number(row.revision)}});
    }
    
    if(action==='guide_companion_launch'){
      const id=String(body.guide_id||'').slice(0,100);
      const row=await this.state.storage.sql.exec('SELECT id,username,game_key,game_name,title,body,spoiler,status,revision,created_at,updated_at,reviewed_at FROM cosmic_game_guides WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'guide-not-found'},404);
      if(row.status!=='approved'&&row.username!==user&&user!=='thedevilangel')return this.json({ok:false,error:'guide-not-approved'},403);
      
      // Build game URL
      const gameKey=row.game_key;
      const gameName=row.game_name;
      let gameUrl=null;
      
      // Try to find game in catalog
      try{
        const catalog=await this.state.storage.sql.exec('SELECT path FROM cosmic_games WHERE id=? OR key=?',gameKey,gameKey).toArray()[0];
        if(catalog?.path)gameUrl=catalog.path;
      }catch(_){}
      
      if(!gameUrl){
        gameUrl=`/pages/lessons/game-shell.html?game=${encodeURIComponent(gameKey)}&name=${encodeURIComponent(gameName)}`;
      }
      
      const guideUrl=`/pages/guides/guide-read.html?id=${encodeURIComponent(id)}`;
      
      return this.json({ok:true,game_url:gameUrl,game_name:gameName,guide_url:guideUrl,guide_name:row.title});
    }
    
    if(action==='guide_save'){
      if(!(await this.consumeRateLimit('guide-save:'+user,20,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const gameName=String(body.game_name||'').trim().slice(0,100),gameKey=String(body.game_key||'').trim().slice(0,160),title=String(body.title||'').trim().slice(0,120),content=String(body.body||'').trim().slice(0,12000),spoiler=body.spoiler?1:0;
      if(!gameName||!gameKey||!title||content.length<20)return this.json({ok:false,error:'invalid-guide'},400);
      if(/<\s*\/?\s*(?:script|iframe|object|embed|style)\b/i.test(content))return this.json({ok:false,error:'guide-html-not-allowed'},400);
      const id=String(body.id||'').trim().slice(0,100)||('guide_'+crypto.randomUUID()),now=Date.now();
      const existing=await this.state.storage.sql.exec('SELECT id,username,revision,status,title,body,spoiler,created_at FROM cosmic_game_guides WHERE id=?',id).toArray()[0];
      const collaborator=existing&&existing.username!==user?!!(await this.state.storage.sql.exec("SELECT guide_id FROM cosmic_game_guide_collaborators WHERE guide_id=? AND collaborator_username=? AND owner_username=? AND status='accepted'",id,user,existing.username).toArray()[0]):false;
      if(existing&&existing.username!==user&&!collaborator)return this.json({ok:false,error:'guide-edit-forbidden'},403);
      if(existing&& !['draft','rejected'].includes(existing.status))return this.json({ok:false,error:'guide-not-editable'},409);
      if(existing&&Number(body.expected_revision||0)>0&&Number(body.expected_revision)!==Number(existing.revision))return this.json({ok:false,error:'guide-revision-conflict',current_revision:Number(existing.revision)},409);
      const expectedRevision=Number(existing?.revision||0);
      const saved=this.state.storage.transactionSync(()=>{
        const latest=this.state.storage.sql.exec('SELECT id,username,revision,status,title,body,spoiler,created_at FROM cosmic_game_guides WHERE id=?',id).toArray()[0];
        if(Number(latest?.revision||0)!==expectedRevision||String(latest?.username||'')!==String(existing?.username||''))return {conflict:true,current_revision:Number(latest?.revision)||0};
        if(latest&&latest.username!==user){
          const activeCollaborator=this.state.storage.sql.exec("SELECT guide_id FROM cosmic_game_guide_collaborators WHERE guide_id=? AND collaborator_username=? AND owner_username=? AND status='accepted'",id,user,latest.username).toArray()[0];
          if(!activeCollaborator)return {forbidden:true};
        }
        const revision=expectedRevision+1;
        if(latest)this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_game_guide_revisions(guide_id,revision,title,body,spoiler,updated_at) VALUES (?,?,?,?,?,?)',id,expectedRevision||1,latest.title,latest.body,Number(latest.spoiler)||0,now);
        this.state.storage.sql.exec("INSERT INTO cosmic_game_guides(id,username,game_key,game_name,title,body,spoiler,status,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'draft',?,?,?) ON CONFLICT(id) DO UPDATE SET game_key=excluded.game_key,game_name=excluded.game_name,title=excluded.title,body=excluded.body,spoiler=excluded.spoiler,status='draft',revision=excluded.revision,updated_at=excluded.updated_at",id,latest?.username||user,gameKey,gameName,title,content,spoiler,revision,Number(latest?.created_at)||now,now);
        return {conflict:false,revision};
      });
      if(saved.forbidden)return this.json({ok:false,error:'guide-edit-forbidden'},403);
      if(saved.conflict)return this.json({ok:false,error:'guide-revision-conflict',current_revision:saved.current_revision},409);
      return this.json({ok:true,id,status:'draft',revision:saved.revision,updated_at:now});
    }
    if(action==='guide_submit'){
      const id=String(body.id||'').slice(0,100);
      const result=await this.state.storage.sql.exec("UPDATE cosmic_game_guides SET status='pending',updated_at=? WHERE id=? AND username=? AND status IN ('draft','rejected')",Date.now(),id,user);
      if(!Number(result?.rowsWritten||0))return this.json({ok:false,error:'guide-not-found-or-editable'},404);
      return this.json({ok:true,id,status:'pending'});
    }
    if(action==='guide_report'){
      const id=String(body.id||'').slice(0,100),reason=String(body.reason||'').trim().slice(0,300);
      if(!id||!reason)return this.json({ok:false,error:'invalid-guide-report'},400);
      const row=await this.state.storage.sql.exec("SELECT id FROM cosmic_game_guides WHERE id=? AND status='approved'",id).toArray()[0];
      if(!row)return this.json({ok:false,error:'guide-not-found'},404);
      await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_game_guide_reports(guide_id,username,reason,created_at) VALUES (?,?,?,?)',id,user,reason,Date.now());
      return this.json({ok:true,reported:true});
    }
    if(action==='guide_queue_list'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const rows=await this.state.storage.sql.exec("SELECT id,username,game_key,game_name,title,spoiler,revision,created_at,updated_at FROM cosmic_game_guides WHERE status='pending' ORDER BY updated_at ASC LIMIT 100").toArray();
      return this.json({ok:true,guides:rows.map(x=>({...x,spoiler:!!x.spoiler,created_at:Number(x.created_at)||0,updated_at:Number(x.updated_at)||0}))});
    }
    if(action==='guide_review'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.id||'').slice(0,100),status=String(body.status||''),note=String(body.note||'').trim().slice(0,500);
      if(!id||!['approved','rejected'].includes(status))return this.json({ok:false,error:'invalid-guide-review'},400);
      const row=await this.state.storage.sql.exec("SELECT username,title FROM cosmic_game_guides WHERE id=? AND status='pending'",id).toArray()[0];
      if(!row)return this.json({ok:false,error:'pending-guide-not-found'},404);
      const now=Date.now();
      await this.state.storage.sql.exec('UPDATE cosmic_game_guides SET status=?,reviewed_at=?,updated_at=?,reviewer=?,review_note=? WHERE id=?',status,now,now,user,note,id);
      await this.featureNotify(row.username,'guide_review','Game guide '+status,'Your guide "'+row.title+'" was '+status+'.','cosmic-game-guides.html',{guide_id:id,status});
      if(status==='approved')await this.recordSocialActivity(row.username,'guide_published',{title:row.title});
      return this.json({ok:true,id,status});
    }

    if(action==='push_config'){
      const pub=String(this.env?.COSMIC_VAPID_PUBLIC_KEY||'').trim();
      const privateJwk=String(this.env?.COSMIC_VAPID_PRIVATE_JWK||'').trim();
      return this.json({ok:true,configured:!!pub&&!!privateJwk,public_key:pub||'',reason:pub&&privateJwk?'':'Web Push requires both COSMIC_VAPID_PUBLIC_KEY and COSMIC_VAPID_PRIVATE_JWK.'});
    }
    if(action==='push_subscription_save'){
      if(!this.env?.COSMIC_VAPID_PUBLIC_KEY||!this.env?.COSMIC_VAPID_PRIVATE_JWK)return this.json({ok:false,error:'push-service-not-configured'},503);
      const sub=body.subscription&&typeof body.subscription==='object'?body.subscription:{};
      const endpoint=String(sub.endpoint||'').trim();
      let parsedEndpoint;try{parsedEndpoint=new URL(endpoint)}catch(_){return this.json({ok:false,error:'invalid-push-endpoint'},400);}
      if(parsedEndpoint.protocol!=='https:'||!['fcm.googleapis.com','push.services.mozilla.com','notify.windows.com','push.apple.com'].some(host=>parsedEndpoint.hostname===host||parsedEndpoint.hostname.endsWith('.'+host)))return this.json({ok:false,error:'unsupported-push-provider'},400);
      const keys=sub.keys&&typeof sub.keys==='object'?sub.keys:{};
      if(!/^[A-Za-z0-9_-]{80,100}$/.test(String(keys.p256dh||''))||!/^[A-Za-z0-9_-]{20,32}$/.test(String(keys.auth||'')))return this.json({ok:false,error:'invalid-push-keys'},400);
      const id='push_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_push_subscriptions(id,username,endpoint,subscription,created_at,last_seen_at) VALUES (?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET username=excluded.username,subscription=excluded.subscription,last_seen_at=excluded.last_seen_at',id,user,endpoint,JSON.stringify({endpoint,keys:{p256dh:keys.p256dh,auth:keys.auth}}),now,now);
      const old=await this.state.storage.sql.exec('SELECT id FROM cosmic_push_subscriptions WHERE username=? ORDER BY last_seen_at DESC LIMIT 20 OFFSET 5',user).toArray();
      for(const row of old)await this.state.storage.sql.exec('DELETE FROM cosmic_push_subscriptions WHERE id=?',row.id);
      return this.json({ok:true,saved:true,devices:Math.min(5,Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS n FROM cosmic_push_subscriptions WHERE username=?',user).toArray()[0]?.n)||0))});
    }
    if(action==='push_subscription_remove'){
      const endpoint=String(body.endpoint||'').trim();
      await this.state.storage.sql.exec('DELETE FROM cosmic_push_subscriptions WHERE username=? AND endpoint=?',user,endpoint);
      return this.json({ok:true,removed:true});
    }
    if(action==='push_preferences_get'){
      const row=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_push_preferences WHERE username=?',user).toArray()[0];
      let value={};try{value=JSON.parse(row?.value||'{}')}catch(_){}
      return this.json({ok:true,preferences:value,updated_at:Number(row?.updated_at)||null});
    }
    if(action==='push_preferences_save'){
      const raw=body.preferences&&typeof body.preferences==='object'?body.preferences:{},safe={};
      for(const key of ['friend_request','support_reply','direct_message','group_dm_invite','group_dm_message','mentions','announcements'])safe[key]=raw[key]===true;
      const now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_push_preferences(username,value,updated_at) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',user,JSON.stringify(safe),now);
      return this.json({ok:true,preferences:safe,updated_at:now});
    }
    if(action==='site_ban_appeals_list'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const rows=await this.state.storage.sql.exec('SELECT id,username,ban_created_at,reason,status,created_at,reviewed_at,review_note FROM cosmic_site_ban_appeals ORDER BY created_at DESC LIMIT 100').toArray();
      return this.json({ok:true,appeals:rows.map(x=>({...x,created_at:Number(x.created_at),reviewed_at:Number(x.reviewed_at)||null,ban_created_at:Number(x.ban_created_at)}))});
    }
    if(action==='site_ban_appeal_review'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.id||'').slice(0,100),decision=String(body.decision||''),note=String(body.note||'').trim().slice(0,1000);
      if(!id||!['uphold','overturn'].includes(decision)||note.length<10)return this.json({ok:false,error:'invalid-appeal-review'},400);
      const row=await this.state.storage.sql.exec("SELECT username,ban_created_at,status FROM cosmic_site_ban_appeals WHERE id=? AND status='pending'",id).toArray()[0];
      if(!row)return this.json({ok:false,error:'pending-appeal-not-found'},404);
      const status=decision==='overturn'?'overturned':'upheld',now=Date.now();
      await this.state.storage.sql.exec('UPDATE cosmic_site_ban_appeals SET status=?,reviewer=?,review_note=?,reviewed_at=? WHERE id=?',status,user,note,now,id);
      if(decision==='overturn'){
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_site_bans WHERE username=? AND created_at=?',row.username,Number(row.ban_created_at));
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_bans WHERE username=?',row.username);
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_ip_bans WHERE username=?',row.username);
        await this.state.storage.sql.exec('DELETE FROM cosmic_chat_device_bans WHERE username=?',row.username);
      }
      await this.featureNotify(row.username,'site_ban_appeal_decision','Moderation appeal reviewed','Your moderation appeal has been reviewed.','/pages/lessons/lessons.html',{appeal_id:id,status});
      return this.json({ok:true,id,status,account_ban_removed:decision==='overturn'});
    }
    if(action==='ai_coach_authorize'){
      if(!(await this.consumeRateLimit('ai-game-coach:'+user,15,60*60*1000)))return this.json({ok:false,error:'ai-coach-rate-limit'},429);
      return this.json({ok:true,allowed:true,remaining:'limited'});
    }
    if(action==='quiz_pack_list'){
      const rows=user==='thedevilangel'
        ? await this.state.storage.sql.exec("SELECT id,title,description,status,created_by,created_at,updated_at,difficulty,category,questions FROM cosmic_quiz_packs WHERE status IN ('approved','pending') OR created_by=? ORDER BY updated_at DESC LIMIT 100",user).toArray()
        : await this.state.storage.sql.exec("SELECT id,title,description,status,created_by,created_at,updated_at,difficulty,category,questions FROM cosmic_quiz_packs WHERE status='approved' OR created_by=? ORDER BY updated_at DESC LIMIT 100",user).toArray();
      return this.json({ok:true,packs:rows.map(row=>({...row,question_count:(()=>{try{return JSON.parse(row.questions||'[]').length}catch(_){return 0}})(),created_at:Number(row.created_at),updated_at:Number(row.updated_at),mine:row.created_by===user,questions:undefined}))});
    }
    if(action==='quiz_pack_create'){
      const title=String(body.title||'').trim().slice(0,100),description=String(body.description||'').trim().slice(0,500);
      if(!title||!description||!Array.isArray(body.questions)||body.questions.length<1||body.questions.length>30)return this.json({ok:false,error:'invalid-quiz-pack'},400);
      const difficulty=['easy','normal','hard'].includes(String(body.difficulty||'').toLowerCase())?String(body.difficulty).toLowerCase():'normal';
      const category=String(body.category||'General').trim().slice(0,40)||'General';
      const questions=[];
      for(const item of body.questions){
        const prompt=String(item?.prompt||'').trim().slice(0,240);
        const choices=Array.isArray(item?.choices)?item.choices.map(choice=>String(choice||'').trim().slice(0,120)): [];
        const answer=Number(item?.answer_index);
        if(!prompt||choices.length<2||choices.length>6||choices.some(choice=>!choice)||!Number.isInteger(answer)||answer<0||answer>=choices.length)return this.json({ok:false,error:'invalid-quiz-question'},400);
        const hint=typeof item?.hint==='string'?item.hint.trim().slice(0,180):'';
        questions.push({prompt,choices,answer_index:answer,hint});
      }
      const id='quiz_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_quiz_packs (id,title,description,questions,created_by,status,created_at,updated_at,difficulty,category) VALUES (?,?,?,?,?,'draft',?,?,?,?)",id,title,description,JSON.stringify(questions),user,now,now,difficulty,category);
      return this.json({ok:true,pack:{id,title,description,status:'draft',question_count:questions.length,created_at:now,updated_at:now}});
    }
    if(action==='quiz_pack_submit'){
      const id=String(body.id||'').slice(0,100),now=Date.now();
      const result=await this.state.storage.sql.exec("UPDATE cosmic_quiz_packs SET status='pending',updated_at=? WHERE id=? AND created_by=? AND status IN ('draft','rejected')",now,id,user);
      if(!Number(result?.rowsWritten||0))return this.json({ok:false,error:'draft-not-found'},404);
      return this.json({ok:true,id,status:'pending',updated_at:now});
    }
    if(action==='quiz_pack_review'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.id||'').slice(0,100),status=String(body.status||'');
      if(!id||!['approved','rejected'].includes(status))return this.json({ok:false,error:'invalid-review'},400);
      const now=Date.now();
      const row=await this.state.storage.sql.exec("SELECT id,created_by FROM cosmic_quiz_packs WHERE id=? AND status='pending'",id).toArray()[0];
      if(!row)return this.json({ok:false,error:'pending-pack-not-found'},404);
      await this.state.storage.sql.exec("UPDATE cosmic_quiz_packs SET status=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?",status,user,now,now,id);
      await this.state.storage.sql.exec("INSERT INTO cosmic_notifications (id,username,type,title,body,href,details,created_at,read_at) VALUES (?,?,?,?,?,?,?,?,NULL)",'notify_'+crypto.randomUUID(),row.created_by,'quiz_review','Quiz pack '+status,'Your quiz pack review is '+status+'.','/cosmic-features.html',JSON.stringify({quiz_pack_id:id,status}),now);
      if(status==='approved')await this.recordSocialActivity(row.created_by,'publication_shared',{title:'A community quiz pack',kind:'quiz_pack'});
      return this.json({ok:true,id,status,reviewed_at:now});
    }
    if(action==='quiz_pack_get'){
      const id=String(body.id||'').slice(0,100);
      const row=await this.state.storage.sql.exec('SELECT id,title,description,questions,created_by,status,created_at,updated_at,difficulty,category FROM cosmic_quiz_packs WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'quiz-pack-not-found'},404);
      const mine=row.created_by===user,admin=user==='thedevilangel';
      if(row.status!=='approved'&&!mine&&!admin)return this.json({ok:false,error:'quiz-pack-not-published'},403);
      let questions=[];try{questions=JSON.parse(row.questions||'[]')}catch(_){}
      if(!mine&&!admin)questions=questions.map(({prompt,choices,hint})=>({prompt,choices,hint:hint||''}));
      return this.json({ok:true,pack:{id:row.id,title:row.title,description:row.description,status:row.status,question_count:questions.length,questions,created_at:Number(row.created_at),updated_at:Number(row.updated_at),mine}});
    }
    if(action==='support_ticket_list'){
      const limit=Math.max(1,Math.min(100,Math.floor(Number(body.limit)||50)));
      const rows=user==='thedevilangel'
        ? await this.state.storage.sql.exec('SELECT id,username,type,subject,body,status,messages,created_at,updated_at,assigned_to FROM cosmic_support_tickets ORDER BY updated_at DESC LIMIT ?',limit).toArray()
        : await this.state.storage.sql.exec('SELECT id,username,type,subject,body,status,messages,created_at,updated_at,assigned_to FROM cosmic_support_tickets WHERE username=? ORDER BY updated_at DESC LIMIT ?',user,limit).toArray();
      return this.json({ok:true,tickets:rows.map(row=>{let messages=[];try{messages=JSON.parse(row.messages||'[]')}catch(_){}return {...row,messages,created_at:Number(row.created_at),updated_at:Number(row.updated_at)}})});
    }
    if(action==='support_ticket_create'){
      if(!(await this.consumeRateLimit('feature-ticket:'+user,8,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const type=String(body.type||'support');
      const subject=String(body.subject||'').trim().slice(0,120),content=String(body.body||'').trim().slice(0,4000);
      if(!['support','bug','report','feature'].includes(type)||!subject||content.length<5)return this.json({ok:false,error:'invalid-ticket'},400);
      const id='ticket_'+crypto.randomUUID(),now=Date.now();
      const messages=[{username:user,body:content,created_at:now,staff:false}];
      await this.state.storage.sql.exec("INSERT INTO cosmic_support_tickets (id,username,type,subject,body,status,messages,created_at,updated_at,assigned_to) VALUES (?,?,?,?,?,'open',?,?,?,NULL)",id,user,type,subject,content,JSON.stringify(messages),now,now);
      await this.state.storage.sql.exec("INSERT INTO cosmic_notifications (id,username,type,title,body,href,details,created_at,read_at) VALUES (?,?,?,?,?,?,?,?,NULL)",'notify_'+crypto.randomUUID(),'thedevilangel','support_ticket','New '+type+' ticket',subject,'/cosmic-features.html',JSON.stringify({ticket_id:id,from:user}),now);
      return this.json({ok:true,ticket:{id,username:user,type,subject,body:content,status:'open',messages,created_at:now,updated_at:now}});
    }
    if(action==='support_ticket_reply'){
      const id=String(body.id||'').slice(0,100),content=String(body.body||'').trim().slice(0,2000);
      if(!id||content.length<1)return this.json({ok:false,error:'invalid-ticket-reply'},400);
      const row=await this.state.storage.sql.exec('SELECT id,username,messages FROM cosmic_support_tickets WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'ticket-not-found'},404);
      const staff=user==='thedevilangel';
      if(!staff&&row.username!==user)return this.json({ok:false,error:'forbidden'},403);
      let messages=[];try{messages=JSON.parse(row.messages||'[]')}catch(_){}
      if(!Array.isArray(messages))messages=[];
      if(messages.length>=100)return this.json({ok:false,error:'ticket-thread-limit'},409);
      const now=Date.now();messages.push({username:user,body:content,created_at:now,staff});
      await this.state.storage.sql.exec('UPDATE cosmic_support_tickets SET messages=?,updated_at=? WHERE id=?',JSON.stringify(messages),now,id);
      if(staff)await this.state.storage.sql.exec("INSERT INTO cosmic_notifications (id,username,type,title,body,href,details,created_at,read_at) VALUES (?,?,?,?,?,?,?,?,NULL)",'notify_'+crypto.randomUUID(),row.username,'support_reply','Support replied to your ticket',content.slice(0,300),'/cosmic-features.html',JSON.stringify({ticket_id:id}),now);
      return this.json({ok:true,id,messages,updated_at:now});
    }
    if(action==='support_ticket_review'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.id||'').slice(0,100),status=String(body.status||''),assigned=String(body.assigned_to||'').trim().slice(0,128);
      if(!id||!['open','in_progress','resolved','rejected'].includes(status))return this.json({ok:false,error:'invalid-ticket-status'},400);
      const now=Date.now();
      const row=await this.state.storage.sql.exec('SELECT id,username FROM cosmic_support_tickets WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'ticket-not-found'},404);
      await this.state.storage.sql.exec('UPDATE cosmic_support_tickets SET status=?,assigned_to=?,updated_at=? WHERE id=?',status,assigned||null,now,id);
      await this.state.storage.sql.exec("INSERT INTO cosmic_notifications (id,username,type,title,body,href,details,created_at,read_at) VALUES (?,?,?,?,?,?,?,?,NULL)",'notify_'+crypto.randomUUID(),row.username,'support_status','Ticket status updated','Your ticket status is now '+status+'.','/cosmic-features.html',JSON.stringify({ticket_id:id,status}),now);
      return this.json({ok:true,id,status,assigned_to:assigned||null,updated_at:now});
    }
    if(action==='youtube_playlist_list'){
      const rows=await this.state.storage.sql.exec('SELECT id,title,created_at,updated_at FROM cosmic_youtube_playlists WHERE username=? ORDER BY updated_at DESC LIMIT 100',user).toArray();
      return this.json({ok:true,playlists:rows.map(row=>({...row,created_at:Number(row.created_at),updated_at:Number(row.updated_at)}))});
    }
    if(action==='youtube_playlist_create'){
      const title=String(body.title||'').trim().slice(0,100);
      if(!title)return this.json({ok:false,error:'playlist-title-required'},400);
      const count=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_youtube_playlists WHERE username=?',user).toArray()[0]?.count)||0);
      if(count>=100)return this.json({ok:false,error:'playlist-limit'},409);
      const id='ytpl_'+crypto.randomUUID(),now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_youtube_playlists (id,username,title,created_at,updated_at) VALUES (?,?,?,?,?)',id,user,title,now,now);
      return this.json({ok:true,playlist:{id,title,created_at:now,updated_at:now}});
    }
    if(action==='youtube_playlist_delete'){
      const id=String(body.id||'').slice(0,100);
      const row=await this.state.storage.sql.exec('SELECT id FROM cosmic_youtube_playlists WHERE id=? AND username=?',id,user).toArray()[0];
      if(!row)return this.json({ok:false,error:'playlist-not-found'},404);
      await this.state.storage.sql.exec('DELETE FROM cosmic_youtube_items WHERE username=? AND playlist_id=?',user,id);
      await this.state.storage.sql.exec('DELETE FROM cosmic_youtube_playlists WHERE id=? AND username=?',id,user);
      return this.json({ok:true,deleted:true});
    }
    if(action==='youtube_save'){
      const videoId=String(body.video_id||'').trim().slice(0,100);
      const title=String(body.title||'').trim().slice(0,180);
      const channel=String(body.channel||'').trim().slice(0,120);
      const kind=String(body.kind||'watchlist'),playlistId=String(body.playlist_id||'').slice(0,100);
      if(!/^[a-z0-9_-]{6,100}$/i.test(videoId)||!title||!['watchlist','history','playlist_item'].includes(kind))return this.json({ok:false,error:'invalid-video'},400);
      if(kind==='playlist_item'){
        const playlist=await this.state.storage.sql.exec('SELECT id FROM cosmic_youtube_playlists WHERE id=? AND username=?',playlistId,user).toArray()[0];
        if(!playlist)return this.json({ok:false,error:'playlist-not-found'},404);
      }
      let url;
      try{
        url=new URL(String(body.url||('https://www.youtube.com/watch?v='+encodeURIComponent(videoId))));
        if(url.protocol!=='https:'||url.username||url.password||!['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','youtube-nocookie.com','www.youtube-nocookie.com'].includes(url.hostname.toLowerCase()))throw new Error('unsafe');
      }catch(_){return this.json({ok:false,error:'invalid-video-url'},400);}
      const now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_youtube_items (username,video_id,title,channel,url,kind,playlist_id,created_at,position) VALUES (?,?,?,?,?,?,?,?,0) ON CONFLICT(username,video_id,kind,playlist_id) DO UPDATE SET title=excluded.title,channel=excluded.channel,url=excluded.url,created_at=excluded.created_at',user,videoId,title,channel,url.href,kind,playlistId,now);
      if(kind==='playlist_item')await this.state.storage.sql.exec('UPDATE cosmic_youtube_playlists SET updated_at=? WHERE id=? AND username=?',now,playlistId,user);
      return this.json({ok:true,saved:true,video_id:videoId,kind,playlist_id:playlistId,created_at:now});
    }
    if(action==='youtube_list'){
      const kind=String(body.kind||'watchlist'),playlistId=String(body.playlist_id||'').slice(0,100);
      if(!['watchlist','history','playlist_item'].includes(kind))return this.json({ok:false,error:'invalid-list-kind'},400);
      if(kind==='playlist_item'){
        const playlist=await this.state.storage.sql.exec('SELECT id FROM cosmic_youtube_playlists WHERE id=? AND username=?',playlistId,user).toArray()[0];
        if(!playlist)return this.json({ok:false,error:'playlist-not-found'},404);
      }
      const limit=Math.max(1,Math.min(100,Math.floor(Number(body.limit)||50)));
      const rows=await this.state.storage.sql.exec('SELECT video_id,title,channel,url,kind,playlist_id,created_at,position,playback_seconds,duration_seconds,completed_at FROM cosmic_youtube_items WHERE username=? AND kind=? AND playlist_id=? ORDER BY created_at DESC LIMIT ?',user,kind,kind==='playlist_item'?playlistId:'',limit).toArray();
      return this.json({ok:true,items:rows.map(row=>({...row,created_at:Number(row.created_at),position:Number(row.position)||0,playback_seconds:Number(row.playback_seconds)||0,duration_seconds:Number(row.duration_seconds)||0,completed_at:Number(row.completed_at)||null}))});
    }
    if(action==='youtube_remove'){
      const videoId=String(body.video_id||'').trim().slice(0,100),kind=String(body.kind||'watchlist'),playlistId=String(body.playlist_id||'').slice(0,100);
      if(!['watchlist','history','playlist_item'].includes(kind))return this.json({ok:false,error:'invalid-list-kind'},400);
      await this.state.storage.sql.exec('DELETE FROM cosmic_youtube_items WHERE username=? AND video_id=? AND kind=? AND playlist_id=?',user,videoId,kind,kind==='playlist_item'?playlistId:'');
      return this.json({ok:true,removed:true});
    }
    if(action==='social_preferences_get'){
      const row=await this.state.storage.sql.exec('SELECT value,updated_at FROM cosmic_social_preferences WHERE username=?',user).toArray()[0];
      let preferences={share_recent_games:false,share_achievements:false,share_publications:false,paused:false,live_presence_enabled:false};try{preferences={...preferences,...JSON.parse(row?.value||'{}')}}catch(_){}
      return this.json({ok:true,preferences,updated_at:Number(row?.updated_at)||null});
    }
    if(action==='social_preferences_save'){
      const supplied=body.preferences&&typeof body.preferences==='object'?body.preferences:{};
      const preferences={share_recent_games:supplied.share_recent_games===true,share_achievements:supplied.share_achievements===true,share_publications:supplied.share_publications===true,paused:supplied.paused===true,live_presence_enabled:supplied.live_presence_enabled===true};
      const now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_social_preferences(username,value,updated_at) VALUES (?,?,?) ON CONFLICT(username) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',user,JSON.stringify(preferences),now);
      const chatProfile=await this.ensureChatProfile(user);
      if(chatProfile){
        const presenceSettings=chatProfile.presence_settings&&typeof chatProfile.presence_settings==='object'?chatProfile.presence_settings:{};
        presenceSettings.live_presence_enabled=preferences.live_presence_enabled;
        await this.state.storage.sql.exec('UPDATE cosmic_chat_profiles SET presence_settings=?,updated_at=? WHERE username=?',JSON.stringify(presenceSettings),now,user);
        if(!preferences.live_presence_enabled)await this.state.storage.sql.exec('DELETE FROM cosmic_friend_presence WHERE username=?',user);
      }
      if(preferences.paused)await this.state.storage.sql.exec('DELETE FROM cosmic_social_activity WHERE username=?',user);
      return this.json({ok:true,preferences,updated_at:now});
    }
    if(action==='social_activity_feed'){
      const since=Math.max(Date.now()-30*86400000,Number(body.before)||0),limit=Math.max(1,Math.min(50,Math.floor(Number(body.limit)||30)));
      const rows=await this.state.storage.sql.exec('SELECT user_a,user_b FROM cosmic_chat_friends WHERE user_a=? OR user_b=? ORDER BY created_at DESC LIMIT 250',user,user).toArray();
      const friends=rows.map(row=>row.user_a===user?row.user_b:row.user_a).filter(Boolean);
      if(!friends.length)return this.json({ok:true,items:[],has_more:false});
      const marks=friends.map(()=>'?').join(',');
      const activity=await this.state.storage.sql.exec('SELECT a.id,a.username,a.event_type,a.details,a.created_at,p.display_name,p.name_color FROM cosmic_social_activity a LEFT JOIN cosmic_chat_profiles p ON p.username=a.username WHERE a.username IN ('+marks+') AND a.created_at>=? AND NOT EXISTS (SELECT 1 FROM cosmic_social_hidden_items h WHERE h.username=? AND h.activity_id=a.id) ORDER BY a.created_at DESC LIMIT ?',...friends,since,user,limit+1).toArray();
      const filtered=[];for(const row of activity){if(await this.chatBlocked(user,row.username))continue;let details={};try{details=JSON.parse(row.details||'{}')}catch(_){}filtered.push({id:row.id,username:row.username,display_name:row.display_name||row.username,name_color:row.name_color||'#c52ac5',event_type:row.event_type,details,created_at:Number(row.created_at)||0});}
      return this.json({ok:true,items:filtered.slice(0,limit),has_more:filtered.length>limit});
    }
    if(action==='social_activity_hide'){
      const id=String(body.activity_id||'').trim().slice(0,100);
      const row=await this.state.storage.sql.exec('SELECT id FROM cosmic_social_activity WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'activity-not-found'},404);
      await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_social_hidden_items(username,activity_id,hidden_at) VALUES (?,?,?)',user,id,Date.now());
      return this.json({ok:true,hidden:true});
    }
    if(action==='social_activity_clear'){await this.state.storage.sql.exec('DELETE FROM cosmic_social_activity WHERE username=?',user);return this.json({ok:true,cleared:true});}
    if(action==='creator_analytics_event'){
      const extensionId=String(body.extension_id||'').trim().slice(0,100),version=String(body.version||'').trim().slice(0,64),event=String(body.event||'active'),installerId=String(body.installer_id||'').trim();
      if(!extensionId||!['install','active'].includes(event)||!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)||!/^[a-f0-9-]{32,64}$/i.test(installerId))return this.json({ok:false,error:'invalid-extension-event'},400);
      if(!(await this.consumeRateLimit('creator-extension-event:'+user+':'+extensionId,120,24*60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const parent=await this.state.storage.sql.exec("SELECT id,username,status,kind FROM community_submissions WHERE id=? AND kind='extension' AND status='approved'",extensionId).toArray()[0];
      if(!parent)return this.json({ok:false,error:'approved-extension-required'},404);
      const installerHash=await this.hashSessionToken('cosmic-extension-installer:'+extensionId+':'+installerId),now=Date.now();
      if(event==='install')await this.state.storage.sql.exec('INSERT INTO cosmic_extension_install_metrics(extension_id,installer_hash,installed_at,last_seen_at,version) VALUES (?,?,?,?,?) ON CONFLICT(extension_id,installer_hash) DO UPDATE SET last_seen_at=excluded.last_seen_at,version=excluded.version',extensionId,installerHash,now,now,version);
      else await this.state.storage.sql.exec('UPDATE cosmic_extension_install_metrics SET last_seen_at=?,version=? WHERE extension_id=? AND installer_hash=?',now,version,extensionId,installerHash);
      return this.json({ok:true,recorded:true});
    }
    if(action==='creator_analytics_get'){
      const extensionId=String(body.extension_id||'').trim().slice(0,100);
      const parent=await this.state.storage.sql.exec("SELECT id,name,username,status,kind,notes FROM community_submissions WHERE id=? AND kind='extension'",extensionId).toArray()[0];
      if(!parent||parent.username!==user||parent.status!=='approved')return this.json({ok:false,error:'creator-analytics-forbidden'},403);
      const total=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_extension_install_metrics WHERE extension_id=?',extensionId).toArray()[0]?.count)||0);
      const active=Number((await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM cosmic_extension_install_metrics WHERE extension_id=? AND last_seen_at>=?',extensionId,Date.now()-30*86400000).toArray()[0]?.count)||0);
      const versions=await this.state.storage.sql.exec('SELECT version,COUNT(*) AS installs FROM cosmic_extension_install_metrics WHERE extension_id=? GROUP BY version ORDER BY installs DESC LIMIT 30',extensionId).toArray();
      let manifest={};try{manifest=JSON.parse(parent.notes||'{}').manifest||{}}catch(_){}
      return this.json({ok:true,extension:{id:parent.id,name:parent.name,version:manifest.version||'unknown'},metrics:{total_installs:total,active_30_days:active,versions:versions.map(x=>({version:x.version,installs:Number(x.installs)||0}))},measured_at:Date.now(),privacy:'Aggregated counts only. Installer identities are hashed and never exposed.'});
    }

    if(action==='youtube_comments_list'){
      const videoId=String(body.video_id||'').trim();
      if(!/^[a-z0-9_-]{11}$/i.test(videoId))return this.json({ok:false,error:'invalid-video'},400);
      const before=Math.max(0,Number(body.before)||0),limit=Math.max(1,Math.min(40,Math.floor(Number(body.limit)||25))),sort=String(body.sort||'newest')==='popular'?'popular':'newest';
      const commentOrder=sort==='popular'?"(SELECT COUNT(*) FROM cosmic_youtube_comment_reactions r WHERE r.comment_id=cosmic_youtube_comments.id) DESC,created_at DESC":"created_at DESC";
      const rows=await this.state.storage.sql.exec("SELECT id,video_id,username,parent_id,content,created_at,edited_at,deleted_at,pinned FROM cosmic_youtube_comments WHERE video_id=? AND parent_id='' AND ( ?=0 OR created_at<? ) ORDER BY pinned DESC,"+commentOrder+" LIMIT ?",videoId,before,before,limit+1).toArray();
      const selected=rows.slice(0,limit),ids=selected.map(x=>x.id),replies=ids.length?await this.state.storage.sql.exec('SELECT id,video_id,username,parent_id,content,created_at,edited_at,deleted_at,pinned FROM cosmic_youtube_comments WHERE parent_id IN ('+ids.map(()=>'?').join(',')+') ORDER BY created_at ASC',...ids).toArray():[];
      const all=[...selected,...replies],allIds=all.map(x=>x.id);
      const reactions=allIds.length?await this.state.storage.sql.exec('SELECT comment_id,emoji,COUNT(*) AS count,MAX(CASE WHEN username=? THEN 1 ELSE 0 END) AS mine FROM cosmic_youtube_comment_reactions WHERE comment_id IN ('+allIds.map(()=>'?').join(',')+') GROUP BY comment_id,emoji',user,...allIds).toArray():[];
      const reactMap=new Map();for(const item of reactions){if(!reactMap.has(item.comment_id))reactMap.set(item.comment_id,[]);reactMap.get(item.comment_id).push({emoji:item.emoji,count:Number(item.count)||0,mine:!!item.mine});}
      const replyMap=new Map();for(const row of replies){if(!replyMap.has(row.parent_id))replyMap.set(row.parent_id,[]);replyMap.get(row.parent_id).push({...row,content:row.deleted_at?'[comment removed]':row.content,created_at:Number(row.created_at)||0,edited_at:Number(row.edited_at)||null,deleted_at:Number(row.deleted_at)||null,reactions:reactMap.get(row.id)||[]});}
      return this.json({ok:true,comments:selected.map(row=>({...row,content:row.deleted_at?'[comment removed]':row.content,created_at:Number(row.created_at)||0,edited_at:Number(row.edited_at)||null,deleted_at:Number(row.deleted_at)||null,pinned:!!row.pinned,reactions:reactMap.get(row.id)||[],replies:replyMap.get(row.id)||[]})),has_more:rows.length>limit,next_before:selected.length?Number(selected[selected.length-1].created_at)||0:0});
    }
    if(action==='youtube_comment_create'){
      if(!(await this.consumeRateLimit('youtube-comment-create:'+user,8,60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const videoId=String(body.video_id||'').trim(),content=String(body.content||'').normalize('NFC').trim().slice(0,2000),parentId=String(body.parent_id||'').trim().slice(0,100);
      if(!/^[a-z0-9_-]{11}$/i.test(videoId)||!content)return this.json({ok:false,error:'invalid-comment'},400);
      if(/<\s*\/\s*(?:script|iframe|object|embed)\b/i.test(content))return this.json({ok:false,error:'invalid-comment-content'},400);
      if(parentId){const parent=await this.state.storage.sql.exec("SELECT id FROM cosmic_youtube_comments WHERE id=? AND video_id=? AND parent_id='' AND deleted_at IS NULL",parentId,videoId).toArray()[0];if(!parent)return this.json({ok:false,error:'comment-parent-not-found'},404);}
      const now=Date.now(),id='ytcomment_'+crypto.randomUUID();
      await this.state.storage.sql.exec("INSERT INTO cosmic_youtube_comments(id,video_id,username,parent_id,content,created_at) VALUES (?,?,?,?,?,?)",id,videoId,user,parentId,content,now);
      return this.json({ok:true,comment:{id,video_id:videoId,username:user,parent_id:parentId,content,created_at:now,replies:[],reactions:[]}});
    }
    if(action==='youtube_comment_edit'){
      const id=String(body.comment_id||'').slice(0,100),content=String(body.content||'').normalize('NFC').trim().slice(0,2000);
      if(!content)return this.json({ok:false,error:'invalid-comment'},400);
      const row=await this.state.storage.sql.exec('SELECT username,created_at,deleted_at FROM cosmic_youtube_comments WHERE id=?',id).toArray()[0];
      if(!row||row.username!==user||row.deleted_at||Date.now()-Number(row.created_at)>15*60*1000)return this.json({ok:false,error:'comment-not-editable'},403);
      const now=Date.now();await this.state.storage.sql.exec('UPDATE cosmic_youtube_comments SET content=?,edited_at=? WHERE id=? AND username=?',content,now,id,user);
      return this.json({ok:true,edited_at:now});
    }
    if(action==='youtube_comment_delete'){
      const id=String(body.comment_id||'').slice(0,100),row=await this.state.storage.sql.exec('SELECT username,video_id FROM cosmic_youtube_comments WHERE id=?',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'comment-not-found'},404);
      const role=await this.chatRole(user);if(row.username!==user&&!['owner','admin','mod'].includes(role))return this.json({ok:false,error:'forbidden'},403);
      const now=Date.now();await this.state.storage.sql.exec('UPDATE cosmic_youtube_comments SET content=\'\',deleted_at=? WHERE id=?',now,id);
      return this.json({ok:true,deleted:true});
    }
    if(action==='youtube_comment_report'){
      const id=String(body.comment_id||'').slice(0,100),reason=String(body.reason||'').trim().slice(0,300);
      const row=await this.state.storage.sql.exec('SELECT id FROM cosmic_youtube_comments WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!row||!reason)return this.json({ok:false,error:'invalid-comment-report'},400);
      await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_youtube_comment_reports(comment_id,reporter,reason,created_at) VALUES (?,?,?,?)',id,user,reason,Date.now());
      return this.json({ok:true,reported:true});
    }
    if(action==='youtube_comment_react'){
      const id=String(body.comment_id||'').slice(0,100),emoji=String(body.emoji||'');
      if(!['👍','❤️','😂','🎉','🔥'].includes(emoji))return this.json({ok:false,error:'invalid-reaction'},400);
      const row=await this.state.storage.sql.exec('SELECT id FROM cosmic_youtube_comments WHERE id=? AND deleted_at IS NULL',id).toArray()[0];
      if(!row)return this.json({ok:false,error:'comment-not-found'},404);
      const found=await this.state.storage.sql.exec('SELECT comment_id FROM cosmic_youtube_comment_reactions WHERE comment_id=? AND username=? AND emoji=?',id,user,emoji).toArray()[0];
      if(found)await this.state.storage.sql.exec('DELETE FROM cosmic_youtube_comment_reactions WHERE comment_id=? AND username=? AND emoji=?',id,user,emoji);
      else await this.state.storage.sql.exec('INSERT OR IGNORE INTO cosmic_youtube_comment_reactions(comment_id,username,emoji,created_at) VALUES (?,?,?,?)',id,user,emoji,Date.now());
      return this.json({ok:true,active:!found});
    }
    if(action==='youtube_comment_pin'){
      const id=String(body.comment_id||'').slice(0,100),pinned=body.pinned===true,role=await this.chatRole(user);
      if(!['owner','admin','mod'].includes(role))return this.json({ok:false,error:'forbidden'},403);
      const result=await this.state.storage.sql.exec('UPDATE cosmic_youtube_comments SET pinned=? WHERE id=? AND deleted_at IS NULL',pinned?1:0,id);
      if(!Number(result?.rowsWritten||0))return this.json({ok:false,error:'comment-not-found'},404);
      return this.json({ok:true,pinned});
    }
    if(action==='youtube_comment_reports'){
      const role=await this.chatRole(user);if(!['owner','admin','mod'].includes(role))return this.json({ok:false,error:'forbidden'},403);
      const rows=await this.state.storage.sql.exec("SELECT r.comment_id,r.reporter,r.reason,r.created_at,c.video_id,c.username,c.content,c.pinned FROM cosmic_youtube_comment_reports r JOIN cosmic_youtube_comments c ON c.id=r.comment_id WHERE r.status='open' ORDER BY r.created_at ASC LIMIT 100").toArray();
      return this.json({ok:true,reports:rows.map(row=>({...row,created_at:Number(row.created_at)||0}))});
    }
    if(action==='youtube_comment_report_review'){
      const role=await this.chatRole(user);if(!['owner','admin','mod'].includes(role))return this.json({ok:false,error:'forbidden'},403);
      const id=String(body.comment_id||'').slice(0,100),decision=String(body.decision||'');
      if(!['dismiss','remove'].includes(decision))return this.json({ok:false,error:'invalid-decision'},400);
      const now=Date.now();await this.state.storage.sql.exec("UPDATE cosmic_youtube_comment_reports SET status='reviewed',handled_by=?,handled_at=? WHERE comment_id=? AND status='open'",user,now,id);
      if(decision==='remove')await this.state.storage.sql.exec('UPDATE cosmic_youtube_comments SET content=\'\',deleted_at=? WHERE id=?',now,id);
      return this.json({ok:true,decision});
    }
    if(action==='youtube_progress'){
      const videoId=String(body.video_id||'').trim(),title=String(body.title||'').trim().slice(0,180)||'YouTube video',channel=String(body.channel||'').trim().slice(0,120)||'YouTube';
      const playback=Math.max(0,Math.min(86400,Number(body.playback_seconds)||0)),duration=Math.max(0,Math.min(86400,Number(body.duration_seconds)||0));
      if(!/^[a-z0-9_-]{11}$/i.test(videoId))return this.json({ok:false,error:'invalid-video'},400);
      if(!(await this.consumeRateLimit('youtube-progress:'+user,100,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      const completed=duration>0&&playback>=Math.max(0,duration-30),now=Date.now();
      await this.state.storage.sql.exec("INSERT INTO cosmic_youtube_items(username,video_id,title,channel,url,kind,playlist_id,created_at,position,playback_seconds,duration_seconds,completed_at) VALUES (?,?,?,?,?,'history','',?,0,?,?,?) ON CONFLICT(username,video_id,kind,playlist_id) DO UPDATE SET title=excluded.title,channel=excluded.channel,url=excluded.url,created_at=excluded.created_at,playback_seconds=excluded.playback_seconds,duration_seconds=excluded.duration_seconds,completed_at=excluded.completed_at",user,videoId,title,channel,'https://www.youtube.com/watch?v='+videoId,now,playback,duration,completed?now:null);
      return this.json({ok:true,playback_seconds:playback,duration_seconds:duration,completed});
    }

    if(action==='feature_flags_get'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const defaults=['achievements','accessibility','quiz_packs','help_tickets','youtube_library','sync_controls','spaces_workspaces','public_profiles','notifications'];
      const rows=await this.state.storage.sql.exec('SELECT flag_key,enabled,note,updated_by,updated_at FROM cosmic_feature_flags').toArray();
      const saved=new Map(rows.map(row=>[row.flag_key,row]));
      return this.json({ok:true,flags:defaults.map(key=>{const row=saved.get(key);return {key,enabled:row?!!row.enabled:true,note:row?.note||'',updated_by:row?.updated_by||null,updated_at:row?.updated_at?Number(row.updated_at):null}})});
    }
    if(action==='feature_flag_set'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const key=String(body.key||''),note=String(body.note||'').trim().slice(0,200),enabled=body.enabled===true;
      const allowed=new Set(['achievements','accessibility','quiz_packs','help_tickets','youtube_library','sync_controls','spaces_workspaces','public_profiles','notifications']);
      if(!allowed.has(key))return this.json({ok:false,error:'invalid-feature-flag'},400);
      const now=Date.now();
      await this.state.storage.sql.exec('INSERT INTO cosmic_feature_flags (flag_key,enabled,note,updated_by,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(flag_key) DO UPDATE SET enabled=excluded.enabled,note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at',key,enabled?1:0,note,user,now);
      return this.json({ok:true,key,enabled,note,updated_at:now});
    }
    if(action==='admin_diagnostics'){
      if(user!=='thedevilangel')return this.json({ok:false,error:'forbidden'},403);
      const tables=['cosmic_user_counters','cosmic_user_achievements','cosmic_custom_achievements','cosmic_notifications','cosmic_quiz_packs','cosmic_support_tickets','cosmic_youtube_playlists','cosmic_youtube_items','cosmic_spaces_workspaces','cosmic_accessibility_profiles','cosmic_sync_preferences'];
      const counts={};
      for(const table of tables){const row=await this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM '+table).toArray()[0];counts[table]=Number(row?.count)||0;}
      return this.json({ok:true,checked_at:Date.now(),registry_tables:tables.length,counts,limits:{request_body_bytes:32768,quiz_questions:30,ticket_thread_messages:100,items_per_list:100}});
    }
    return this.json({ok:false,error:'unknown-action'},400);
  }

  async chatRealtimeConnect(request){
    if(request.headers.get('Upgrade')!=='websocket')return this.json({ok:false,error:'websocket-upgrade-required'},426);
    const origin=request.headers.get('Origin')||'';
    if(origin&&!ALLOWED_ORIGINS.has(origin))return this.json({ok:false,error:'origin-not-allowed'},403);
    const url=new URL(request.url),ticket=String(url.searchParams.get('ticket')||'').slice(0,100);
    if(!ticket)return this.json({ok:false,error:'invalid-realtime-ticket'},401);
    const hash=await this.hashSessionToken('cosmic-chat-realtime:'+ticket),now=Date.now();
    const row=await this.state.storage.sql.exec('SELECT username,session_id,expires_at FROM cosmic_chat_ws_tickets WHERE ticket_hash=?',hash).toArray()[0];
    if(!row||row.username===COSMIC_TEST_ACCOUNT||Number(row.expires_at)<=now)return this.json({ok:false,error:'invalid-realtime-ticket'},401);
    await this.state.storage.sql.exec('DELETE FROM cosmic_chat_ws_tickets WHERE ticket_hash=?',hash);
    const account=await this.state.storage.sql.exec('SELECT id FROM account_sessions WHERE id=? AND username=? AND revoked_at IS NULL',row.session_id,row.username).toArray()[0];
    if(row.session_id&&!account)return this.json({ok:false,error:'session-revoked'},401);
    const role=await this.chatRole(row.username),pair=new WebSocketPair(),client=pair[0],server=pair[1];
    this.state.acceptWebSocket(server);
    server.serializeAttachment({username:row.username,role,sessionId:row.session_id||'',channel:'',peer:'',lastTypingAt:0});
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(socket,message){
    let data;try{if(typeof message!=='string'||message.length>2048)return socket.close(1009,'message-too-large');data=JSON.parse(message)}catch(_){return socket.close(1003,'invalid-message')}
    const attachment=socket.deserializeAttachment()||{},username=String(attachment.username||''),role=attachment.role||'member';
    if(!username)return socket.close(1008,'unauthorized');
    const now=Date.now();
    const banned=await this.state.storage.sql.exec('SELECT username FROM cosmic_chat_site_bans WHERE username=? UNION SELECT username FROM cosmic_chat_bans WHERE username=? LIMIT 1',username,username).toArray()[0];
    if(banned)return socket.close(1008,'banned');
    if(attachment.sessionId){const session=await this.state.storage.sql.exec('SELECT id FROM account_sessions WHERE id=? AND username=? AND revoked_at IS NULL',attachment.sessionId,username).toArray()[0];if(!session)return socket.close(1008,'session-revoked');}
    if(data?.type==='subscribe'){
      const result=await this.chatReadMessages({key:username},role,data.channel||'general',data.peer||'');
      if(!result.ok){socket.send(JSON.stringify({type:'error',error:result.error}));return;}
      socket.serializeAttachment({...attachment,channel:result.channel,peer:result.peer||''});
      socket.send(JSON.stringify({type:'ready',channel:result.channel,at:now}));
      return;
    }
    if(data?.type==='typing'){
      if(now-Number(attachment.lastTypingAt||0)<800)return;
      socket.serializeAttachment({...attachment,lastTypingAt:now});
      await this.chatBroadcast(attachment.channel,{type:'typing',username,active:data.active!==false,at:now},socket);
    }
  }
  webSocketClose(socket){try{socket.close(1000,'closed')}catch(_){}}
  webSocketError(socket){try{socket.close(1011,'socket-error')}catch(_){}}
  async chatBroadcast(channel,event,exclude=null){
    if(!channel)return;
    const payload=JSON.stringify(event);
    for(const socket of this.state.getWebSockets()){
      if(socket===exclude)continue;
      try{
        const attachment=socket.deserializeAttachment()||{};
        if(attachment.channel!==channel)continue;
        const username=String(attachment.username||'');
        if(!username){socket.close(1008,'unauthorized');continue;}
        const banned=await this.state.storage.sql.exec(
          'SELECT username FROM cosmic_chat_site_bans WHERE username=? UNION SELECT username FROM cosmic_chat_bans WHERE username=? LIMIT 1',
          username,username
        ).toArray()[0];
        if(banned){socket.close(1008,'banned');continue;}
        if(attachment.sessionId){
          const session=await this.state.storage.sql.exec(
            'SELECT id FROM account_sessions WHERE id=? AND username=? AND revoked_at IS NULL',
            attachment.sessionId,username
          ).toArray()[0];
          if(!session){socket.close(1008,'session-revoked');continue;}
        }
        socket.send(payload);
      }catch(_){try{socket.close(1011,'broadcast-validation-failed')}catch(__){}}
    }
  }

  async fetch(request) {
    try { return await this.routeRequest(request); }
    finally {
      // Some legacy GET handlers perform migrations or other durable writes.
      // Check the outbox after all non-preflight requests, not just POSTs.
      if (cloudAutoBackupEnabled(this.env) && request.method !== 'OPTIONS') {
        try { await this.scheduleCloudBackupIfNeeded(); }
        catch (_) { console.error('Cosmic Cloud backup alarm could not be scheduled.'); }
      }
    }
  }

  async routeRequest(request) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (url.pathname === '/startup-error' && request.method === 'GET') {
      // Internal-only diagnostic (reached via /api/developer/do-health, which
      // enforces the Entry session gate in the Worker before calling this).
      let value = null;
      try {
        const stored = await this.state.storage.get('cosmic_startup_error');
        if (stored) value = JSON.parse(stored);
      } catch (_) {}
      return this.json({ ok: true, startup_error: value });
    }
    if (url.pathname==='/prxy-status-session' && request.method==='POST') {
      return this.prxyStatusSession(request);
    }
    if(url.pathname==='/chat-realtime'&&request.method==='GET')return this.chatRealtimeConnect(request);
    if (url.pathname === '/reserve' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
      const username = normalizeCosmicUsername(body?.username);
      const password = typeof body?.password === 'string' ? body.password : '';
      if (!isValidCosmicUsername(username)) return this.json({ ok: false, error: 'invalid-username' }, 400);
      if (!password) return this.json({ ok: false, error: 'missing-fields' }, 400);
      const usernameBan=await this.cosmicSiteBanForUsername(username,request);
      if(usernameBan)return this.json({ok:false,error:'site-banned',reason:usernameBan.reason,banned_by:usernameBan.banned_by,created_at:usernameBan.created_at},403);
      const deviceKeys=await this.cosmicDeviceKeys(request),deviceKey=deviceKeys[0]||'';
      for(const candidateKey of deviceKeys){
        const ban=await this.state.storage.sql.exec('SELECT reason,banned_by FROM cosmic_chat_device_bans WHERE device_key=?',candidateKey).toArray()[0];
        if(ban)return this.json({ok:false,error:'site-banned',reason:ban.reason||'This browser profile is blocked from Cosmic.',banned_by:ban.banned_by||'Cosmic moderation'},403);
      }
      const ip=String(request.headers.get('CF-Connecting-IP')||'').trim();
      if(ip){const visitorKey=await this.hashSessionToken('cosmic-ip:'+ip),ban=await this.state.storage.sql.exec('SELECT reason,banned_by FROM cosmic_chat_ip_bans WHERE visitor_key=?',visitorKey).toArray()[0];if(ban)return this.json({ok:false,error:'site-banned',reason:ban.reason||'This network is blocked from Cosmic.',banned_by:ban.banned_by||'Cosmic moderation'},403);}
      const privateNameProvided=Object.prototype.hasOwnProperty.call(body||{},'private_name');
      const privateName=normalizeCosmicPrivateName(body?.private_name);
      if(privateName===null)return this.json({ok:false,error:'invalid-private-name'},400);
      const requestMessage=typeof body?.request_message==='string'?body.request_message:'';
      if(Array.from(requestMessage).length>280||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(requestMessage))return this.json({ok:false,error:'invalid-request-message'},400);
      if(deviceKey&&!(await this.consumeRateLimit('signup-device:'+deviceKey,4,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);
      if(ip){const signupIpKey=await this.hashSessionToken('cosmic-ip:'+ip);if(!(await this.consumeRateLimit('signup-ip:'+signupIpKey,12,60*60*1000)))return this.json({ok:false,error:'rate-limited'},429);}
      return this.reserve(username,password,privateName,privateNameProvided,requestMessage,deviceKey);
    }
    if (url.pathname === '/site-ban-check' && request.method === 'GET') {
      // Proactively upgrade every historical chat-only ban on the first
      // site check after deployment. This makes existing bans effective
      // before those members next attempt to sign in or open Chat.
      const legacyBans=await this.state.storage.sql.exec(
        'SELECT b.username FROM cosmic_chat_bans b LEFT JOIN cosmic_chat_site_bans s ON s.username=b.username WHERE s.username IS NULL ORDER BY b.created_at ASC LIMIT 100'
      ).toArray();
      for(const legacy of legacyBans)await this.cosmicSiteBanForUsername(legacy.username,null);
      const ip=String(request.headers.get('CF-Connecting-IP')||'').trim();
      const username=cosmicUsernameKey(String(url.searchParams.get('username')||''));
      let banned=null,scope='';
      if(username&&isValidCosmicUsername(username)){banned=await this.cosmicSiteBanForUsername(username,request);if(banned)scope='account';}
      for(const deviceKey of await this.cosmicDeviceKeys(request)){
        if(banned)break;
        banned=await this.state.storage.sql.exec('SELECT reason,banned_by,created_at FROM cosmic_chat_device_bans WHERE device_key=?',deviceKey).toArray()[0]||null;
        if(banned)scope='device';
      }
      if(!banned&&ip){
        const visitorKey=await this.hashSessionToken('cosmic-ip:'+ip);
        banned=await this.state.storage.sql.exec('SELECT reason,banned_by,created_at FROM cosmic_chat_ip_bans WHERE visitor_key=?',visitorKey).toArray()[0]||null;
        if(banned)scope='network';
      }
      return this.json({ok:true,banned:!!banned,scope,reason:banned?.reason||'',banned_by:banned?.banned_by||'',created_at:Number(banned?.created_at)||0});
    }
    if (url.pathname === '/admin/test-account' && request.method === 'POST') return this.provisionTestAccount(request);
    if (url.pathname === '/login' && request.method === 'POST') return this.accountLogin(request);
    if (url.pathname === '/password' && request.method === 'POST') return this.accountPassword(request);
    if (url.pathname === '/password-recovery' && request.method === 'POST') return this.accountPasswordRecovery(request);
    if (url.pathname === '/sessions' && request.method === 'GET') return this.accountSessions(request);
    if (url.pathname === '/site-ban-appeals' && ['GET','POST'].includes(request.method)) return this.siteBanAppeals(request);
    if (url.pathname === '/chat' && request.method === 'POST') return this.chat(request);
    if (url.pathname === '/features' && request.method === 'POST') return this.cosmicFeatures(request);
    if (url.pathname === '/community/submissions' && ['GET','POST'].includes(request.method)) return this.communitySubmissions(request);
    if (url.pathname === '/extension-source-audit' && request.method === 'GET') return this.extensionSourceAudit(request);
    if (url.pathname === '/community/reviews' && ['GET','POST'].includes(request.method)) return this.communityReviews(request);
    if (url.pathname === '/source-lockfiles' && ['GET','POST'].includes(request.method)) return this.sourceLockfiles(request);
    if (url.pathname === '/active-ugs-revision' && request.method === 'GET') return this.activeUgsRevision();
    if (url.pathname === '/source-lockfiles/check-upstream' && request.method === 'GET') return this.checkUgsUpstream(request);
    if (url.pathname === '/account-data' && request.method === 'GET') return this.accountDataExport(request);
    if (url.pathname === '/revoke-sessions' && request.method === 'POST') return this.revokeAccountSessions(request);
    if (url.pathname === '/delete-account' && request.method === 'POST') return this.deleteAccount(request);
    if (url.pathname === '/admin/community' && ['GET','POST'].includes(request.method)) return this.adminCommunity(request);
    if (url.pathname === '/cosmic-pr-xy/session' && request.method === 'POST') return this.cosmicPrxySession(request);
    if (url.pathname === '/private-identity' && ['GET','POST'].includes(request.method)) return this.privateIdentity(request);
    if (url.pathname === '/profile' && request.method === 'GET') return this.cloudProfile(request);
    if (url.pathname === '/profile' && request.method === 'POST') return this.cloudProfileWrite(request);
    if (url.pathname === '/profile/resolve' && request.method === 'POST') return this.cloudProfileResolve(request);
    if (url.pathname === '/events' && request.method === 'GET') return this.eventState(request);
    if (url.pathname === '/events' && request.method === 'POST') return this.eventWrite(request);
    if (url.pathname.startsWith('/rooms/') && (request.method === 'GET' || request.method === 'POST')) return this.room(request);
    if (url.pathname === '/activity' && request.method === 'POST') return this.activity(request);
    if (url.pathname === '/list' && request.method === 'GET') return this.adminList();
    if (url.pathname === '/detail' && request.method === 'GET') return this.adminDetail(url.searchParams.get('username') || '');
    if (url.pathname === '/analytics' && request.method === 'GET') return this.analytics();
    if (url.pathname === '/state' && request.method === 'GET') return this.siteState();
    if (url.pathname === '/admin-site-state' && request.method === 'POST') return this.adminSharedState(request);
    // Internal-only export: the public Worker route requires a developer
    // bearer session and writes the result to Supabase, never to the client.
    if (url.pathname === '/mail/backup-page' && request.method === 'POST') return this.cosmicMailBackupPage(request);
    if (url.pathname === '/cloud-backup/status' && request.method === 'GET') return this.cloudAutoBackupStatus();
    if (url.pathname === '/cloud-backup/reseed' && request.method === 'POST') return this.cloudAutoBackupReseed();
    if (url.pathname === '/mail/backup-status' && request.method === 'GET') return this.mailAutoBackupStatus();
    if (url.pathname === '/mail/backup-reseed' && request.method === 'POST') return this.mailAutoBackupReseed();
    if (url.pathname === '/mail/register' && request.method === 'POST') return this.withMailBackupAlarm(() => this.cosmicMailRegister(request));
    if (url.pathname === '/mail/agentmail-check' && request.method === 'POST') return this.cosmicMailAgentCheck(request);
    if (url.pathname === '/mail/send' && request.method === 'POST') return this.withMailBackupAlarm(() => this.cosmicMailSend(request));
    if (url.pathname === '/mail/messages' && ['GET', 'PATCH', 'DELETE'].includes(request.method)) {
      if (request.method === 'GET') return this.cosmicMailMessages(request);
      return this.withMailBackupAlarm(() => this.cosmicMailMessages(request));
    }
    if (url.pathname === '/mail/directory' && request.method === 'GET') return this.cosmicMailDirectory(request);
    return this.json({ ok: false, error: 'not-found' }, 404);
  }

  async initializeCloudAutoBackup() {
    const sql = this.state.storage.sql;
    this.state.storage.transactionSync(() => {
      sql.exec('CREATE TABLE IF NOT EXISTS cosmic_cloud_backup_outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, table_name TEXT NOT NULL, record_key TEXT NOT NULL)');
      sql.exec('CREATE TABLE IF NOT EXISTS cosmic_cloud_backup_meta (id INTEGER PRIMARY KEY CHECK(id=1), source_id TEXT NOT NULL, table_index INTEGER NOT NULL DEFAULT 0, cursor INTEGER NOT NULL DEFAULT 0, last_success INTEGER NOT NULL DEFAULT 0, last_failure INTEGER NOT NULL DEFAULT 0)');
      sql.exec('INSERT OR IGNORE INTO cosmic_cloud_backup_meta(id,source_id) VALUES(1,?)', crypto.randomUUID());
      for (const [table, keys] of Object.entries(COSMIC_CLOUD_BACKUP_TABLES)) {
        const newKey = 'json_array(' + keys.map(key => 'NEW.' + key).join(',') + ')';
        const oldKey = 'json_array(' + keys.map(key => 'OLD.' + key).join(',') + ')';
        const prefix = 'cosmic_cloud_backup_' + table;
        sql.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_insert AFTER INSERT ON ${table} BEGIN INSERT INTO cosmic_cloud_backup_outbox(table_name,record_key) VALUES('${table}',${newKey}); END`);
        sql.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_update AFTER UPDATE ON ${table} BEGIN INSERT INTO cosmic_cloud_backup_outbox(table_name,record_key) VALUES('${table}',${newKey}); END`);
        sql.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_rename AFTER UPDATE ON ${table} WHEN ${oldKey} <> ${newKey} BEGIN INSERT INTO cosmic_cloud_backup_outbox(table_name,record_key) VALUES('${table}',${oldKey}); END`);
        sql.exec(`CREATE TRIGGER IF NOT EXISTS ${prefix}_delete AFTER DELETE ON ${table} BEGIN INSERT INTO cosmic_cloud_backup_outbox(table_name,record_key) VALUES('${table}',${oldKey}); END`);
      }
    });
    await this.scheduleCloudBackupIfNeeded();
  }

  async scheduleCloudBackupIfNeeded() {
    const sql = this.state.storage.sql;
    const meta = sql.exec('SELECT table_index FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0];
    const pending = sql.exec('SELECT 1 AS pending FROM cosmic_cloud_backup_outbox LIMIT 1').toArray().length > 0;
    if (!meta || (meta.table_index >= Object.keys(COSMIC_CLOUD_BACKUP_TABLES).length && !pending)) return;
    if ((await this.state.storage.getAlarm()) === null) await this.state.storage.setAlarm(Date.now() + 1000);
  }

  cloudAutoBackupSeedPage() {
    const sql = this.state.storage.sql, tables = Object.keys(COSMIC_CLOUD_BACKUP_TABLES);
    return this.state.storage.transactionSync(() => {
      const meta = sql.exec('SELECT source_id,table_index,cursor FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0];
      if (!meta || meta.table_index >= tables.length) return meta;
      if (!Number.isSafeInteger(meta.table_index) || meta.table_index < 0) throw new Error('invalid-backfill-state');
      // Skip several empty tables per alarm rather than burning one Durable
      // Object invocation per table. Work stays bounded: at most 12 table
      // scans and 25 queued rows are performed in this transaction.
      let index = meta.table_index, cursor = meta.cursor, emptyScans = 0;
      while (index < tables.length && emptyScans < 12) {
        const table = tables[index], keys = COSMIC_CLOUD_BACKUP_TABLES[table];
        const keyExpr = 'json_array(' + keys.join(',') + ')';
        const rows = sql.exec(`SELECT rowid AS rid, ${keyExpr} AS record_key FROM ${table} WHERE rowid>? ORDER BY rowid LIMIT 25`, cursor).toArray();
        if (rows.length) {
          for (const row of rows) sql.exec('INSERT INTO cosmic_cloud_backup_outbox(table_name,record_key) VALUES(?,?)', table, row.record_key);
          cursor = rows[rows.length-1].rid;
          break;
        }
        index++; cursor = 0; emptyScans++;
      }
      sql.exec('UPDATE cosmic_cloud_backup_meta SET table_index=?,cursor=? WHERE id=1', index, cursor);
      return meta;
    });
  }

  async cloudAutoBackupPump() {
    const config = mailAutoBackupConfig(this.env);
    if (!config) throw new Error('not-configured');
    const sql = this.state.storage.sql, tables = Object.keys(COSMIC_CLOUD_BACKUP_TABLES);
    this.cloudAutoBackupSeedPage();
    const meta = sql.exec('SELECT source_id,table_index FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0];
    if (!meta) throw new Error('not-initialized');
    const queued = sql.exec('SELECT seq,table_name,record_key FROM cosmic_cloud_backup_outbox ORDER BY seq LIMIT 25').toArray();
    if (!queued.length) return {more:meta.table_index < tables.length};
    const events = []; let bytes = 0;
    for (const item of queued) {
      const keys = Object.prototype.hasOwnProperty.call(COSMIC_CLOUD_BACKUP_TABLES,item.table_name) ? COSMIC_CLOUD_BACKUP_TABLES[item.table_name] : null;
      if (!keys || !Number.isSafeInteger(item.seq) || item.seq <= 0) throw new Error('invalid-outbox');
      let values; try { values = JSON.parse(item.record_key); } catch { throw new Error('invalid-outbox'); }
      if (!Array.isArray(values) || values.length !== keys.length || values.some(value => typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value)))) throw new Error('invalid-outbox');
      const where = keys.map(key => key + '=?').join(' AND ');
      const projection = item.table_name === 'accounts' ? 'username,created_at,password_salt,password_hash' : '*';
      const record = sql.exec(`SELECT ${projection} FROM ${item.table_name} WHERE ${where}`, ...values).toArray()[0] || null;
      const event = {seq:item.seq,table_name:item.table_name,record_key:item.record_key,deleted:!record,payload:record};
      const size = new TextEncoder().encode(JSON.stringify(event)).length;
      if (events.length && bytes + size > 3 * 1024 * 1024) break;
      events.push(event); bytes += size;
    }
    const response = await fetch(config.base + 'rpc/cosmic_cloud_backup_apply', {
      method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},
      body:JSON.stringify({p_source:meta.source_id,p_events:events}),signal:AbortSignal.timeout(30000)
    });
    if (!response.ok) throw new Error('backup-storage-error');
    const last = events[events.length-1].seq;
    this.state.storage.transactionSync(() => {
      const current = sql.exec('SELECT source_id FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0];
      if (current?.source_id !== meta.source_id) return;
      sql.exec('DELETE FROM cosmic_cloud_backup_outbox WHERE seq<=?',last);
      sql.exec('UPDATE cosmic_cloud_backup_meta SET last_success=? WHERE id=1',Date.now());
    });
    const pending = sql.exec('SELECT 1 AS pending FROM cosmic_cloud_backup_outbox LIMIT 1').toArray().length > 0;
    const state = sql.exec('SELECT table_index FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0];
    return {more:pending || state?.table_index < tables.length};
  }

  async cloudAutoBackupStatus() {
    if (!cloudAutoBackupEnabled(this.env)) return this.json({ok:true,enabled:false});
    try {
      const meta = this.state.storage.sql.exec('SELECT source_id,table_index,last_success,last_failure FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0];
      const count = this.state.storage.sql.exec('SELECT COUNT(*) AS pending FROM cosmic_cloud_backup_outbox').toArray()[0];
      if (!meta) throw new Error('not-initialized');
      return this.json({ok:true,enabled:true,sourceId:meta.source_id,tablesBackfilled:Number(meta.table_index),tableCount:Object.keys(COSMIC_CLOUD_BACKUP_TABLES).length,pending:Number(count.pending),lastSuccess:Number(meta.last_success)||null,lastFailure:Number(meta.last_failure)||null});
    } catch { return this.json({ok:false,error:'backup-status-unavailable'},503); }
  }

  async cloudAutoBackupReseed() {
    if (!cloudAutoBackupEnabled(this.env)) return this.json({ok:false,error:'backup-disabled'},409);
    try {
      const sourceId = crypto.randomUUID(), sql = this.state.storage.sql;
      this.state.storage.transactionSync(() => {
        if (!sql.exec('SELECT source_id FROM cosmic_cloud_backup_meta WHERE id=1').toArray()[0]) throw new Error('not-initialized');
        sql.exec('UPDATE cosmic_cloud_backup_meta SET source_id=?,table_index=0,cursor=0,last_success=0,last_failure=0 WHERE id=1',sourceId);
      });
      let scheduled=true; try { await this.scheduleCloudBackupIfNeeded(); } catch { scheduled=false; }
      return this.json({ok:true,sourceId,scheduled});
    } catch { return this.json({ok:false,error:'backup-reseed-failed'},503); }
  }

  async initializeMailAutoBackup() {
    const sql = this.state.storage.sql;
    this.state.storage.transactionSync(() => {
      sql.exec("CREATE TABLE IF NOT EXISTS cosmic_mail_backup_outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, record_key TEXT NOT NULL)");
      sql.exec("CREATE TABLE IF NOT EXISTS cosmic_mail_backup_meta (id INTEGER PRIMARY KEY CHECK(id=1), source_id TEXT NOT NULL, phase TEXT NOT NULL, cursor INTEGER NOT NULL DEFAULT 0, last_success INTEGER NOT NULL DEFAULT 0, last_failure INTEGER NOT NULL DEFAULT 0)");
      sql.exec("INSERT OR IGNORE INTO cosmic_mail_backup_meta(id,source_id,phase,cursor) VALUES(1,?,'account',0)", crypto.randomUUID());
      const triggers = [
        ['account_insert', 'INSERT', 'cosmic_mail_accounts', 'account', 'NEW.address'],
        ['account_update', 'UPDATE OF mailbox_secret_hash, display_name, owner_username', 'cosmic_mail_accounts', 'account', 'NEW.address'],
        ['account_delete', 'DELETE', 'cosmic_mail_accounts', 'account', 'OLD.address'],
        ['message_insert', 'INSERT', 'cosmic_mail_messages', 'message', 'NEW.id'],
        ['message_update', 'UPDATE', 'cosmic_mail_messages', 'message', 'NEW.id'],
        ['message_delete', 'DELETE', 'cosmic_mail_messages', 'message', 'OLD.id']
      ];
      for (const [name, action, table, kind, key] of triggers) {
        sql.exec(`CREATE TRIGGER IF NOT EXISTS cosmic_mail_backup_${name} AFTER ${action} ON ${table} BEGIN INSERT INTO cosmic_mail_backup_outbox(kind,record_key) VALUES('${kind}',${key}); END`);
      }
    });
    // Waking an idle object must not create a fresh alarm forever. Resume a
    // backfill or durable queued work, but leave a completed empty replica idle.
    const meta = sql.exec('SELECT phase FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
    const pending = sql.exec('SELECT 1 AS pending FROM cosmic_mail_backup_outbox LIMIT 1').toArray().length > 0;
    if (meta && (meta.phase !== 'done' || pending)) await this.scheduleMailBackup(1000);
  }

  async scheduleMailBackup(delay) {
    if (!mailAutoBackupEnabled(this.env)) return;
    const existing = await this.state.storage.getAlarm();
    if (existing === null) await this.state.storage.setAlarm(Date.now() + delay);
  }

  async withMailBackupAlarm(operation) {
    try { return await operation(); }
    finally {
      // Never turn a completed Mail operation into an apparent send failure:
      // that can cause a duplicate send. The transactional outbox remains in
      // SQLite; subsequent writes or the already scheduled alarm can retry.
      try {
        if (mailAutoBackupEnabled(this.env)) {
          const meta = this.state.storage.sql.exec('SELECT phase FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
          const pending = this.state.storage.sql.exec('SELECT 1 AS pending FROM cosmic_mail_backup_outbox LIMIT 1').toArray().length > 0;
          if (meta && (meta.phase !== 'done' || pending)) await this.scheduleMailBackup(1000);
        }
      } catch (_) { console.error('Cosmic Mail backup alarm could not be scheduled.'); }
    }
  }

  mailAutoBackupSeedPage() {
    const sql = this.state.storage.sql;
    return this.state.storage.transactionSync(() => {
      const meta = sql.exec('SELECT source_id,phase,cursor FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
      if (!meta || meta.phase === 'done') return meta;
      const account = meta.phase === 'account';
      if (!account && meta.phase !== 'message') throw new Error('invalid-backfill-state');
      const table = account ? 'cosmic_mail_accounts' : 'cosmic_mail_messages';
      const column = account ? 'address' : 'id';
      const rows = sql.exec(`SELECT rowid AS rid, ${column} AS record_key FROM ${table} WHERE rowid>? ORDER BY rowid LIMIT 25`, meta.cursor).toArray();
      for (const row of rows) sql.exec('INSERT INTO cosmic_mail_backup_outbox(kind,record_key) VALUES(?,?)', meta.phase, row.record_key);
      if (rows.length) sql.exec('UPDATE cosmic_mail_backup_meta SET cursor=? WHERE id=1', rows[rows.length - 1].rid);
      else sql.exec('UPDATE cosmic_mail_backup_meta SET phase=?,cursor=0 WHERE id=1', account ? 'message' : 'done');
      return meta;
    });
  }

  async mailAutoBackupPump() {
    const config = mailAutoBackupConfig(this.env);
    if (!config) throw new Error('not-configured');
    const sql = this.state.storage.sql;
    this.mailAutoBackupSeedPage();
    const meta = sql.exec('SELECT source_id,phase FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
    if (!meta) throw new Error('not-initialized');
    const queued = sql.exec('SELECT seq,kind,record_key FROM cosmic_mail_backup_outbox ORDER BY seq LIMIT 25').toArray();
    if (!queued.length) return { more: meta.phase !== 'done' };
    const events = [];
    let bytes = 0;
    for (const item of queued) {
      if (!Number.isSafeInteger(item.seq) || item.seq <= 0 || !['account','message'].includes(item.kind)) throw new Error('invalid-outbox');
      const table = item.kind === 'account' ? 'cosmic_mail_accounts' : 'cosmic_mail_messages';
      const key = item.kind === 'account' ? 'address' : 'id';
      const record = sql.exec(`SELECT * FROM ${table} WHERE ${key}=?`, item.record_key).toArray()[0] || null;
      const event = { seq:item.seq, kind:item.kind, record_key:item.record_key, deleted:!record, payload:record };
      const eventBytes = new TextEncoder().encode(JSON.stringify(event)).length;
      // The existing Mail attachment limit is 3 MiB; one event must still be
      // allowed to progress even if it exceeds the batching target.
      if (events.length && bytes + eventBytes > 3 * 1024 * 1024) break;
      events.push(event); bytes += eventBytes;
    }
    const response = await fetch(config.base + 'rpc/cosmic_mail_backup_apply', {
      method:'POST', headers:{apikey:config.key,'Content-Type':'application/json'},
      body:JSON.stringify({p_source:meta.source_id,p_events:events}), signal:AbortSignal.timeout(30000)
    });
    if (!response.ok) throw new Error('backup-storage-error');
    const last = events[events.length - 1].seq;
    this.state.storage.transactionSync(() => {
      // An owner may start a new replica while this request is in flight.
      // Never acknowledge events in the new epoch using the old epoch's upload.
      const current = sql.exec('SELECT source_id FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
      if (current?.source_id !== meta.source_id) return;
      sql.exec('DELETE FROM cosmic_mail_backup_outbox WHERE seq<=?', last);
      sql.exec('UPDATE cosmic_mail_backup_meta SET last_success=? WHERE id=1', Date.now());
    });
    const pending = sql.exec('SELECT 1 AS pending FROM cosmic_mail_backup_outbox LIMIT 1').toArray().length > 0;
    const nextMeta = sql.exec('SELECT phase FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
    return { more: pending || nextMeta?.phase !== 'done' };
  }

  async alarm() {
    let more = false, failed = false;
    if (mailAutoBackupEnabled(this.env)) {
      try { more = (await this.mailAutoBackupPump()).more || more; }
      catch (_) {
        failed = true;
        console.error('Cosmic Mail backup sync failed; it will retry.');
        try { this.state.storage.sql.exec('UPDATE cosmic_mail_backup_meta SET last_failure=? WHERE id=1', Date.now()); } catch (_) {}
      }
    }
    if (cloudAutoBackupEnabled(this.env)) {
      try { more = (await this.cloudAutoBackupPump()).more || more; }
      catch (_) {
        failed = true;
        console.error('Cosmic Cloud backup sync failed; it will retry.');
        try { this.state.storage.sql.exec('UPDATE cosmic_cloud_backup_meta SET last_failure=? WHERE id=1', Date.now()); } catch (_) {}
      }
    }
    // One shared alarm per object. A sustained backfill is limited to roughly
    // 1,440 invocations per day instead of 4,320; queues remain durable, at the
    // cost of slower catch-up. New work can still schedule an idle alarm promptly.
    if (more || failed) await this.state.storage.setAlarm(Date.now() + (failed ? 5 * 60 * 1000 : 60 * 1000));
  }

  async mailAutoBackupReseed() {
    if (!mailAutoBackupEnabled(this.env)) return this.json({ok:false,error:'backup-disabled'},409);
    try {
      const sourceId = crypto.randomUUID();
      this.state.storage.transactionSync(() => {
        const existing = this.state.storage.sql.exec('SELECT source_id FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
        if (!existing) throw new Error('not-initialized');
        // Keep the outbox and all old Supabase data. The new namespace receives
        // a full scan plus any queued/concurrent changes.
        this.state.storage.sql.exec("UPDATE cosmic_mail_backup_meta SET source_id=?,phase='account',cursor=0,last_success=0,last_failure=0 WHERE id=1", sourceId);
      });
      let scheduled = true;
      try { await this.scheduleMailBackup(1000); } catch { scheduled = false; }
      return this.json({ok:true,sourceId,scheduled});
    } catch { return this.json({ok:false,error:'backup-reseed-failed'},503); }
  }

  async mailAutoBackupStatus() {
    if (!mailAutoBackupEnabled(this.env)) return this.json({ok:true,enabled:false});
    try {
      const meta = this.state.storage.sql.exec('SELECT phase,last_success,last_failure FROM cosmic_mail_backup_meta WHERE id=1').toArray()[0];
      const row = this.state.storage.sql.exec('SELECT COUNT(*) AS pending FROM cosmic_mail_backup_outbox').toArray()[0];
      if (!meta) throw new Error('not-initialized');
      return this.json({ok:true,enabled:true,phase:meta.phase,pending:Number(row.pending),lastSuccess:Number(meta.last_success)||null,lastFailure:Number(meta.last_failure)||null});
    } catch { return this.json({ok:false,error:'backup-status-unavailable'},503); }
  }

  async cosmicMailBackupPage(request) {
    let body;
    try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
    const kind = body?.kind;
    const after = body?.after;
    if (!['account', 'message'].includes(kind) || !Number.isSafeInteger(after) || after < 0) {
      return this.json({ ok: false, error: 'invalid-cursor' }, 400);
    }
    // One message per page bounds memory and upload size even with attachments.
    // Tables are fixed constants, never interpolated from request input.
    const table = kind === 'account' ? 'cosmic_mail_accounts' : 'cosmic_mail_messages';
    const limit = kind === 'account' ? 25 : 1;
    const rows = this.state.storage.sql.exec(
      `SELECT rowid AS backup_rowid, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ?`, after, limit
    ).toArray();
    return this.json({ ok: true, rows });
  }

  normalizeMailAddress(raw) {
    const addr = String(raw || '').trim().toLowerCase();
    if (!addr || addr.length > 160 || !/^[^\s@<>,"']+@[^\s@<>,"']+\.[^\s@<>,"']+$/.test(addr)) return '';
    return addr;
  }

  normalizeMailAddressList(list) {
    const raw = Array.isArray(list) ? list : (typeof list === 'string' ? list.split(/[,;\n]+/) : []);
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      const val = typeof item === 'object' && item ? item.address : item;
      const addr = this.normalizeMailAddress(val);
      if (addr && !seen.has(addr)) {
        seen.add(addr);
        out.push(addr);
      }
      if (out.length >= 25) break;
    }
    return out;
  }

  async verifyCosmicMailMailbox(address, secret, autoCreate = false, displayName = '') {
    const cleanAddr = this.normalizeMailAddress(address);
    const cleanSecret = String(secret || '').trim();
    if (!cleanAddr || cleanSecret.length < 12) return { ok: false, status: 401, error: 'unauthorized' };
    const secretHash = await this.hashSessionToken('cosmic-mail:' + cleanAddr + ':' + cleanSecret);
    const now = Date.now();
    const existing = await this.state.storage.sql.exec(
      'SELECT address, mailbox_secret_hash, display_name FROM cosmic_mail_accounts WHERE address = ?',
      cleanAddr
    ).toArray()[0];
    if (!existing) {
      if (!autoCreate) return { ok: false, status: 401, error: 'mailbox-not-registered' };
      const cleanName = String(displayName || cleanAddr.split('@')[0] || '').trim().slice(0, 80);
      await this.state.storage.sql.exec(
        'INSERT INTO cosmic_mail_accounts (address, mailbox_secret_hash, display_name, owner_username, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)',
        cleanAddr, secretHash, cleanName, '', now, now
      );
      return { ok: true, address: cleanAddr, displayName: cleanName, created: true };
    }
    if (existing.mailbox_secret_hash !== secretHash) {
      return { ok: false, status: 401, error: 'invalid-mailbox-secret' };
    }
    await this.state.storage.sql.exec(
      'UPDATE cosmic_mail_accounts SET last_seen_at = ? WHERE address = ?',
      now, cleanAddr
    );
    return { ok: true, address: cleanAddr, displayName: existing.display_name || '', created: false };
  }

  async cosmicMailRegister(request) {
    let body;
    try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
    const address = this.normalizeMailAddress(body?.address);
    const secret = String(body?.secret || '').trim();
    const displayName = String(body?.displayName || '').trim().slice(0, 80);
    if (!address) return this.json({ ok: false, error: 'invalid-address' }, 400);
    if (secret.length < 12) return this.json({ ok: false, error: 'invalid-secret' }, 400);
    const verified = await this.verifyCosmicMailMailbox(address, secret, true, displayName);
    if (!verified.ok) return this.json({ ok: false, error: verified.error }, verified.status);
    if (displayName && displayName !== verified.displayName) {
      await this.state.storage.sql.exec(
        'UPDATE cosmic_mail_accounts SET display_name = ? WHERE address = ?',
        displayName, address
      );
    }
    return this.json({ ok: true, address: verified.address, registered: true, created: verified.created });
  }

  async cosmicMailDirectory(request) {
    const url = new URL(request.url);
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 64);
    const exact = this.normalizeMailAddress(url.searchParams.get('address') || '');
    if (exact) {
      const row = await this.state.storage.sql.exec(
        'SELECT address, display_name FROM cosmic_mail_accounts WHERE address = ?',
        exact
      ).toArray()[0];
      return this.json({ ok: true, exists: !!row, accounts: row ? [{ address: row.address, displayName: row.display_name || '' }] : [] });
    }
    const rows = q
      ? await this.state.storage.sql.exec(
          'SELECT address, display_name FROM cosmic_mail_accounts WHERE address LIKE ? OR LOWER(display_name) LIKE ? ORDER BY last_seen_at DESC LIMIT 12',
          '%' + q + '%', '%' + q + '%'
        ).toArray()
      : await this.state.storage.sql.exec(
          'SELECT address, display_name FROM cosmic_mail_accounts ORDER BY last_seen_at DESC LIMIT 12'
        ).toArray();
    return this.json({
      ok: true,
      accounts: rows.map((r) => ({ address: r.address, displayName: r.display_name || '' }))
    });
  }

  agentMailSettings() {
    const get = (key) => typeof this.env?.[key] === 'string' ? this.env[key].trim() : '';
    const apiKey = get('AGENTMAIL_API_KEY');
    const rawInbox = get('AGENTMAIL_INBOX');
    const rawUser = get('AGENTMAIL_ALLOWED_COSMIC_USER');
    const rawAddress = get('AGENTMAIL_ALLOWED_MAILBOX');
    return {
      enabled: Boolean(apiKey || rawInbox || rawUser || rawAddress), apiKey,
      inbox: this.normalizeMailAddress(rawInbox),
      username: cosmicUsernameKey(rawUser), mailbox: this.normalizeMailAddress(rawAddress)
    };
  }

  async authorizeAgentMail(request, fromAddress, recipientCount, settings) {
    if (!settings.apiKey || !settings.inbox || !isValidCosmicUsername(settings.username) || !settings.mailbox) return 'agentmail-not-configured';
    const rawUsername = request.headers.get('X-Cosmic-Username') || '';
    let username;
    try { username = cosmicUsernameKey(rawUsername.startsWith('uri:') ? decodeURIComponent(rawUsername.slice(4)) : rawUsername); }
    catch { return 'agentmail-sign-in-required'; }
    const token = /^Bearer (\S{1,512})$/i.exec(request.headers.get('Authorization') || '')?.[1];
    if (!username || !token) return 'agentmail-sign-in-required';
    if (username !== settings.username || fromAddress !== settings.mailbox) return 'agentmail-sender-not-allowed';
    if (!(await this.accountForToken(username, token, request))) return 'agentmail-sign-in-required';
    return recipientCount > 5 ? 'agentmail-recipient-limit' : '';
  }

  reserveAgentMailQuota(recipientCount) {
    const day = new Date().toISOString().slice(0,10);
    const accepted = this.state.storage.sql.exec(
      'INSERT INTO cosmic_mail_agentmail_quota(day,recipients) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET recipients=recipients+excluded.recipients WHERE recipients+excluded.recipients<=20 RETURNING recipients',
      day, recipientCount
    ).toArray()[0];
    if (!accepted) return 'agentmail-daily-limit';
    this.state.storage.sql.exec('DELETE FROM cosmic_mail_agentmail_quota WHERE day < ?', day);
    return '';
  }

  async cosmicMailAgentCheck(request) {
    let body;
    try { body = await request.json(); } catch { return this.json({ok:false,error:'invalid-json'},400); }
    const address = this.normalizeMailAddress(body?.address);
    const secret = request.headers.get('X-Cosmic-Mail-Secret') || '';
    const mailbox = await this.verifyCosmicMailMailbox(address, secret, false);
    if (!mailbox.ok) return this.json({ok:false,error:mailbox.error},mailbox.status);
    const settings = this.agentMailSettings();
    const blocked = await this.authorizeAgentMail(request, mailbox.address, 0, settings);
    if (blocked) return this.json({ok:false,error:blocked},blocked==='agentmail-sign-in-required'?401:blocked==='agentmail-sender-not-allowed'?403:503);
    const route = await this.resolveAgentMailInbox(settings);
    return route.error ? this.json({ok:false,error:route.error},502) : this.json({ok:true,route:route.label});
  }

  async resolveAgentMailInbox(settings) {
    // The provider's documented hosts are fixed here; no user-supplied URL or redirect.
    const hosts = ['https://api.agentmail.to','https://us-east-1.api.agentmail.to','https://us-west-1.api.agentmail.to'];
    const labels = ['primary','US East','US West'];
    const path = '/v0/inboxes/' + encodeURIComponent(settings.inbox);
    const errors = {401:'agentmail-provider-auth',403:'agentmail-inbox-access-denied',404:'agentmail-inbox-not-found',429:'agentmail-provider-limit'};
    const probe = async (host, label) => {
      const endpoint = host + path;
      try {
        const response = await fetch(endpoint, {
          method:'GET',redirect:'manual',signal:AbortSignal.timeout(2800),
          headers:{Authorization:'Bearer ' + settings.apiKey,Accept:'application/json'}
        });
        if (response.ok) {
          const data = await response.json().catch(()=>null);
          if (data && this.normalizeMailAddress(data.inbox_id) === settings.inbox) {
            return data.status === 'deactivated' ? {error:'agentmail-inbox-deactivated'} : {endpoint,label};
          }
          return {error:'agentmail-unexpected-response',transient:true};
        }
        if (response.status>=300&&response.status<400) return {error:'agentmail-unexpected-redirect',transient:true};
        if (errors[response.status]) return {error:errors[response.status]};
        return {error:'agentmail-provider-unavailable',transient:response.status>=500};
      } catch (error) {
        return {error:error?.name==='TimeoutError'?'agentmail-timeout':'agentmail-network-error',transient:true};
      }
    };
    const primary = await probe(hosts[0],labels[0]);
    if (!primary.transient) return primary;
    // GET is read-only. Never try more than one POST for any given send.
    const regional = await Promise.all(hosts.slice(1).map((host,index)=>probe(host,labels[index+1])));
    return regional.find(result=>result.endpoint) || regional.find(result=>!result.transient) || primary;
  }

  async dispatchExternalMail(payload) {
    const { fromAddress, fromName, to, cc, bcc, subject, textBody, htmlBody, attachments } = payload;
    const resendKey = typeof this.env?.RESEND_API_KEY === 'string' ? this.env.RESEND_API_KEY.trim() : '';
    const customRelayUrl = typeof this.env?.COSMIC_SMTP_RELAY_URL === 'string' ? this.env.COSMIC_SMTP_RELAY_URL.trim() : '';
    const customRelayToken = typeof this.env?.COSMIC_SMTP_RELAY_TOKEN === 'string' ? this.env.COSMIC_SMTP_RELAY_TOKEN.trim() : '';
    const mcKey = typeof this.env?.MAILCHANNELS_API_KEY === 'string' ? this.env.MAILCHANNELS_API_KEY.trim() : '';

    const agent = this.agentMailSettings();
    // When AgentMail is selected, never silently fall through to another sender.
    // The hosted inbox is From; the owner-approved mailbox is Reply-To.
    if (agent.enabled) {
      if (!agent.apiKey || !agent.inbox) return { attempted:false, delivered:false, reason:'agentmail-not-configured' };
      const route = await this.resolveAgentMailInbox(agent);
      if (route.error) return { attempted:false, delivered:false, provider:'agentmail', reason:route.error };
      const quota = this.reserveAgentMailQuota(to.length + cc.length + bcc.length);
      if (quota) return { attempted:false, delivered:false, provider:'agentmail', reason:quota };
      const body = { subject: subject || '(no subject)', text: textBody || '', reply_to: fromAddress };
      if (to.length) body.to = to;
      if (htmlBody) body.html = htmlBody;
      if (cc.length) body.cc = cc;
      if (bcc.length) body.bcc = bcc;
      if (attachments.length) body.attachments = attachments.map(a => ({
        filename: a.filename, content_type: a.contentType, content: a.dataBase64
      }));
      try {
        const res = await fetch(route.endpoint + '/messages/send', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
          headers: { Authorization: 'Bearer ' + agent.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && typeof data.message_id === 'string' && data.message_id) {
          return { attempted:true, delivered:true, provider:'agentmail', id:data.message_id };
        }
        const reasons = {400:'agentmail-invalid-message',401:'agentmail-provider-auth',403:'agentmail-provider-rejected',404:'agentmail-inbox-not-found',422:'agentmail-invalid-message',429:'agentmail-provider-limit'};
        return { attempted:true, delivered:false, provider:'agentmail', status:res.status, error:reasons[res.status] || (res.ok?'agentmail-unexpected-response':res.status>=500?'agentmail-provider-unavailable':'agentmail-delivery-unknown'), rejected:Boolean(reasons[res.status]) };
      } catch (error) {
        return { attempted:true, delivered:false, provider:'agentmail', error:error?.name==='TimeoutError'?'agentmail-timeout':'agentmail-network-error' };
      }
    }

    if (resendKey) {
      const senderDomainFrom = typeof this.env?.COSMIC_MAIL_FROM === 'string' && this.env.COSMIC_MAIL_FROM.trim()
        ? this.env.COSMIC_MAIL_FROM.trim()
        : 'Cosmic Mail <onboarding@resend.dev>';
      const resendBody = {
        from: senderDomainFrom,
        reply_to: fromAddress,
        to,
        subject: subject || '(no subject)',
        text: textBody || '',
        html: htmlBody || undefined
      };
      if (cc.length) resendBody.cc = cc;
      if (bcc.length) resendBody.bcc = bcc;
      if (attachments.length) {
        resendBody.attachments = attachments.map((a) => ({ filename: a.filename, content: a.dataBase64 }));
      }
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(resendBody)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) return { attempted: true, delivered: true, provider: 'resend', id: data.id || '' };
        return { attempted: true, delivered: false, provider: 'resend', status: res.status, error: data.message || data.name || 'resend-error' };
      } catch (err) {
        return { attempted: true, delivered: false, provider: 'resend', error: String(err?.message || 'network-error') };
      }
    }

    if (customRelayUrl) {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (customRelayToken) headers.Authorization = 'Bearer ' + customRelayToken;
        const res = await fetch(customRelayUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ from: fromAddress, fromName, replyTo: fromAddress, to, cc, bcc, subject, text: textBody, html: htmlBody, attachments })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) return { attempted: true, delivered: true, provider: 'custom-relay', id: data.id || '' };
        return { attempted: true, delivered: false, provider: 'custom-relay', status: res.status, error: data.error || data.message || 'relay-error' };
      } catch (err) {
        return { attempted: true, delivered: false, provider: 'custom-relay', error: String(err?.message || 'network-error') };
      }
    }

    if (mcKey) {
      const fromEmail = typeof this.env?.COSMIC_MAIL_FROM === 'string' && this.env.COSMIC_MAIL_FROM.includes('@')
        ? this.env.COSMIC_MAIL_FROM.replace(/^.*<([^>]+)>.*$/, '$1').trim()
        : fromAddress;
      const mcBody = {
        personalizations: [{
          to: to.map((email) => ({ email })),
          cc: cc.length ? cc.map((email) => ({ email })) : undefined,
          bcc: bcc.length ? bcc.map((email) => ({ email })) : undefined
        }],
        from: { email: fromEmail, name: fromName || fromAddress },
        reply_to: { email: fromAddress, name: fromName || fromAddress },
        subject: subject || '(no subject)',
        content: [
          { type: 'text/plain', value: textBody || '' },
          ...(htmlBody ? [{ type: 'text/html', value: htmlBody }] : [])
        ]
      };
      try {
        const res = await fetch('https://api.mailchannels.net/tx/v1/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Api-Key': mcKey },
          body: JSON.stringify(mcBody)
        });
        if (res.ok) return { attempted: true, delivered: true, provider: 'mailchannels' };
        const txt = await res.text().catch(() => '');
        return { attempted: true, delivered: false, provider: 'mailchannels', status: res.status, error: txt.slice(0, 180) };
      } catch (err) {
        return { attempted: true, delivered: false, provider: 'mailchannels', error: String(err?.message || 'network-error') };
      }
    }

    return { attempted: false, delivered: false, reason: 'external-relay-not-configured' };
  }

  async cosmicMailSend(request) {
    let body;
    try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
    const fromAddress = this.normalizeMailAddress(body?.from || body?.address);
    const secret = String(request.headers.get('X-Cosmic-Mail-Secret') || body?.secret || '').trim();
    const fromName = String(body?.fromName || '').trim().slice(0, 80);
    const verified = await this.verifyCosmicMailMailbox(fromAddress, secret, true, fromName);
    if (!verified.ok) return this.json({ ok: false, error: verified.error }, verified.status);

    const to = this.normalizeMailAddressList(body?.to);
    const cc = this.normalizeMailAddressList(body?.cc);
    const bcc = this.normalizeMailAddressList(body?.bcc);
    const allRecipients = Array.from(new Set([...to, ...cc, ...bcc]));
    if (!allRecipients.length) return this.json({ ok: false, error: 'missing-recipients' }, 400);

    const subject = String(body?.subject || '(no subject)').trim().slice(0, 300) || '(no subject)';
    const textBody = String(body?.text || '').slice(0, 200000);
    const htmlBody = String(body?.html || '').slice(0, 300000);
    const rawAttachments = Array.isArray(body?.attachments) ? body.attachments.slice(0, 5) : [];
    const attachments = [];
    let totalAttachBytes = 0;
    for (const att of rawAttachments) {
      if (!att || typeof att !== 'object') continue;
      const filename = String(att.filename || 'attachment').replace(/[^\w.\- ()]/g, '_').slice(0, 120) || 'attachment';
      const contentType = String(att.contentType || 'application/octet-stream').slice(0, 100);
      const dataBase64 = String(att.dataBase64 || '');
      if (!dataBase64 || dataBase64.length > 2 * 1024 * 1024) continue;
      totalAttachBytes += dataBase64.length;
      if (totalAttachBytes > 3 * 1024 * 1024) break;
      attachments.push({
        id: 'att-' + crypto.randomUUID(),
        filename,
        contentType,
        size: Number(att.size) || Math.floor(dataBase64.length * 0.75),
        dataBase64
      });
    }

    const baseSubject = subject.replace(/^(?:re|fwd?):\s*/gi, '').trim().toLowerCase() || '(no subject)';
    const threadId = String(body?.threadId || '').trim().slice(0, 120) || ('thr-' + (await this.hashSessionToken(baseSubject)).slice(0, 20));
    const now = Date.now();
    const senderDisplay = fromName || verified.displayName || fromAddress.split('@')[0];

    const internalSet = new Set();
    for (const recip of allRecipients) {
      const exists = await this.state.storage.sql.exec(
        'SELECT address FROM cosmic_mail_accounts WHERE address = ?',
        recip
      ).toArray()[0];
      if (exists) internalSet.add(recip);
    }

    const deliveredInternal = [];
    // Deduplicate across header fields so a recipient is counted once and BCC stays private.
    const externalTo = to.filter(r => !internalSet.has(r));
    const externalCc = cc.filter(r => !internalSet.has(r) && !externalTo.includes(r));
    const externalBcc = bcc.filter(r => !internalSet.has(r) && !externalTo.includes(r) && !externalCc.includes(r));
    const externalRecipients = [...externalTo, ...externalCc, ...externalBcc];
    const hasExternal = externalRecipients.length > 0;

    let externalDelivery = { attempted: false, delivered: false, reason: 'none' };
    if (hasExternal) {
      const settings = this.agentMailSettings();
      const blocked = settings.enabled ? await this.authorizeAgentMail(request, fromAddress, externalRecipients.length, settings) : '';
      externalDelivery = blocked ? {attempted:false,delivered:false,provider:'agentmail',reason:blocked} : await this.dispatchExternalMail({
        fromAddress, fromName: senderDisplay, to:externalTo, cc:externalCc, bcc:externalBcc,
        subject, textBody, htmlBody, attachments
      });
    }

    // Known non-delivery leaves external-only drafts intact. Unknown outcomes
    // retain an unconfirmed Sent entry so users don't blindly send twice.
    if (hasExternal && !internalSet.size && (!externalDelivery.attempted || externalDelivery.rejected)) {
      const error = externalDelivery.reason || externalDelivery.error || 'external-relay-not-configured';
      const codes = {'agentmail-sign-in-required':401,'agentmail-sender-not-allowed':403,'agentmail-recipient-limit':400,'agentmail-daily-limit':429,'agentmail-provider-limit':429};
      return this.json({ok:false,error,externalDelivery},codes[error] || 503);
    }

    const attachmentsJson = JSON.stringify(attachments);
    const toJson = JSON.stringify(to);
    const ccJson = JSON.stringify(cc);
    const extStatusText = hasExternal
      ? (externalDelivery.delivered ? 'accepted-external:' + externalDelivery.provider : (externalDelivery.reason || (externalDelivery.provider==='agentmail' && /^agentmail-[a-z-]+$/.test(externalDelivery.error || '') ? 'external-failed:' + externalDelivery.error : 'external-failed')))
      : 'sent-internal';

    for (const recip of internalSet) {
      const inboxId = 'cm-' + crypto.randomUUID();
      const visibleBcc = recip === fromAddress ? JSON.stringify(bcc) : (bcc.includes(recip) ? JSON.stringify([recip]) : '[]');
      await this.state.storage.sql.exec(
        'INSERT INTO cosmic_mail_messages (id, owner_address, folder, thread_id, from_address, from_name, to_addresses, cc_addresses, bcc_addresses, subject, text_body, html_body, attachments, is_read, is_starred, external_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        inboxId, recip, 'inbox', threadId, fromAddress, senderDisplay, toJson, ccJson, visibleBcc, subject, textBody, htmlBody, attachmentsJson, 0, 0, 'delivered-internal', now
      );
      deliveredInternal.push(recip);
    }

    const sentId = 'cm-' + crypto.randomUUID();
    await this.state.storage.sql.exec(
      'INSERT INTO cosmic_mail_messages (id, owner_address, folder, thread_id, from_address, from_name, to_addresses, cc_addresses, bcc_addresses, subject, text_body, html_body, attachments, is_read, is_starred, external_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      sentId, fromAddress, 'sent', threadId, fromAddress, senderDisplay, toJson, ccJson, JSON.stringify(bcc), subject, textBody, htmlBody, attachmentsJson, 1, 0, extStatusText, now
    );

    return this.json({
      ok: true,
      id: sentId,
      threadId,
      createdAt: now,
      deliveredInternal,
      externalRecipients,
      externalDelivery
    });
  }

  async cosmicMailMessages(request) {
    const url = new URL(request.url);
    const secret = String(request.headers.get('X-Cosmic-Mail-Secret') || '').trim();
    if (request.method === 'GET') {
      const address = this.normalizeMailAddress(url.searchParams.get('address') || '');
      const verified = await this.verifyCosmicMailMailbox(address, secret, false);
      if (!verified.ok) return this.json({ ok: false, error: verified.error }, verified.status);
      const since = Math.max(0, Number(url.searchParams.get('since') || 0) || 0);
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 100) || 100));
      const rows = await this.state.storage.sql.exec(
        'SELECT * FROM cosmic_mail_messages WHERE owner_address = ? AND created_at > ? ORDER BY created_at DESC LIMIT ?',
        verified.address, since, limit
      ).toArray();
      const parseArr = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
      return this.json({
        ok: true,
        address: verified.address,
        messages: rows.map((r) => ({
          id: r.id,
          folder: r.folder,
          threadId: r.thread_id,
          fromAddress: r.from_address,
          fromName: r.from_name || r.from_address,
          toList: parseArr(r.to_addresses),
          ccList: parseArr(r.cc_addresses),
          bccList: parseArr(r.bcc_addresses),
          subject: r.subject,
          text: r.text_body,
          html: r.html_body,
          attachments: parseArr(r.attachments),
          read: Boolean(r.is_read),
          starred: Boolean(r.is_starred),
          externalStatus: r.external_status || '',
          date: new Date(Number(r.created_at) || Date.now()).toISOString(),
          createdAt: Number(r.created_at) || 0,
          cosmicInternal: true
        }))
      });
    }

    let body;
    try { body = await request.json(); } catch { return this.json({ ok: false, error: 'invalid-json' }, 400); }
    const address = this.normalizeMailAddress(body?.address || url.searchParams.get('address') || '');
    const verified = await this.verifyCosmicMailMailbox(address, secret, false);
    if (!verified.ok) return this.json({ ok: false, error: verified.error }, verified.status);
    const ids = Array.isArray(body?.ids) ? body.ids.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 100) : [];

    if (request.method === 'PATCH') {
      if (!ids.length) return this.json({ ok: false, error: 'missing-ids' }, 400);
      const validFolders = new Set(['inbox', 'sent', 'archive', 'trash', 'drafts']);
      for (const id of ids) {
        if (typeof body?.read === 'boolean') {
          await this.state.storage.sql.exec(
            'UPDATE cosmic_mail_messages SET is_read = ? WHERE id = ? AND owner_address = ?',
            body.read ? 1 : 0, id, verified.address
          );
        }
        if (typeof body?.starred === 'boolean') {
          await this.state.storage.sql.exec(
            'UPDATE cosmic_mail_messages SET is_starred = ? WHERE id = ? AND owner_address = ?',
            body.starred ? 1 : 0, id, verified.address
          );
        }
        if (typeof body?.folder === 'string' && validFolders.has(body.folder)) {
          await this.state.storage.sql.exec(
            'UPDATE cosmic_mail_messages SET folder = ? WHERE id = ? AND owner_address = ?',
            body.folder, id, verified.address
          );
        }
      }
      return this.json({ ok: true, updated: ids.length });
    }

    if (request.method === 'DELETE') {
      if (body?.folder === 'trash') {
        await this.state.storage.sql.exec(
          'DELETE FROM cosmic_mail_messages WHERE owner_address = ? AND folder = ?',
          verified.address, 'trash'
        );
        return this.json({ ok: true, cleared: 'trash' });
      }
      if (!ids.length) return this.json({ ok: false, error: 'missing-ids' }, 400);
      for (const id of ids) {
        await this.state.storage.sql.exec(
          'DELETE FROM cosmic_mail_messages WHERE id = ? AND owner_address = ?',
          id, verified.address
        );
      }
      return this.json({ ok: true, deleted: ids.length });
    }

    return this.json({ ok: false, error: 'method-not-allowed' }, 405);
  }
}

const COSMIC_UGS_DEFAULT_REVISION = 'c728ba7fc5d4392a615d0ee3ea79fd11f5f94f43';
const COSMIC_DEPLOYMENT_COMMIT = '__COSMIC_DEPLOYMENT_COMMIT__';
const COSMIC_DEPLOYMENT_TIMESTAMP = '__COSMIC_DEPLOYMENT_TIMESTAMP__';

// Temporarily force the public site to normal mode while maintenance is disabled.
// Flip this back to false when Maintenance Mode should be honored again.
const COSMIC_MAINTENANCE_FORCE_OFF = true;

const COSMIC_DEVELOPER_USERNAME = 'TheDevilAngel';

const ALLOWED_ORIGINS = new Set([
  'https://ultimate-guy.github.io',
  'https://cosmicv2.v75ultimate.workers.dev'
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  const h = new Headers({
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Cosmic-Username, X-Cosmic-Device',
    'Cache-Control': 'no-store'
  });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    h.set('Access-Control-Allow-Origin', origin);
    h.set('Access-Control-Allow-Credentials','true');
    h.set('Vary', 'Origin');
  }
  return h;
}

function cosmicDeviceIdsFromRequest(request) {
  const cookie=String(request?.headers?.get('Cookie')||'');
  const item=cookie.split(';').map(value=>value.trim()).find(value=>value.startsWith('cosmic_device_id='));
  const cookieId=item?item.slice('cosmic_device_id='.length).toLowerCase():'';
  const header=String(request?.headers?.get('X-Cosmic-Device')||'').trim().toLowerCase();
  const ids=[];
  // The current browser header is the primary identity. The HttpOnly cookie is
  // a second durable hint and may be older (for example after a browser profile
  // migrates or localStorage is restored from backup). Keep both so a mismatch
  // cannot make the same browser look like a brand-new device.
  if(/^[a-f0-9]{32}$/.test(header))ids.push(header);
  if(/^[a-f0-9]{32}$/.test(cookieId)&&!ids.includes(cookieId))ids.push(cookieId);
  return ids;
}
function cosmicDeviceIdFromRequest(request) {
  return cosmicDeviceIdsFromRequest(request)[0]||'';
}
function cosmicWithDeviceCookie(response,request) {
  if(!response||request?.method==='OPTIONS'||response.status>=500)return response;
  const ids=cosmicDeviceIdsFromRequest(request);
  const cookie=String(request?.headers?.get('Cookie')||'');
  const item=cookie.split(';').map(value=>value.trim()).find(value=>value.startsWith('cosmic_device_id='));
  const cookieId=item?item.slice('cosmic_device_id='.length).toLowerCase():'';
  const id=ids[0]||crypto.randomUUID().replace(/-/g,'');
  if(cookieId===id)return response;
  const headers=new Headers(response.headers);
  headers.append('Set-Cookie','cosmic_device_id='+id+'; Path=/; Max-Age=63072000; Secure; HttpOnly; SameSite=None');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
function withGameAssetCors(response, request) {
  if (!response || !request) return response;
  const origin = request.headers.get('Origin') || '';
  if (!origin || !(ALLOWED_ORIGINS.has(origin) || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin))) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
function shouldCheckGlobalSiteBan(request,url) {
  const path=String(url?.pathname||'');
  // API handlers check bans inside the operation they perform. A second
  // global lookup before every API call doubles Durable Object traffic.
  if(path.startsWith('/api/'))return false;
  if(request?.method!=='GET'&&request?.method!=='HEAD')return false;
  const accept=String(request?.headers?.get('Accept')||'');
  return path==='/'||path==='/index.html'||request?.mode==='navigate'||accept.toLowerCase().includes('text/html');
}

async function cosmicLookupSiteBan(request,env) {
  try{
    const registry=env?.USERNAME_REGISTRY;
    if(!registry)return {lookupUnavailable:true};
    const headers=new Headers();
    for(const name of ['Cookie','CF-Connecting-IP','X-Cosmic-Device']){const value=request.headers.get(name);if(value)headers.set(name,value);}
    let username=String(new URL(request.url).searchParams.get('username')||'').trim();
    if(!username&&request.method==='POST'){
      try{
        const body=await request.clone().json();
        username=String(body?.username||'').trim();
      }catch(_){}
    }
    const target=new URL('/site-ban-check',request.url);
    if(username)target.searchParams.set('username',username);
    const internal=await registry.get(registry.idFromName('global')).fetch(new Request(target,{method:'GET',headers}));
    if(!internal.ok)return {lookupUnavailable:true,status:internal.status};
    const result=await internal.json();
    if(!result||result.ok!==true)return {lookupUnavailable:true};
    return result.banned?result:null;
  }catch(_){return {lookupUnavailable:true};}
}
function cosmicSiteBanResponse(request,ban,asDocument=false) {
  const reason=String(ban?.reason||'No reason was supplied.').slice(0,500);
  if(!asDocument&&new URL(request.url).pathname.startsWith('/api/'))return jsonResponse(request,{ok:false,error:'site-banned',banned:true,reason,banned_by:ban?.banned_by||'Cosmic moderation'},403);
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const appealMarkup='<section id="appeal"><h2>Request a review</h2><p>This form is available for permanent account bans. Submitting an appeal does not restore access.</p><label>Why should this decision be reviewed?<textarea id="appeal-reason" maxlength="1800" minlength="30" required></textarea></label><button id="appeal-submit" type="button">Submit appeal</button><p id="appeal-status" role="status"></p></section><script>(function(){const button=document.getElementById("appeal-submit"),status=document.getElementById("appeal-status"),key="cosmicCloudAccountV1";button.addEventListener("click",async function(){let account=null;try{account=JSON.parse(localStorage.getItem(key)||"null")}catch(_){}const reason=document.getElementById("appeal-reason").value.trim();if(!account||!account.username||!(account.account_token||account.accountToken)){status.textContent="Sign-in session not found on this device. This form requires the existing account session.";return;}if(reason.length<30){status.textContent="Please provide at least 30 characters.";return;}button.disabled=true;try{const response=await fetch("/api/site-ban-appeals",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"submit",username:account.username,account_token:account.account_token||account.accountToken,reason})});const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error||"Appeal could not be submitted.");status.textContent="Appeal submitted. Access remains restricted until a moderator reviews it.";document.getElementById("appeal-reason").disabled=true;}catch(error){status.textContent=error.message||"Request failed.";button.disabled=false;}});})();</script>';
  const html='<!doctype html><html lang="en" data-notification-scope="blocked"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Cosmic access blocked</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#070912;color:#f5f6ff;font:16px/1.6 system-ui,sans-serif}.card{width:min(560px,100%);padding:30px;border:1px solid #773b57;border-radius:18px;background:#151523;box-shadow:0 24px 90px #000b}small{color:#ff839b;font-weight:800;letter-spacing:.12em}.warning{font-size:64px;line-height:1;margin-bottom:18px;color:#ff839b}h1{font-size:clamp(26px,5vw,36px);line-height:1.15}p{color:#c3c5d7;overflow-wrap:anywhere}</style></head><body><main class="card"><div class="warning" role="img" aria-label="Warning">⚠️</div><small>COSMIC ACCESS RESTRICTED</small><h1>You are banned from Cosmic</h1><p>Access to this account, browser profile, or known network has been permanently blocked.</p><p>Reason: '+escape(reason)+'</p>'+appealMarkup+'</main></body></html>';
  return new Response(html,{status:403,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, no-cache, must-revalidate','X-Robots-Tag':'noindex, nofollow'}});
}
function jsonResponse(request, body, status = 200) {
  const h = corsHeaders(request);
  h.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers: h });
}

async function forwardJsonResponse(request, response) {
  let body;
  try {
    body = await response.json();
  } catch (_) {
    body = { ok: false, error: 'Upstream Durable Object returned invalid JSON.' };
  }
  return jsonResponse(request, body, response.status);
}
async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function base64url(bytes) {
  let s = '';
  for (const byte of bytes) s += String.fromCharCode(byte);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesFromBase64url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const raw = atob(padded);
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

async function createAdminSession(secret, username) {
  const payload = { role: 'developer', username: String(username || ''), exp: Date.now() + 60 * 60 * 1000 };
  const encoded = base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded)));
  return encoded + '.' + base64url(signature);
}

async function verifyAdminSession(request, env) {
  const expected = env.COSMIC_ADMIN_PASSWORD;
  if (typeof expected !== 'string' || !expected) return false;
  let authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) {
    const cookie = request.headers.get('Cookie') || '';
    const match = cookie.match(/(?:^|;\s*)cosmic_admin_session=([^;]+)/);
    if (match) authorization = 'Bearer ' + decodeURIComponent(match[1]);
  }
  if (!authorization.startsWith('Bearer ')) return false;
  const token = authorization.slice(7).trim();
  const dot = token.indexOf('.');
  if (dot < 1) return false;
  const encoded = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  try {
    const payload = JSON.parse(new TextDecoder().decode(bytesFromBase64url(encoded)));
    if (payload.role !== 'developer' || payload.username !== COSMIC_DEVELOPER_USERNAME || Number(payload.exp) < Date.now()) return false;
    const key = await hmacKey(expected);
    return await crypto.subtle.verify('HMAC', key, bytesFromBase64url(signature), new TextEncoder().encode(encoded));
  } catch (_) {
    return false;
  }
}

async function handleAdminSession(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method !== 'POST') return jsonResponse(request, { ok: false }, 405);
  let data;
  try { data = await request.json(); } catch { return jsonResponse(request, { ok: false }, 400); }
  const password = typeof data?.password === 'string' ? data.password : '';
  const username = typeof data?.username === 'string' ? data.username : '';
  const expected = env.COSMIC_ADMIN_PASSWORD;
  if (typeof expected !== 'string' || !expected) return jsonResponse(request, { ok: false, error: 'server-not-configured' }, 500);
  if (cosmicUsernameKey(username) !== cosmicUsernameKey(COSMIC_DEVELOPER_USERNAME)) return jsonResponse(request, { ok: false, error: 'developer-account-required' }, 403);
  if (password !== expected) return jsonResponse(request, { ok: false, error: 'invalid-password' }, 401);
  const token = await createAdminSession(expected, COSMIC_DEVELOPER_USERNAME);
  const response = jsonResponse(request, { ok: true, token });
  response.headers.append('Set-Cookie', 'cosmic_admin_session=' + encodeURIComponent(token) + '; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=None');
  return response;
}


async function handleAdminAuth(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method !== 'POST') return jsonResponse(request, { ok: false }, 405);
  let data;
  try { data = await request.json(); } catch { return jsonResponse(request, { ok: false }, 400); }
  const password = typeof data?.password === 'string' ? data.password : '';
  const expected = env.COSMIC_ADMIN_PASSWORD;
  if (typeof expected !== 'string' || !expected) return jsonResponse(request, { ok: false, error: 'server-not-configured' }, 500);
  return jsonResponse(request, { ok: password === expected });
}

// Entry session: the access code is verified by the Worker (never embedded in
// served HTML) and grants a short-lived HMAC-signed cookie. Any raw HTML,
// script, manifest, service worker, catalog, or game asset is only released to
// requests carrying that cookie; everyone else sees the AP Calculus facade.
const ENTRY_SESSION_COOKIE = 'study_session';
// 30 days: a signed, forged-proof cookie for a returning student, so the
// facade is only ever seen by fresh profiles (bots, crawlers, DevTools scans).
// Real users enter their access code once per device and then go straight in.
const ENTRY_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;
const ENTRY_MAX_ATTEMPTS = 8;
const ENTRY_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const entryAttemptTracker = new Map();

async function createEntrySession(secret) {
  const payload = { v: 2, exp: Date.now() + ENTRY_SESSION_TTL_MS };
  const encoded = base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey('cosmic-entry-session-v2:' + secret);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded)));
  return encoded + '.' + base64url(signature);
}

async function hasValidEntrySession(request, env) {
  // The shared entry code is not a signing secret: anyone who knows it could
  // forge a v1 cookie. Only v2 cookies signed with the owner secret are valid.
  const expected = env.COSMIC_ADMIN_PASSWORD;
  if (typeof expected !== 'string' || !expected) return false;
  const cookie = String(request.headers.get('Cookie') || '');
  const match = cookie.match(new RegExp('(?:^|;\\s*)' + ENTRY_SESSION_COOKIE + '=([^;]+)'));
  if (!match) return false;
  try {
    const token = decodeURIComponent(match[1]).trim();
    const dot = token.indexOf('.');
    if (dot < 1) return false;
    const encoded = token.slice(0, dot);
    const signature = token.slice(dot + 1);
    const payload = JSON.parse(new TextDecoder().decode(bytesFromBase64url(encoded)));
    if (!payload || payload.v !== 2 || !Number.isFinite(payload.exp) || payload.exp < Date.now()) return false;
    const key = await hmacKey('cosmic-entry-session-v2:' + expected);
    return await crypto.subtle.verify('HMAC', key, bytesFromBase64url(signature), new TextEncoder().encode(encoded));
  } catch (_) {
    return false;
  }
}

function entryAttemptKey(request) {
  // Prefer Cloudflare's connecting-IP header over a caller-provided device
  // identifier, which can be changed on every attempt. This is still an
  // isolate-local limiter, not a distributed or abuse-proof rate limit.
  const ip = String(request.headers.get('CF-Connecting-IP') || request.cf?.ip || '').trim();
  const device = cosmicDeviceIdFromRequest(request);
  return (ip ? 'i:' + ip : device ? 'd:' + device : 'i:unknown').slice(0, 96);
}

function entryAttemptBlocked(key) {
  const now = Date.now();
  const record = entryAttemptTracker.get(key);
  if (!record) return false;
  if (now - record.first > ENTRY_ATTEMPT_WINDOW_MS) {
    entryAttemptTracker.delete(key);
    return false;
  }
  return record.count >= ENTRY_MAX_ATTEMPTS;
}

function recordEntryFailure(key) {
  const now = Date.now();
  const record = entryAttemptTracker.get(key);
  if (!record || now - record.first > ENTRY_ATTEMPT_WINDOW_MS) {
    entryAttemptTracker.set(key, { first: now, count: 1 });
  } else {
    record.count += 1;
  }
  if (entryAttemptTracker.size > 20000) {
    for (const [trackedKey, trackedValue] of entryAttemptTracker) {
      if (now - trackedValue.first > ENTRY_ATTEMPT_WINDOW_MS) entryAttemptTracker.delete(trackedKey);
    }
  }
}

function entryAuthFormResponse(status, message, title = 'Sign in', anchor = 'study-signin') {
  // Plain-HTML answer for classic form posts (no JavaScript involved): the
  // browser shows this page directly, themed like the study site.
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in — Calculus Studio</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f1f5f9;font:500 15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f172a;text-align:center;padding:24px}main{max-width:420px}h1{font-size:1.3rem;margin:10px 0 6px}.err{color:#b91c1c;font-size:.95rem;margin:0 0 18px}.mark{font-size:44px;font-family:Georgia,serif;color:#1d4ed8}a{color:#1d4ed8;font-weight:600}</style></head><body><main><div class="mark">∫</div><h1>' + title + '</h1><p class="' + (status>=400?'err':'') + '">' + message + '</p><a href="/#' + anchor + '">Back to the study studio</a></main></body></html>';
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' } });
}

async function handleStudyAccountRequest(request,env) {
  const respond=(status,text)=>entryAuthFormResponse(status,text,'Request an account','study-signup');
  if(request.method!=='POST')return respond(405,'Open the study studio to request an account.');
  const target=new URL(request.url);
  if(request.headers.get('Origin')!==target.origin)return respond(403,'Submit the form directly from the study studio.');
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('Content-Type')||''))return respond(415,'Use the account request form.');
  let params;
  try {
    const reader=request.body.getReader(),decoder=new TextDecoder();
    let bytes=0,text='';
    while(true){
      const {done,value}=await reader.read();if(done)break;
      bytes+=value.byteLength;
      if(bytes>8192){await reader.cancel();return respond(413,'The form was too large.');}
      text+=decoder.decode(value,{stream:true});
    }
    params=new URLSearchParams(text+decoder.decode());
  }catch(_){return respond(400,'Could not read the form. Please try again.');}
  const username=params.get('username')||'',password=params.get('password')||'';
  if(!password||password!==params.get('confirm_password'))return respond(400,'Enter matching passwords.');
  const headers=new Headers(request.headers);
  headers.set('Content-Type','application/json');headers.delete('Content-Length');
  const routed=new Request(target,{method:'POST',headers,body:JSON.stringify({username,password})});
  const result=await forwardRegistryPath(routed,env,'/reserve');
  const data=await result.json().catch(()=>({}));
  if(data.error==='site-banned')return cosmicSiteBanResponse(request,data,true);
  if(result.ok&&data.ok===true&&data.pending===true&&data.request_id){
    return respond(202,'Your account request was sent to the owner. Once it is approved, sign in with the username and password you chose. Browser approval is a separate step.');
  }
  const errors={
    'invalid-username':'Enter a valid username.',
    'invalid-password':'Choose a shorter password.',
    'taken':'That account already exists. Use sign in instead.',
    'username-reserved':'That username is reserved. Choose another name.',
    'request-pending':'There is already a request for that username. Wait for the owner to review it.',
    'signup-blocked':'Account creation for this username is blocked.',
    'rate-limited':'Too many requests. Please wait and try again.'
  };
  return respond(result.ok?502:result.status,Object.hasOwn(errors,data.error)?errors[data.error]:'The request could not be confirmed. Please try again later.');
}

async function handleEntryAuth(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method === 'GET') {
    return jsonResponse(request, { ok: true, authenticated: await hasValidEntrySession(request, env) });
  }
  if (request.method !== 'POST') return jsonResponse(request, { ok: false, error: 'method-not-allowed' }, 405);
  const expected = env.ENTRY_ACCESS_CODE;
  const attemptKey = entryAttemptKey(request);
  // Two client shapes: the facade's classic HTML form (works with JavaScript
  // disabled, in every browser) and the JSON API used by scripts.
  const isFormPost = /application\/x-www-form-urlencoded/i.test(String(request.headers.get('Content-Type') || ''));
  if (typeof expected !== 'string' || !expected) {
    return isFormPost
      ? entryAuthFormResponse(503, 'Access verification is unavailable. Please try again later.')
      : jsonResponse(request, { ok: false, error: 'server-not-configured' }, 500);
  }
  if(isFormPost) {
    const banned=await cosmicLookupSiteBan(request,env);
    if(banned&&!banned.lookupUnavailable)return cosmicSiteBanResponse(request,banned,true);
  }
  if (entryAttemptBlocked(attemptKey)) {
    return isFormPost
      ? entryAuthFormResponse(429, 'Too many attempts. Please wait a few minutes and try again.')
      : jsonResponse(request, { ok: false, error: 'too-many-attempts' }, 429);
  }
  let code = '', adminPassword = '';
  try {
    if (isFormPost) {
      const params = new URLSearchParams(await request.text());
      code = typeof params.get('code') === 'string' ? params.get('code') : '';
      adminPassword = typeof params.get('admin_password') === 'string' ? params.get('admin_password') : '';
    } else {
      const data = await request.json();
      code = typeof data?.code === 'string' ? data.code : '';
      adminPassword = typeof data?.admin_password === 'string' ? data.admin_password : '';
    }
  } catch {
    return isFormPost
      ? entryAuthFormResponse(400, 'Could not read the sign-in form. Please try again.')
      : jsonResponse(request, { ok: false, error: 'invalid-request' }, 400);
  }
  if (code.length !== expected.length || code !== expected) {
    recordEntryFailure(attemptKey);
    return isFormPost
      ? entryAuthFormResponse(401, 'That access code was not recognized.')
      : jsonResponse(request, { ok: false, error: 'invalid-code' }, 401);
  }
  // A signed entry cookie identifies a previously approved browser, not a
  // particular person. An owner password is required before issuing a cookie
  // to a new browser. Old v1 cookies cannot prove owner approval and must be
  // reapproved once; only a v2 cookie can renew without the owner password.
  if (!(await hasValidEntrySession(request, env))) {
    const adminExpected = env.COSMIC_ADMIN_PASSWORD;
    if (typeof adminExpected !== 'string' || !adminExpected) {
      return isFormPost
        ? entryAuthFormResponse(503, 'Owner verification is unavailable. Please try again later.')
        : jsonResponse(request, { ok: false, error: 'owner-verification-unavailable' }, 503);
    }
    if (adminPassword !== adminExpected) {
      recordEntryFailure(attemptKey);
      return isFormPost
        ? entryAuthFormResponse(401, 'This browser needs owner approval. Ask the owner to enter the approval password on the sign-in form.')
        : jsonResponse(request, { ok: false, error: 'invalid-owner-password' }, 401);
    }
  }
  entryAttemptTracker.delete(attemptKey);
  const token = await createEntrySession(env.COSMIC_ADMIN_PASSWORD);
  const cookie = ENTRY_SESSION_COOKIE + '=' + encodeURIComponent(token) +
    '; Path=/; Max-Age=' + Math.floor(ENTRY_SESSION_TTL_MS / 1000) + '; Secure; HttpOnly; SameSite=None';
  if (isFormPost) {
    // Form posts get a 303 back to the site: the cookie is installed by this
    // response and the reload lands on the real content — no client-side
    // JavaScript is needed for the whole sign-in flow.
    const response = new Response(null, { status: 303, statusText: 'See Other', headers: { 'Cache-Control': 'no-store' } });
    response.headers.set('Location', '/');
    response.headers.append('Set-Cookie', cookie);
    return response;
  }
  const response = jsonResponse(request, { ok: true });
  response.headers.append('Set-Cookie', cookie);
  return response;
}

async function handleHubDiagnostics(request, env) {
  const paths = [
    '/pages/lessons/lessons.html',
    '/scripts/cosmic-hub.js',
    '/scripts/cosmic-hub-preflight.js',
    '/scripts/cosmic-hub-repair.js',
    '/pages/lessons/games.json'
  ];
  const result = {};
  for (const path of paths) {
    try {
      const response = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
      const text = await response.text();
      result[path] = {
        status: response.status,
        bytes: text.length,
        lessons_has_hub_loader: path.endsWith('lessons.html')
          ? /(?:\\.\\.\/)+scripts\/cosmic-hub\.js/i.test(text)
          : undefined,
        lessons_has_preflight: path.endsWith('lessons.html')
          ? /(?:\\.\\.\/)+scripts\/cosmic-hub-preflight\.js/i.test(text)
          : undefined,
        lessons_has_repair: path.endsWith('lessons.html')
          ? /(?:\\.\\.\/)+scripts\/cosmic-hub-repair\.js/i.test(text)
          : undefined,
        hub_release: path.endsWith('cosmic-hub.js')
          ? (text.match(/COSMIC_HUB_RELEASE\\s*=\\s*['"]([^'"]+)/i) || [])[1] || null
          : undefined,
        game_entries: path.endsWith('games.json')
          ? (() => { try { const data = JSON.parse(text); return Array.isArray(data) ? data.length : -1; } catch (_) { return -1; } })()
          : undefined
      };
    } catch (error) {
      result[path] = { status: 0, error: error instanceof Error ? error.message : String(error) };
    }
  }
  return jsonResponse(request, { ok: true, assets: result });
}

async function handleDeveloperSysinfo(request, env) {
  if (!(await verifyAdminSession(request, env))) return jsonResponse(request, { ok: false, error: 'unauthorized' }, 401);
  const cf = request.cf || {};
  return jsonResponse(request, {
    ok: true,
    worker: 'cosmicv2',
    edge_region: cf.colo || 'unknown',
    country: cf.country || 'unknown',
    build_timestamp: COSMIC_DEPLOYMENT_TIMESTAMP,
    source_commit: COSMIC_DEPLOYMENT_COMMIT,
    configured: {
      ASSETS: !!env.ASSETS,
      USERNAME_REGISTRY: !!env.USERNAME_REGISTRY,
      COSMIC_ADMIN_PASSWORD: typeof env.COSMIC_ADMIN_PASSWORD === 'string' && !!env.COSMIC_ADMIN_PASSWORD,
      OPENROUTER_API_KEY: typeof env.OPENROUTER_API_KEY === 'string' && !!env.OPENROUTER_API_KEY
    }
  });
}

function handleDeploymentStatus(request, env) {
  return jsonResponse(request, {
    ok: true,
    service: 'cosmicv2',
    source_commit: COSMIC_DEPLOYMENT_COMMIT,
    worker_version_id: env.COSMIC_VERSION_METADATA?.id || null,
    hub_release: 'cosmic-hub-v12',
    service_worker_cache: 'cosmic-shell-v19'
  });
}


// ---- Durable Object request budget guard -----------------------------------
// The Workers free plan caps Durable Object request volume. Every
// authenticated request (including static assets and game iframes) used to
// wake the registry DO just to check maintenance mode, so a single game page
// could burn hundreds of DO requests and exhaust the quota — after which
// every Cloud-backed API (site state, account verification, chat, features)
// failed with 500s and the hub sat on a "Cosmic Cloud is temporarily
// unavailable" screen. These caches collapse each class of DO read into ~1
// request per isolate per TTL, coalesce concurrent callers onto the single
// in-flight fetch, and fail open to safe defaults when the DO is unreachable
// so the site keeps working during an outage instead of hammering it.
const COSMIC_MAINTENANCE_CACHE_TTL_MS = 30000;
let cosmicMaintenanceState = null;
let cosmicMaintenanceInflight = null;
async function cosmicFetchMaintenanceState(env) {
  const now = Date.now();
  if (cosmicMaintenanceState && now - cosmicMaintenanceState.at < COSMIC_MAINTENANCE_CACHE_TTL_MS) return cosmicMaintenanceState;
  if (!cosmicMaintenanceInflight) {
    cosmicMaintenanceInflight = (async () => {
      const value = { at: now, maintenance: false, message: '' };
      try {
        const registry = env.USERNAME_REGISTRY;
        const response = await registry.get(registry.idFromName('global')).fetch(new Request('https://internal/state'));
        const data = response.ok ? await response.json() : {};
        value.maintenance = COSMIC_MAINTENANCE_FORCE_OFF ? false : !!data.maintenance;
        value.message = typeof data.maintenance_message === 'string' ? data.maintenance_message : '';
      } catch (_) {
        // DO unreachable (e.g. free-tier request quota exhausted): fail open —
        // serve as-is instead of flipping the whole site into maintenance mode.
      }
      cosmicMaintenanceState = value;
      return value;
    })();
    cosmicMaintenanceInflight.finally(() => { cosmicMaintenanceInflight = null; });
  }
  return cosmicMaintenanceInflight;
}

async function getMaintenanceMessage(env) {
  const message = (await cosmicFetchMaintenanceState(env)).message;
  return String(message || '').replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
}

async function isMaintenanceMode(env) {
  return (await cosmicFetchMaintenanceState(env)).maintenance;
}

async function forwardRegistryPath(request, env, path, extraHeaders = null) {
  try {
    const url = new URL(request.url);
    const target = new URL(path, request.url);
    target.search = url.search;
    const headers = new Headers(request.headers);
    // Older clients may still send a private identity token in the URL. Do not
    // propagate it to the Durable Object's observable request URL.
    if (path === '/private-identity' && request.method === 'GET') {
      const legacyToken = target.searchParams.get('account_token');
      target.searchParams.delete('account_token');
      if (!headers.has('Authorization') && legacyToken) headers.set('Authorization', 'Bearer ' + legacyToken);
    }
    headers.delete('X-Cosmic-Admin-Verified');
    if (extraHeaders && typeof extraHeaders === 'object') {
      for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, String(v));
    }
    const id = env.USERNAME_REGISTRY.idFromName('global');
    const response = await env.USERNAME_REGISTRY.get(id).fetch(new Request(target, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      duplex: 'half'
    }));
    if(response.status===101&&response.webSocket)return response;
    return forwardJsonResponse(request, response);
  } catch (error) {
    // Always return JSON + correct CORS headers for browser account clients.
    // An uncaught Durable Object exception otherwise looks like a network/CORS
    // failure and the UI cannot distinguish it from an offline connection.
    console.error('Cosmic Durable Object request failed:', {
      path, method: request.method, errorName: String(error?.name || 'Error'),
      errorMessage: String(error?.message || '').slice(0,240)
    });
    return jsonResponse(request, {ok:false,error:'cosmic-cloud-unavailable'},503);
  }
}

async function handleMaintenanceBypass(request, env) {
  const authorization = request.headers.get('Authorization') || '';
  return await verifyAdminSession(new Request(request.url, { headers: { Authorization: authorization } }), env);
}

const COSMIC_SITE_STATE_CACHE_TTL_MS = 10000;
const COSMIC_SITE_STATE_STALE_TTL_MS = 600000;
const COSMIC_SITE_STATE_DEFAULT = { ok: true, version: 4, blacklisted: [], featured: [], maintenance: false, imported: [], announcement: null, maintenance_message: '', global: {} };
let cosmicSiteStateCache = null;
let cosmicSiteStateInflight = null;
async function handleSiteState(request, env) {
  if (request.method !== 'GET') return jsonResponse(request, { ok: false }, 405);
  const now = Date.now();
  if (cosmicSiteStateCache && now - cosmicSiteStateCache.at < COSMIC_SITE_STATE_CACHE_TTL_MS) {
    return jsonResponse(request, cosmicSiteStateCache.body, cosmicSiteStateCache.status);
  }
  if (!cosmicSiteStateInflight) {
    cosmicSiteStateInflight = (async () => {
      let entry = { at: now, status: 200, body: COSMIC_SITE_STATE_DEFAULT };
      const staleOk = () => cosmicSiteStateCache && now - cosmicSiteStateCache.at < COSMIC_SITE_STATE_STALE_TTL_MS;
      try {
        const registry = env.USERNAME_REGISTRY;
        const response = await registry.get(registry.idFromName('global')).fetch(new Request(new URL('/state', request.url), request));
        let body;
        try { body = await response.json(); } catch (_) { body = null; }
        if (response.ok && body && typeof body === 'object') {
          entry = { at: now, status: response.status, body };
        } else if (staleOk()) {
          entry = { at: now, status: cosmicSiteStateCache.status, body: cosmicSiteStateCache.body };
        }
      } catch (_) {
        // DO unreachable (e.g. free-tier request quota exhausted): serve the
        // last known state (≤10 min old) so live notices and countdowns keep
        // working instead of 503ing every client poll.
        if (staleOk()) entry = { at: now, status: cosmicSiteStateCache.status, body: cosmicSiteStateCache.body };
      }
      cosmicSiteStateCache = entry;
      return entry;
    })();
    cosmicSiteStateInflight.finally(() => { cosmicSiteStateInflight = null; });
  }
  const entry = await cosmicSiteStateInflight;
  return jsonResponse(request, entry.body, entry.status);
}

async function handleAdminSiteState(request, env) {
  if (!(await verifyAdminSession(request, env))) return jsonResponse(request, { ok: false, error: 'unauthorized' }, 401);
  const registry = env.USERNAME_REGISTRY;
  const response = await registry.get(registry.idFromName('global')).fetch(
    new Request(new URL('/admin-site-state', request.url), request)
  );
  return forwardJsonResponse(request, response);
}

async function handleAdminAccounts(request, env) {
  if (!(await verifyAdminSession(request, env))) return jsonResponse(request, { ok: false, error: 'unauthorized' }, 401);
  const registry = env.USERNAME_REGISTRY;
  const url = new URL(request.url);
  const id = registry.idFromName('global');
  if (url.pathname === '/api/admin/accounts') {
    const response = await registry.get(id).fetch(new Request(new URL('/list', request.url), request));
    return forwardJsonResponse(request, response);
  }
  if (url.pathname === '/api/admin/account') {
    const username = url.searchParams.get('username') || '';
    const response = await registry.get(id).fetch(new Request(new URL('/detail?username=' + encodeURIComponent(username), request.url), request));
    return forwardJsonResponse(request, response);
  }
  return jsonResponse(request, { ok: false, error: 'not-found' }, 404);
}

const GAME_CATALOG_HISTORY_ASSET='/game-catalog-history.json';
async function handleAdminGameHistory(request,env){
  if(request.method!=='GET')return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
  if(!/^Bearer \S+$/.test(request.headers.get('Authorization')||'')||!(await verifyAdminSession(request,env))){
    return jsonResponse(request,{ok:false,error:'unauthorized'},401);
  }
  try{
    const asset=await env.ASSETS.fetch(new Request(new URL(GAME_CATALOG_HISTORY_ASSET,request.url)));
    const data=asset.ok?await asset.json():null;
    if(data?.schemaVersion!==1||!Array.isArray(data.games))throw new Error('invalid-history');
    // Include owner-imported games that do not come from a Git catalog file.
    // Old imports did not store a date: report unknown instead of guessing.
    const stateResponse=await handleSiteState(request,env);
    const state=await stateResponse.json();
    const imported=(Array.isArray(state.imported)?state.imported:[]).filter(x=>x?.kind==='game').map(x=>({
      name:String(x.name||'Untitled game'),kind:'manual',
      addedAt:Number.isFinite(x.added_at)&&x.added_at>0&&x.added_at<=Date.now()?new Date(x.added_at).toISOString():null,
      commit:null,source:{label:'Manual import · code source not recorded',providerUrl:x.path}
    }));
    const response=jsonResponse(request,{ok:true,games:[...data.games,...imported]});
    response.headers.set('Cache-Control','private, no-store');
    return response;
  }catch(_){return jsonResponse(request,{ok:false,error:'game-history-unavailable'},503);}
}

async function handleAdminGlobal(request, env) {
  if (!(await verifyAdminSession(request, env))) return jsonResponse(request, { ok: false, error: 'unauthorized' }, 401);
  let body;
  try { body = await request.json(); } catch { return jsonResponse(request, { ok: false, error: 'invalid-json' }, 400); }
  const action = typeof body?.action === 'string' ? body.action : '';
  const analyticsActions = new Set(['account','online','recentusers','userstats','activitylog','topgames','recentgames']);
  if (analyticsActions.has(action)) {
    const registry = env.USERNAME_REGISTRY;
    const internal = await registry.get(registry.idFromName('global')).fetch(new Request('https://internal/analytics'));
    return jsonResponse(request, await internal.json(), internal.status);
  }
  if (action === 'gamecount' || action === 'gameinfo') {
    const readAsset = async path => {
      try {
        const response = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
        const data = await response.json();
        return Array.isArray(data) ? data : [];
      } catch (_) { return []; }
    };
    const [games,apps] = await Promise.all([readAsset('/pages/lessons/games.json'),readAsset('/apps/apps.json')]);
    if (action === 'gamecount') return jsonResponse(request,{ok:true,games:games.length,apps:apps.length,total:games.length+apps.length});
    const name = typeof body?.name === 'string' ? body.name.trim().toLowerCase() : '';
    const item = [...games.map(x=>({...x,kind:'game'})),...apps.map(x=>({...x,kind:'app'}))].find(x=>String(x.name||'').toLowerCase()===name);
    const registry = env.USERNAME_REGISTRY;
    const analytics = await registry.get(registry.idFromName('global')).fetch(new Request('https://internal/analytics')).then(r=>r.json());
    const stats = (analytics.top_games||[]).find(x=>String(x.game_name||'').toLowerCase()===name) || null;
    return jsonResponse(request,{ok:true,item:item||null,stats});
  }
  if (action === 'status' || action === 'version' || action === 'deployinfo' || action === 'sysinfo') return handleDeveloperSysinfo(request,env);
  if (action === 'routes') return jsonResponse(request,{ok:true,routes:['/api/site-state','/api/admin/site-state','/api/admin/global','/api/admin/accounts','/api/admin/account','/api/developer/sysinfo','/api/deployment-status','/api/hub-diagnostics','/api/ai']});
  if (action === 'assets') return jsonResponse(request,{ok:true,bindings:{ASSETS:!!env.ASSETS,USERNAME_REGISTRY:!!env.USERNAME_REGISTRY},notes:'Static assets are served through the configured Workers Assets binding.'});
  if (action === 'healthcheck' || action === 'diagnostics') {
    const started=Date.now();
    const checks=[];
    try { const r=await fetch(new URL('/api/deployment-status',request.url),{cache:'no-store'}); checks.push({name:'deployment-status',status:r.status,ok:r.ok}); } catch(e){ checks.push({name:'deployment-status',status:0,ok:false,error:String(e)}); }
    try { const reg=env.USERNAME_REGISTRY; const r=await reg.get(reg.idFromName('global')).fetch(new Request('https://internal/state')); checks.push({name:'username-registry',status:r.status,ok:r.ok}); } catch(e){ checks.push({name:'username-registry',status:0,ok:false,error:String(e)}); }
    return jsonResponse(request,{ok:checks.every(x=>x.ok),duration_ms:Date.now()-started,checks});
  }
  if (action === 'latency') {
    const started=Date.now();
    try { const r=await fetch(new URL('/api/deployment-status',request.url),{cache:'no-store'}); return jsonResponse(request,{ok:r.ok,status:r.status,latency_ms:Date.now()-started}); }
    catch(e){ return jsonResponse(request,{ok:false,latency_ms:Date.now()-started,error:String(e)},502); }
  }
  if (action === 'cacheinfo' || action === 'errors' || action === 'requests') return jsonResponse(request,{ok:true,scope:'local',note: action==='cacheinfo'?'Browser cache data is local to the current device.':'Historical browser request/error logs are not stored by Cosmic; use /toggledebug for live local request/error capture.'});

  // All remaining global mutation commands share the Durable Object-backed site state.
  const registry=env.USERNAME_REGISTRY;
  const forwarded=new Request(new URL('/admin-site-state',request.url),{method:'POST',headers:request.headers,body:JSON.stringify(body)});
  const internal=await registry.get(registry.idFromName('global')).fetch(forwarded);
  return jsonResponse(request, await internal.json(), internal.status);
}

async function handleAI(request, env) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed' }, 405);
  if (typeof env.OPENROUTER_API_KEY !== 'string' || !env.OPENROUTER_API_KEY) return jsonResponse(request, { error: 'AI server is not configured.' }, 500);
  let body;
  try { body = await request.json(); } catch { return jsonResponse(request, { error: 'Invalid JSON request.' }, 400); }
  let isGameCoach=false;
  try {
    isGameCoach=body?.mode==='game_coach';
    if(!isGameCoach){
      const siteBan=await cosmicLookupSiteBan(request,env);
      if(siteBan?.lookupUnavailable)return jsonResponse(request,{error:'moderation-check-unavailable'},503);
      if(siteBan)return cosmicSiteBanResponse(request,siteBan);
    }
    let messages=Array.isArray(body?.messages)?body.messages.slice(0,12):[];
    let outbound;
    if(isGameCoach){
      const username=String(body?.username||''),accountToken=String(body?.account_token||body?.accountToken||'');
      const game=String(body?.game||'').trim().slice(0,120),question=String(body?.question||'').trim().slice(0,1200);
      if(!username||!accountToken||!game||question.length<5)return jsonResponse(request,{error:'invalid-game-coach-request'},400);
      const registry=env?.USERNAME_REGISTRY;
      if(!registry)return jsonResponse(request,{error:'account-service-unavailable'},503);
      const internalBody={action:'ai_coach_authorize',username,account_token:accountToken};
      let internal;
      try{
        internal=await registry.get(registry.idFromName('global')).fetch(
          new Request(new URL('/features',request.url),{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify(internalBody),signal:AbortSignal.timeout(5000)
          })
        );
      }catch(_){
        return jsonResponse(request,{error:'account-service-unavailable'},503);
      }
      const gate=await internal.json().catch(()=>({ok:false,error:'authorization-failed'}));
      if(!internal.ok||!gate.ok)return jsonResponse(request,{error:gate.error||'ai-coach-authorization-failed'},internal.status||401);
      messages=[{role:'user',content:'Game title: '+game+'\nPlayer question: '+question+'\nGive practical, age-appropriate game guidance. Do not claim you can see the game screen, read its private page content, or control the game.'}];
      outbound={model:'openrouter/free',temperature:0.4,max_tokens:900,reasoning:{effort:'low',exclude:true},provider:{allow_fallbacks:true},stream:false,messages};
    }else{
      outbound={...body,messages};
    }
    const system = { role: 'system', content: isGameCoach ? 'You are Cosmic AI Game Coach. Help with game rules, strategy, controls, and puzzle hints using only the game title and the player question supplied. You cannot see the game screen, inspect the game page, or control gameplay. Do not give cheating, exploit, account theft, malware, or real-world dangerous instructions. Keep guidance clear, friendly, and age-appropriate.' : 'You are Cosmic AI, a polished general-purpose AI assistant. Answer directly, naturally, and helpfully. Do not output private chain-of-thought, hidden reasoning, tool-call syntax, fake execution logs, or JSON pretending to be tool output.' };
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.OPENROUTER_API_KEY,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://ultimate-guy.github.io/goated-ai/',
        'X-Title': isGameCoach ? 'Cosmic AI Game Coach' : 'Cosmic AI'
      },
      body: JSON.stringify({ ...outbound, messages: [system, ...messages] }),
      ...(isGameCoach?{signal:AbortSignal.timeout(25000)}:{})
    });
    const raw=await response.text();
    if(!isGameCoach){
      const h=corsHeaders(request);
      h.set('Content-Type',response.headers.get('content-type')||'application/json; charset=utf-8');
      return new Response(raw,{status:response.status,headers:h});
    }
    if(!response.ok){
      if(response.status===429)return jsonResponse(request,{error:'ai-provider-rate-limit',message:'The AI provider is busy. Please try again shortly.'},429);
      return jsonResponse(request,{error:'ai-provider-unavailable',message:'The AI provider could not complete this request.'},502);
    }
    let providerData;
    try{providerData=JSON.parse(raw)}catch(_){return jsonResponse(request,{error:'ai-invalid-provider-response'},502);}
    const providerContent=providerData?.choices?.[0]?.message?.content;
    const answer=typeof providerContent==='string'
      ?providerContent.trim()
      :Array.isArray(providerContent)
        ?providerContent.map(part=>typeof part==='string'?part:(typeof part?.text==='string'?part.text:'')).filter(Boolean).join('\n').trim()
        :'';
    if(!answer)return jsonResponse(request,{error:'ai-empty-response',message:'The AI provider returned an empty answer. Please try again.'},502);
    // Return only the player-facing answer. Some free model routes also include
    // private reasoning fields; those must never be forwarded to the game shell.
    const safeResponse={
      id:providerData.id||'',
      model:providerData.model||'',
      choices:[{index:0,finish_reason:providerData.choices?.[0]?.finish_reason||'stop',message:{role:'assistant',content:answer}}]
    };
    return jsonResponse(request,safeResponse,200);
  } catch (e) {
    if(isGameCoach&&(e?.name==='AbortError'||e?.name==='TimeoutError'))return jsonResponse(request,{error:'ai-provider-timeout',message:'The AI provider took too long to respond. Please try again.'},504);
    if(isGameCoach)return jsonResponse(request,{error:'ai-provider-unavailable',message:'The AI provider could not complete this request.'},502);
    return jsonResponse(request,{error:e instanceof Error ? e.message : 'AI request failed.'},502);
  }
}


const GFILES_REPOS = {
  gfiles: 'Ultimate-Guy/gfiles',
  gfiles2: 'Ultimate-Guy/gfiles2',
  gfiles3: 'Ultimate-Guy/gfiles3',
  gfiles4: 'Ultimate-Guy/gfiles4',
  gfiles5: 'Ultimate-Guy/gfiles5'
};

function rewriteGfilesHtml(html, source, folder) {
  const rootPrefix = '/gfiles/' + encodeURIComponent(source) + '/' + encodeURIComponent(folder) + '/';
  return html.replace(/(["'(])\/(?!\/)/g, '$1' + rootPrefix);
}

function ugsError(message, status = 400) {
  return new Response(message, {status, headers:{'Content-Type':'text/plain; charset=UTF-8','Cache-Control':'no-store'}});
}

function decodeSafeUgsPath(encodedPath, allowedRoot) {
  let parts;
  try { parts = encodedPath.split('/').map(part => decodeURIComponent(part)); }
  catch (_) { return null; }
  if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || part.includes('/') || part.includes('\\'))) return null;
  if (allowedRoot && parts[0] !== allowedRoot) return null;
  return parts;
}

function rewriteUgsTextAsset(text, origin) {
  // Nested jsDelivr URLs must remain direct to avoid turning one launch into
  // dozens or hundreds of billable inbound Worker requests.
  // For legacy raw GitHub UGS URLs, keep text files on this proxy because they
  // can contain more URLs that must be rewritten. Static media/binary assets
  // can go straight to the pinned jsDelivr CDN with no Worker hop.
  return text.replace(
    /https:\/\/raw\.githubusercontent\.com\/Ultimate-Guy\/cosmicgames\/(main|[a-f0-9]{40})\/([^"'()<>\s]+)/gi,
    (original, revision, assetPath) => {
      const pathname = assetPath.split(/[?#]/, 1)[0];
      if (/\.(?:apng|avif|bmp|gif|ico|jpe?g|png|svg|webp|mp3|ogg|wav|m4a|flac|mp4|webm|woff2?|ttf|otf|eot|wasm|unityweb|data|bin|dat|pak|swf|zip)$/i.test(pathname)) {
        return 'https://cdn.jsdelivr.net/gh/Ultimate-Guy/cosmicgames@' + revision + '/' + assetPath;
      }
      return origin + '/ugs-repo/' + revision + '/' + assetPath;
    });
}

function encodeUgsPathPart(value) {
  // jsDelivr needs literal @ in GitHub branch and npm scope/version paths.
  return encodeURIComponent(value).replace(/%40/gi, '@');
}

function looksLikeHtmlDocument(content) {
  let prefix=String(content||'').replace(/^\uFEFF/,'').slice(0,8192).trimStart();
  while(prefix.startsWith('<!--')){
    const end=prefix.indexOf('-->');
    if(end<0)break;
    prefix=prefix.slice(end+3).trimStart();
  }
  return /^(?:<!doctype\s+html\b|<html\b|<head\b|<body\b|<script\b|<canvas\b|<iframe\b|<main\b|<div\b|<meta\b|<title\b|<link\b|<style\b)/i.test(prefix);
}


function injectCosmicPageTools(html, pageUrl) {
  if (!html || /data-notification-scope=["']blocked["']/i.test(html)) return html;
  const url = new URL(pageUrl);
  if (/^\/(?:math|ban|calculus-study)(?:[/.]|$)/i.test(url.pathname)) return html;
  let tag = '';
  if (/^\/(?:pages\/lessons\/[^/]+\/.*|ugs\/.+|ugs-(?:cdn|repo)\/.+|gfiles\/.+)$/i.test(url.pathname) &&
      !html.includes('data-cosmic-game-audio-receiver')) {
    tag += `<script data-cosmic-game-audio-receiver src="${url.origin}/scripts/cosmic-game-audio.js?v=1"></script>`;
  }
  if (!html.includes('data-cosmic-quick-exit')) tag += `<script data-cosmic-quick-exit src="${url.origin}/scripts/cosmic-quick-exit.js?v=2"></script>`;
  if (!html.includes('data-cosmic-site-exit')) tag += `<script defer data-cosmic-site-exit src="${url.origin}/scripts/cosmic-site-exit.js?v=2"></script>`;
  if (!html.includes('data-cosmic-site-music')) tag += `<script defer data-cosmic-site-music src="${url.origin}/scripts/cosmic-music-popup.js?v=4"></script>`;
  if (!tag) return html;
  if (/<head\b[^>]*>/i.test(html)) return html.replace(/<head\b[^>]*>/i,head=>head+'\n'+tag+'\n');
  if (/<html\b[^>]*>/i.test(html)) return html.replace(/<html\b[^>]*>/i,root=>root+'<head>'+tag+'</head>');
  const doctype=html.match(/^\s*<!doctype[^>]*>/i)?.[0] || '';
  return doctype + tag + html.slice(doctype.length);
}

function injectCosmicNotificationToasts(html, pageUrl) {
  if (typeof html !== 'string' || !html || /<html\b[^>]*\bdata-notification-scope=["']blocked["']/i.test(html)) return html;
  const version='cosmic-notification-toasts-v15-public-surfaces';
  const asset='scripts/cosmic-notification-toasts.js';
  let origin;
  try { origin = new URL(pageUrl).origin; } catch (_) { return html; }
  const tag = '<script defer data-cosmic-notification-toasts-loader src="' + origin + '/' + asset + '?v=' + version + '"></script>';
  // Resolve against the requested site, not a game's <base> (including relative
  // bases). Only replace actual external script tags, not inline script strings.
  let found=false;
  const updated=html.replace(/<script\b(?=[^>]*\bsrc\s*=\s*["'][^"']*\bscripts\/cosmic-notification-toasts\.js(?:\?[^"']*)?["'])[^>]*>\s*<\/script\s*>/gi,()=>{
    if(found)return '';
    found=true;return tag;
  });
  if(found)return updated;
  if(/<script\b[^>]*\bdata-cosmic-origin-loader(?:[\s>])/i.test(html))return html;
  if(/<head\b[^>]*>/i.test(html))return html.replace(/<head\b[^>]*>/i,head=>head+'\n'+tag+'\n');
  if(/<html\b[^>]*>/i.test(html))return html.replace(/<html\b[^>]*>/i,root=>root+'<head>'+tag+'</head>');
  const doctype=html.match(/^\s*<!doctype[^>]*>/i)?.[0]||'';
  return doctype+tag+html.slice(doctype.length);
}

const COSMIC_PROXY_WORD_PAIRS = JSON.parse(atob(
  'W1sidW5ibG9ja2luZyIsInVuYi1vY2tpbmciXSxbInVuYmxvY2tlZCIsInVuYi1vY2tlZCJdLFsidW5ibG9jayIsInVuYi1vY2siXSxbImdhbWVwbGF5IiwiZy1tZXBsYXkiXSxbIm1pbmlnYW1lcyIsIm1pbmlnLW1lcyJdLFsibWluaWdhbWUiLCJtaW5pZy1tZSJdLFsicHJveGllcyIsInByLXhpZXMiXSxbInByb3h5aW5nIiwicHIteHlpbmciXSxbInByb3hpZWQiLCJwci14aWVkIl0sWyJwcm94eSIsInByLXh5Il0sWyJhbm9ueW1pemVycyIsImFuLW55bWl6ZXJzIl0sWyJhbm9ueW1pemVyIiwiYW4tbnltaXplciJdLFsiZW11bGF0b3JzIiwiZW0tbGF0b3JzIl0sWyJlbXVsYXRvciIsImVtLWxhdG9yIl0sWyJraWxsaW5ncyIsImtpLWxpbmdzIl0sWyJraWxsaW5nIiwia2ktbGluZyJdLFsia2lsbGVycyIsImtpLWxlcnMiXSxbImtpbGxlciIsImtpLWxlciJdLFsia2lsbGVkIiwia2ktbGVkIl0sWyJraWxscyIsImtpLWxzIl0sWyJraWxsIiwia2ktbCJdLFsiZ2FtZXJzIiwiZy1tZXJzIl0sWyJnYW1lciIsImctbWVyIl0sWyJnYW1pbmciLCJnLW1pbmciXSxbImdhbWVzIiwiZy1tZXMiXSxbImdhbWUiLCJnLW1lIl0sWyJhcmNhZGVzIiwiYXJjLWRlcyJdLFsiYXJjYWRlIiwiYXJjLWRlIl0sWyJzaG9vdGVycyIsInNoLS10ZXJzIl0sWyJzaG9vdGVyIiwic2gtLXRlciJdLFsic25pcGVycyIsInNuLXBlcnMiXSxbInNuaXBlciIsInNuLXBlciJdLFsiYXNzYXNzaW5hdGlvbiIsImFzcy1zc2luYXRpb24iXSxbImFzc2Fzc2lucyIsImFzcy1zc2lucyJdLFsiYXNzYXNzaW4iLCJhc3Mtc3NpbiJdLFsibXVyZGVyZXIiLCJtdS1kZXJlciJdLFsibXVyZGVyIiwibXUtZGVyIl0sWyJzbGF1Z2h0ZXIiLCJzbC11Z2h0ZXIiXSxbImRlYXRobWF0Y2giLCJkLWF0aG1hdGNoIl0sWyJoZWFkc2hvdHMiLCJoLWFkc2hvdHMiXSxbImhlYWRzaG90IiwiaC1hZHNob3QiXSxbIndlYXBvbnMiLCJ3ZS1wb25zIl0sWyJ3ZWFwb24iLCJ3ZS1wb24iXSxbInNob3RndW5zIiwic2gtdGd1bnMiXSxbInNob3RndW4iLCJzaC10Z3VuIl0sWyJyaWZsZXMiLCJyLWZsZXMiXSxbInJpZmxlIiwici1mbGUiXSxbInBpc3RvbHMiLCJwLXN0b2xzIl0sWyJwaXN0b2wiLCJwLXN0b2wiXSxbImd1bnMiLCJnLW5zIl0sWyJndW4iLCJnLW4iXSxbImJsb29keSIsImJsLW9keSJdLFsiYmxvb2QiLCJibC1vZCJdLFsidmlvbGVuY2UiLCJ2aS1sZW5jZSJdLFsidmlvbGVudCIsInZpLWxlbnQiXSxbImdvcmUiLCJnLXJlIl0sWyJjaGVhdGluZyIsImNoLWF0aW5nIl0sWyJjaGVhdHMiLCJjaC1hdHMiXSxbImNoZWF0IiwiY2gtYXQiXSxbImhhY2tlcnMiLCJoLWNrZXJzIl0sWyJoYWNrZXIiLCJoLWNrZXIiXSxbImhhY2tpbmciLCJoLWNraW5nIl0sWyJoYWNrcyIsImgtY2tzIl0sWyJoYWNrIiwiaC1jayJdLFsiZXhwbG9pdHMiLCJleC1sb2l0cyJdLFsiZXhwbG9pdCIsImV4LWxvaXQiXSxbImJ5cGFzc2luZyIsImItcGFzc2luZyJdLFsiYnlwYXNzZWQiLCJiLXBhc3NlZCJdLFsiYnlwYXNzZXMiLCJiLXBhc3NlcyJdLFsiYnlwYXNzIiwiYi1wYXNzIl0sWyJnYW1ibGluZyIsImctbWJsaW5nIl0sWyJjYXNpbm8iLCJjLXNpbm8iXSxbInZwbnMiLCJ2LW5zIl0sWyJ2cG4iLCJ2LW4iXV0='
));
const COSMIC_PROXY_WORD_MAP = new Map(COSMIC_PROXY_WORD_PAIRS);
const COSMIC_PROXY_WORD_PATTERN = new RegExp('\\b(' + COSMIC_PROXY_WORD_PAIRS.map(([w]) => w).join('|') + ')\\b', 'gi');
const COSMIC_PROXY_PROTECTED_TOKEN = /(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+|\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b|\b[\w.-]+\.(?:html?|mjs|cjs|js|json|css|wasm|unityweb|data|pck|swf|zip|mp3|ogg|wav|woff2?|ttf|png|jpg|jpeg|webp|svg)\b)/gi;
function maskCosmicPlainSegment(segment) {
  if (!segment) return segment;
  return segment.replace(COSMIC_PROXY_WORD_PATTERN, (match) => {
    const rep = COSMIC_PROXY_WORD_MAP.get(match.toLowerCase());
    if (!rep) return match;
    if (match === match.toUpperCase()) return rep.toUpperCase();
    if (match[0] === match[0].toUpperCase() && match.slice(1) === match.slice(1).toLowerCase()) {
      return rep[0].toUpperCase() + rep.slice(1).toLowerCase();
    }
    return rep;
  });
}
function maskCosmicHeaderText(value) {
  const input = String(value || '');
  if (!input) return input;
  let out = '';
  let lastIndex = 0;
  COSMIC_PROXY_PROTECTED_TOKEN.lastIndex = 0;
  let match;
  while ((match = COSMIC_PROXY_PROTECTED_TOKEN.exec(input)) !== null) {
    if (match.index > lastIndex) out += maskCosmicPlainSegment(input.slice(lastIndex, match.index));
    out += match[0];
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < input.length) out += maskCosmicPlainSegment(input.slice(lastIndex));
  return out;
}
function maskCosmicHtmlBody(html) {
  const rawBlockRe = /(<(script|style|textarea|pre|code|noscript)\b[^>]*>[\s\S]*?<\/\2\s*>|<[^>]+>)/gi;
  let result = '';
  let last = 0;
  let m;
  while ((m = rawBlockRe.exec(html)) !== null) {
    if (m.index > last) result += maskCosmicHeaderText(html.slice(last, m.index));
    result += m[0];
    last = m.index + m[0].length;
  }
  if (last < html.length) result += maskCosmicHeaderText(html.slice(last));
  return result;
}
function injectCosmicProtections(html, pageUrl) {
  if (typeof html !== 'string' || !html) return html;
  let origin;
  try { origin = new URL(pageUrl).origin; } catch (_) { return html; }
  let out = html.replace(/(<title\b[^>]*>)([\s\S]*?)(<\/title>)/gi, (_, a, inner, b) => a + maskCosmicHeaderText(inner) + b);
  out = out.replace(
    /(<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|og:title|og:description|twitter:title|twitter:description|keywords)["'][^>]*\bcontent\s*=\s*)(["'])([\s\S]*?)(\2)/gi,
    (_, prefix, quote, content) => prefix + quote + maskCosmicHeaderText(content) + quote
  );
  if (out.length <= 524288) {
    out = maskCosmicHtmlBody(out);
  }
  const tags = [];
  if (!/data-calculus-learning/i.test(out) && !/\/scripts\/calculus-learning\.js(?:[?'"]|$)/i.test(out)) {
    tags.push('<script defer data-calculus-learning src="' + origin + '/scripts/calculus-learning.js?v=3"></script>');
  }
  if (!tags.length) return out;
  const bundle = tags.join('\n');
  const head = /<head\b[^>]*>/i;
  if (head.test(out)) return out.replace(head, openHead => openHead + '\n' + bundle + '\n');
  const openHtml = /<html\b[^>]*>/i;
  if (openHtml.test(out)) return out.replace(openHtml, openTag => openTag + '<head>' + bundle + '</head>');
  const firstScriptOrBody = /<(?:script|body)\b/i.exec(out);
  if (firstScriptOrBody) return out.slice(0, firstScriptOrBody.index) + bundle + '\n' + out.slice(firstScriptOrBody.index);
  return out + '\n' + bundle;
}

function injectCosmicShiftLockBridge(html, pageUrl) {
  if (typeof html !== 'string' || !html) return html;
  if (/data-cosmic-shift-lock-bridge/i.test(html) ||
      /\/scripts\/cosmic-shift-lock-bridge\.js(?:[?'"]|$)/i.test(html)) {
    return html;
  }

  let origin;
  try { origin = new URL(pageUrl).origin; }
  catch (_) { return html; }

  const src = origin + '/scripts/cosmic-shift-lock-bridge.js?v=cosmic-shift-lock-bridge-v12';
  const tag = '<script data-cosmic-shift-lock-bridge src="' + src + '"></script>';

  const head = /<head\b[^>]*>/i;
  if (head.test(html)) {
    return html.replace(head, openHead => openHead + '\n' + tag + '\n');
  }

  const openHtml = /<html\b[^>]*>/i;
  if (openHtml.test(html)) {
    return html.replace(openHtml, openTag => openTag + '<head>' + tag + '</head>');
  }

  const firstScriptOrBody = /<(?:script|body)\b/i.exec(html);
  if (firstScriptOrBody) {
    return html.slice(0, firstScriptOrBody.index) + tag + html.slice(firstScriptOrBody.index);
  }

  return html + tag;
}

function injectCosmicAdSuppressor(html, pageUrl) {
  if (typeof html !== 'string' || !html) return html;
  if (/data-cosmic-ad-suppressor-loader/i.test(html) ||
      /\/scripts\/cosmic-ad-suppressor\.js(?:[?'"]|$)/i.test(html)) {
    return html;
  }

  let origin;
  try { origin = new URL(pageUrl).origin; }
  catch (_) { return html; }

  const src = origin + '/scripts/cosmic-ad-suppressor.js?v=cosmic-ad-suppressor-v1';
  const tag = '<script data-cosmic-ad-suppressor-loader src="' + src + '"></script>';

  const head = /<head\b[^>]*>/i;
  if (head.test(html)) {
    return html.replace(head, openHead => openHead + '\n' + tag + '\n');
  }

  const openHtml = /<html\b[^>]*>/i;
  if (openHtml.test(html)) {
    return html.replace(openHtml, openTag => openTag + '<head>' + tag + '</head>');
  }

  // For malformed fragments without an html/head element, place the loader
  // before the first script/body rather than wrapping the game in new markup.
  const firstScriptOrBody = /<(?:script|body)\b/i.exec(html);
  if (firstScriptOrBody) {
    return html.slice(0, firstScriptOrBody.index) + tag + html.slice(firstScriptOrBody.index);
  }
  return html;
}

function ugsProxySourceOrder(htmlPath, cdnUrl, rawUrl) {
  // HTML entry documents are served from the immutable source of truth first.
  // Non-HTML dependencies keep jsDelivr as the fast path.
  return (htmlPath && rawUrl ? [rawUrl, cdnUrl] : [cdnUrl, rawUrl]).filter(Boolean);
}

async function fetchUgsCandidate(url, options, maxAttempts = 2) {
  let response = null;
  let error = null;
  const attempts = Math.max(1, Math.min(3, Number(maxAttempts) || 1));
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      response = await fetch(url, options);
      error = null;
      const transient = [408, 425, 429, 500, 502, 503, 504].includes(Number(response.status));
      if (response.ok || !transient) break;
    } catch (caught) {
      response = null;
      error = caught;
    }
    if (attempt + 1 < attempts) {
      await new Promise(resolve => setTimeout(resolve, 180 * (attempt + 1)));
    }
  }
  return {response, error};
}

// Retry only transient upstream failures using the same revision and filename.
// A real 404/403 must not be masked by an unrelated mirror result.
async function fetchUgsEntry(rawUrl, cdnUrl, options) {
  const primary = await fetchUgsCandidate(rawUrl, options, 1);
  const status = Number(primary.response?.status || 0);
  if (primary.response?.ok || (status && ![408, 425, 429, 500, 502, 503, 504].includes(status))) return primary;
  const fallback = await fetchUgsCandidate(cdnUrl, options, 1);
  if (fallback.response?.ok) {
    const body = await fallback.response.clone().text();
    if (looksLikeHtmlDocument(body) || /^\s*<Module\b/i.test(body)) return fallback;
  }
  return primary.response ? primary : (fallback.response?.ok ? {response:null,error:new Error('Invalid UGS entry from mirror')} : fallback);
}

function rewriteTinyMinersPokiSdk(html, pathname) {
  if (typeof html !== 'string' || !html) return html;
  const isPinnedTinyMiners = /^\/ugs-cdn\/gh\/Ultimate-Guy\/Games-lib@[a-f0-9]{40}\/mine-line\/index\.html$/i.test(String(pathname || ''));
  if (!isPinnedTinyMiners) return html;
  const pokiScript = /<script\b[^>]*\bsrc\s*=\s*["']\.\/poki-sdk\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/i;
  if (!pokiScript.test(html)) return html;
  // Construct's embedded Poki plugin waits for PokiSDK.init(). This scoped
  // compatibility object lets the game runtime initialize without loading
  // the external ad SDK, whose remote dependency currently aborts in-browser.
  const replacement = [
    '<script data-cosmic-poki-compat>',
    '(function(){',
    '  const noop=function(){};',
    '  const noBreak=function(){return Promise.resolve(false);};',
    '  const sdk={',
    '    init:function(){return Promise.resolve();},',
    '    initWithVideoHB:function(){return Promise.resolve(false);},',
    '    gameLoadingStart:noop,gameLoadingFinished:noop,',
    '    gameplayStart:noop,gameplayStop:noop,happyTime:noop,',
    '    commercialBreak:noBreak,rewardedBreak:noBreak,',
    '    displayAd:function(){return Promise.resolve(false);},',
    '    destroyAd:noop,setDebug:noop,customEvent:noop,roundStart:noop,roundEnd:noop,',
    '    getLeaderboard:function(){return Promise.resolve([]);},',
    '    shareableURL:function(){return Promise.resolve(location.href);},',
    '    getURLParam:function(){return "";},',
    '    getLanguage:function(){return (navigator.language||"en").split("-")[0];},',
    '    isAdBlocked:function(){return true;}',
    '  };',
    '  window.PokiSDK=Object.assign(window.PokiSDK||{},sdk);',
    '})();',
    '</script>'
  ].join('\n');
  return html.replace(pokiScript, replacement);
}

function isRivalsGame(parts, prefix) {
  // Check if this is the Rivals game from Ultimate-Guy/rivals
  if (prefix !== '/ugs-cdn/') return false;
  if (!parts || parts.length < 4) return false;
  if (parts[0] !== 'gh') return false;
  if (!/^ultimate-guy$/i.test(String(parts[1] || ''))) return false;
  const rivalsRevision = /^rivals@([a-f0-9]{40})$/i.exec(String(parts[2] || ''));
  return !!rivalsRevision;
}

function isBlumgiRocketSdkPlaceholder(pathname) {
  return /^\/ugs-cdn\/gh\/mcmattyobriore\/BlumgiRocket@1d12cd9f28958a47f09e8e0d281b71ca55859c73\/null\.html$/i.test(pathname);
}

function repairBlumgiRocketRuntime(body, pathname) {
  if (!/^\/ugs-cdn\/gh\/mcmattyobriore\/BlumgiRocket@1d12cd9f28958a47f09e8e0d281b71ca55859c73\/scripts\/main\.js$/i.test(pathname)) return body;
  const marker = 'scriptFolder:"scripts/",workerDependencyScripts:';
  if (body.split(marker).length !== 2) throw new Error('Unexpected Blumgi runtime version');
  // Construct normally derives worker paths from the document pathname. This
  // game keeps its original local URL for saves but loads assets from its base.
  return body.replace(marker, 'baseUrl:document.baseURI,' + marker);
}

async function proxyUgsAsset(request, prefix, upstreamBase, allowedRoot, fallback = null, sourceOverride = null) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(prefix)) return null;
  const parts = decodeSafeUgsPath(url.pathname.slice(prefix.length), allowedRoot);
  if (!parts) return ugsError('Invalid UGS asset path.');

  const isRivals = isRivalsGame(parts, prefix);
  const upstreamParts = sourceOverride?.parts || parts;
  const upstreamUrl = new URL(upstreamBase + upstreamParts.map(encodeUgsPathPart).join('/'));
  upstreamUrl.search = url.search;
  // This pinned Construct package intentionally ships a JSON placeholder with
  // an .html suffix for SDK requests. Do not relax entry-document validation
  // for any other URL, and verify its body below before serving it as JSON.
  const blumgiJsonPlaceholder = isBlumgiRocketSdkPlaceholder(url.pathname);
  const htmlPath = !blumgiJsonPlaceholder && /\.html?(?:-[a-z0-9]+)?$/i.test(url.pathname);
  const tinyMinersEntry = htmlPath && /^\/ugs-cdn\/gh\/Ultimate-Guy\/Games-lib@[a-f0-9]{40}\/mine-line\/index\.html$/i.test(url.pathname);

  let fallbackUrl = null;
  if (fallback) {
    fallbackUrl = new URL(fallback.base + fallback.parts.map(encodeUgsPathPart).join('/'));
    fallbackUrl.search = url.search;
  }

  const sourceUrls = ugsProxySourceOrder(htmlPath, upstreamUrl.href, fallbackUrl?.href || null);
  const fetchOptions = {
    headers: {
      'User-Agent':'Cosmic-UGS-Asset-Proxy/1.0',
      'Accept': htmlPath ? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' : '*/*',
      ...(sourceOverride?.headers || {})
    },
    cf: {cacheTtl:3600, cacheEverything:true}
  };

  let upstream = null;
  let htmlBody = null;
  let invalidHtml = false;
  let lastResponse = null;
  let lastError = null;

  // Try the canonical pinned source for HTML first, then the CDN mirror.
  // For assets, keep jsDelivr first and use the pinned raw source as fallback.
  // Each host gets bounded retries for transient 5xx/network failures.
  for (const sourceUrl of sourceUrls) {
    const candidate = await fetchUgsCandidate(sourceUrl, fetchOptions, 2);
    if (candidate.response) lastResponse = candidate.response;
    if (candidate.error) lastError = candidate.error;

    if (!candidate.response || !candidate.response.ok) continue;

    if (htmlPath) {
      const candidateHtml = await candidate.response.text();
      if (!looksLikeHtmlDocument(candidateHtml)) {
        invalidHtml = true;
        continue;
      }
      upstream = candidate.response;
      htmlBody = candidateHtml;
      break;
    }

    upstream = candidate.response;
    break;
  }

  if (!upstream) {
    if (invalidHtml) {
      return ugsError('Pinned game entry did not return a valid HTML document from either source.', 502);
    }
    // Preserve meaningful upstream HTTP statuses (such as 404) rather than
    // turning every missing asset into a generic proxy error.
    if (lastResponse) upstream = lastResponse;
    else return ugsError('Pinned game source could not be reached (' + String(lastError?.name || 'NetworkError') + ').', 502);
  }

  if (upstream.ok && htmlPath && !looksLikeHtmlDocument(htmlBody)) {
    return ugsError('Pinned game entry did not return a valid HTML document.', 502);
  }
  if (upstream.ok && blumgiJsonPlaceholder) {
    const body = await upstream.text();
    if (body.trim() !== '{}') return ugsError('Unexpected game SDK placeholder.', 502);
    return new Response(body, {status:200,headers:{'Content-Type':'application/json; charset=UTF-8','Cache-Control':'public, max-age=3600'}});
  }

  const headers = new Headers(upstream.headers);
  headers.set('Cache-Control', upstream.ok ? 'public, max-age=3600, s-maxage=86400' : 'no-store');
  headers.delete('Set-Cookie');
  headers.delete('X-Frame-Options');
  headers.delete('Content-Security-Policy');
  headers.delete('Content-Security-Policy-Report-Only');
  // raw.githubusercontent.com labels every text file as text/plain and sends
  // nosniff. The proxy sets the real type below, so nosniff must not survive.
  headers.delete('X-Content-Type-Options');

  const cssAsset = /\.css$/i.test(url.pathname);
  const jsAsset = /\.(?:m?js)$/i.test(url.pathname);
  const wasmAsset = /\.wasm$/i.test(url.pathname);
  if (upstream.ok && cssAsset) {
    // A few jsDelivr responses label real CSS files as text/plain. Browsers
    // reject those stylesheets under strict MIME checking, so normalize by
    // the requested file extension after confirming the upstream was OK.
    headers.set('Content-Type', 'text/css; charset=UTF-8');
  }
  if (upstream.ok && jsAsset) {
    headers.set('Content-Type', 'text/javascript; charset=UTF-8');
  }
  if (upstream.ok && wasmAsset) {
    headers.set('Content-Type', 'application/wasm');
  }
  const contentType = headers.get('Content-Type') || '';
  const shouldTransformText = upstream.ok && (
    htmlPath ||
    (!sourceOverride?.streamNonHtmlText && /(?:text\/|javascript|ecmascript|json|xml)/i.test(contentType))
  );
  if (shouldTransformText) {
    let body = rewriteUgsTextAsset(htmlPath ? htmlBody : await upstream.text(), url.origin);
    if (jsAsset) {
      try { body = repairBlumgiRocketRuntime(body, url.pathname); }
      catch (_) { return ugsError('Unexpected Blumgi runtime version.', 502); }
    }
    if (htmlPath) {
      body = rewriteTinyMinersPokiSdk(body, url.pathname);
      // Only inject shift-lock bridge for Rivals game
      if (isRivals) {
        body = injectCosmicProtections(injectCosmicNotificationToasts(injectCosmicAdSuppressor(injectCosmicShiftLockBridge(body, url.href), url.href), url.href), url.href);
      } else {
        body = injectCosmicProtections(injectCosmicNotificationToasts(injectCosmicAdSuppressor(body, url.href), url.href), url.href);
      }
      body = injectCosmicPageTools(body, url.href);
      headers.set('Content-Type', 'text/html; charset=UTF-8');
      // Sources imported with a full commit SHA are immutable. Let browsers
      // reuse the transformed document for an hour; keep mutable "main" pages short-lived.
      const pinnedSourceHtml = /@(?:[a-f0-9]{40})(?:\/|$)/i.test(url.pathname);
      headers.set('Cache-Control', tinyMinersEntry
        ? 'no-store'
        : pinnedSourceHtml
          ? 'public, max-age=3600, s-maxage=86400'
          : 'public, max-age=60, s-maxage=300');
    }
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.delete('ETag');
    headers.delete('Content-MD5');
    return new Response(body, {status:upstream.status,statusText:upstream.statusText,headers});
  }
  return new Response(upstream.body, {status:upstream.status,statusText:upstream.statusText,headers});
}

function isExcludedUgsCatalogSource(parts) {
  return Array.isArray(parts) && parts.length >= 4 &&
    String(parts[0]).toLowerCase()==='gh' &&
    String(parts[1]).toLowerCase()==='ultimate-guy' &&
    /^cosmicgames2@[a-f0-9]{40}$/i.test(String(parts[2])) &&
    String(parts[3]).toLowerCase()==='866.html';
}

let COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE = null;
let COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT = 0;

async function loadStableGameSourceManifest(env, requestUrl) {
  const now = Date.now();
  // Refresh periodically even if a Worker isolate survives a static-only deploy.
  if (COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE &&
      now - COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT < 15000) {
    return COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE;
  }
  const empty = {schemaVersion:2,paths:{},repositories:{},fileAliases:[]};
  try {
    if (!env?.ASSETS?.fetch) {
      COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE = empty;
      COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT = now;
      return empty;
    }
    const manifestUrl = new URL('/pages/lessons/game-stable-launch-paths.json', requestUrl);
    const response = await env.ASSETS.fetch(new Request(manifestUrl.href, {
      method:'GET',
      headers:{'Accept':'application/json','Cache-Control':'no-cache'}
    }));
    if (!response.ok) {
      COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE = empty;
      COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT = now;
      return empty;
    }
    const value = await response.json();
    if (!value || value.schemaVersion !== 2 ||
        !value.repositories || typeof value.repositories !== 'object' ||
        !Array.isArray(value.fileAliases)) {
      COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE = empty;
      COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT = now;
      return empty;
    }
    COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE = value;
    COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT = now;
    return value;
  } catch (_) {
    COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE = empty;
    COSMIC_STABLE_GAME_SOURCE_MANIFEST_CACHE_AT = now;
    return empty;
  }
}

function resolveStableGameSource(parts, manifest) {
  if (!Array.isArray(parts) || parts.length < 4 || parts[0] !== 'gh') return null;
  const owner = String(parts[1] || '');
  const repositoryRef = /^([A-Za-z0-9_.-]+)@([a-f0-9]{40})$/i.exec(String(parts[2] || ''));
  if (!/^[A-Za-z0-9_.-]{1,39}$/.test(owner) || !repositoryRef) return null;
  const repository = repositoryRef[1];
  const repoKey = (owner + '/' + repository).toLowerCase();
  const configured = manifest?.repositories?.[repoKey];
  const revision = String(configured?.revision || '');
  if (!/^[a-f0-9]{40}$/i.test(revision)) return null;

  let relativePath = parts.slice(3).join('/');
  for (const alias of manifest.fileAliases || []) {
    if (!alias || String(alias.repoKey || '').toLowerCase() !== repoKey) continue;
    const fromEntry = String(alias.fromEntry || '');
    const toEntry = String(alias.toEntry || '');
    if (!fromEntry || !toEntry) continue;
    if (relativePath === fromEntry) {
      relativePath = toEntry;
      continue;
    }
    const fromDirectory = String(alias.fromDirectory || '');
    const toDirectory = String(alias.toDirectory || '');
    if (fromDirectory && relativePath.startsWith(fromDirectory + '/')) {
      relativePath = toDirectory
        ? toDirectory + relativePath.slice(fromDirectory.length)
        : relativePath.slice(fromDirectory.length + 1);
    }
  }
  const safeParts = relativePath.split('/');
  if (!relativePath || safeParts.some(part => !part || part === '.' || part === '..')) return null;
  return {owner,repository,revision:revision.toLowerCase(),relativePath};
}

async function serveUgsCdn(request, env) {
  const prefix='/ugs-cdn/',url=new URL(request.url);
  if(!url.pathname.startsWith(prefix))return null;
  const parts=decodeSafeUgsPath(url.pathname.slice(prefix.length),null);
  if(isExcludedUgsCatalogSource(parts))return ugsError('This catalog entry is unavailable.',404);
  if(!parts)return ugsError('Invalid UGS asset path.');

  const manifest = await loadStableGameSourceManifest(env, url.href);
  const stable = resolveStableGameSource(parts, manifest);
  let effectiveParts = parts;
  let effectiveRequest = request;
  if (stable) {
    effectiveParts = [
      'gh',
      stable.owner,
      stable.repository + '@' + stable.revision,
      ...stable.relativePath.split('/')
    ];
    const rewrittenUrl = new URL(url.href);
    rewrittenUrl.pathname = prefix + effectiveParts.map(encodeUgsPathPart).join('/');
    effectiveRequest = new Request(rewrittenUrl.href, request);
  }

  let fallback=null;
  // Only accept a raw-GitHub fallback when the CDN path has owner/repo plus
  // an immutable 40-character Git SHA. Mutable branches never get this route.
  if(effectiveParts[0]==='gh'&&effectiveParts.length>=4){
    const owner=effectiveParts[1],match=/^([A-Za-z0-9_.-]+)@([a-f0-9]{40})$/i.exec(effectiveParts[2]);
    if(/^[A-Za-z0-9_.-]{1,39}$/.test(owner)&&match){
      fallback={base:'https://raw.githubusercontent.com/'+owner+'/'+match[1]+'/'+match[2]+'/',parts:effectiveParts.slice(3)};
    }
  }
  const isGamesLibBasketRandom =
    effectiveParts[0] === 'gh' &&
    String(effectiveParts[1] || '').toLowerCase() === 'ultimate-guy' &&
    /^games-lib@[a-f0-9]{40}$/i.test(String(effectiveParts[2] || '')) &&
    effectiveParts.slice(3).join('/') === 'basket-random/index.html';

  const rivalsRevision = /^rivals@([a-f0-9]{40})$/i.exec(String(effectiveParts[2] || ''));
  const isRivalsRepo = effectiveParts[0] === 'gh' &&
    /^ultimate-guy$/i.test(String(effectiveParts[1] || '')) &&
    rivalsRevision;
  const antimatterRevision = /^antimatterdimensions@([a-f0-9]{40})$/i.exec(String(effectiveParts[2] || ''));
  const isAntimatterRepo = effectiveParts[0] === 'gh' &&
    /^ultimate-guy$/i.test(String(effectiveParts[1] || '')) &&
    antimatterRevision;
  let response;
  if (isRivalsRepo) {
    // Only the game document tree is reachable. The rest of the private
    // repository (workflows, scripts, history) is never exposed. The game
    // build lives in Rivals/; site/ is the legacy alias for old launch URLs.
    if (!/^(?:site|Rivals)\//i.test(effectiveParts.slice(3).join('/'))) {
      return ugsError('This catalog entry is unavailable.', 404);
    }
    const token = typeof env?.RIVALS_READ_TOKEN === 'string' ? env.RIVALS_READ_TOKEN.trim() : '';
    if (token) {
      response = await proxyUgsAsset(
        effectiveRequest,
        prefix,
        'https://raw.githubusercontent.com/Ultimate-Guy/rivals/' + rivalsRevision[1] + '/',
        null,
        null,
        {
          parts: effectiveParts.slice(3),
          headers: {Authorization: 'Bearer ' + token}
        }
      );
    } else {
      // Without a read token the repository must be public for the CDN and
      // raw-GitHub fallback to resolve the pinned files.
      response = await proxyUgsAsset(effectiveRequest, prefix, 'https://cdn.jsdelivr.net/', null, fallback);
    }
  } else if (isAntimatterRepo) {
    // Built Antimatter Dimensions bundle (js/app.js is ~27 MB, above jsDelivr's
    // per-file limit). Proxy directly from the pinned gh-pages commit and
    // stream non-HTML assets without buffering.
    response = await proxyUgsAsset(
      effectiveRequest,
      prefix,
      'https://raw.githubusercontent.com/Ultimate-Guy/AntimatterDimensions/' + antimatterRevision[1] + '/',
      null,
      null,
      {
        parts: effectiveParts.slice(3),
        streamNonHtmlText: true
      }
    );
  } else {
    response = await proxyUgsAsset(effectiveRequest,prefix,'https://cdn.jsdelivr.net/',null,fallback);
  }
  if (isGamesLibBasketRandom && response?.ok) {
    const html = await response.text();
    const cleaned = html.replace(/<script\b(?=[^>]*\bsrc=["']\.\.\/sitelock\.js["'])[^>]*>\s*<\/script>/gi, '');
    if (cleaned !== html) {
      const headers = new Headers(response.headers);
      headers.delete('Content-Length');
      headers.delete('Content-Encoding');
      headers.delete('ETag');
      headers.delete('Content-MD5');
      response = new Response(cleaned, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    }
  }
  if (!stable || !response) {
    // An exact, non-aliased Git commit is immutable. Allow the browser to
    // reuse successful public binary assets for one day, avoiding repeat
    // Worker requests. Exclude private Rivals, query-dependent resources,
    // and transformed text. Do not put gated responses in a shared edge cache.
    if (!stable && response?.status === 200 && !isRivalsRepo && !url.search &&
        effectiveParts[0] === 'gh' && /^[A-Za-z0-9_.-]+@[a-f0-9]{40}$/i.test(effectiveParts[2] || '') &&
        /\.(?:png|jpe?g|gif|webp|avif|mp3|ogg|wav|mp4|webm|woff2?|ttf|wasm|unityweb|data|bin|dat|pak)$/i.test(url.pathname)) {
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'private, max-age=86400, immutable');
      headers.set('CDN-Cache-Control', 'no-store');
      return new Response(response.body, {status:response.status,statusText:response.statusText,headers});
    }
    return response;
  }

  // The URL is intentionally stable so games that key local saves by pathname
  // keep their original identity. Do not let a browser cache the old revision
  // behind that same URL; the immutable upstream URL is still edge-cacheable.
  const headers = new Headers(response.headers);
  headers.set('Cache-Control','no-store, no-cache, must-revalidate');
  headers.set('CDN-Cache-Control','no-store');
  headers.set('X-Cosmic-Pack-Source-Revision',stable.revision);
  headers.set('Pragma','no-cache');
  headers.set('Expires','0');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

async function serveUgsRepoAsset(request) {
  const url = new URL(request.url);
  const prefix = '/ugs-repo/';
  if (!url.pathname.startsWith(prefix)) return null;
  const parts = decodeSafeUgsPath(url.pathname.slice(prefix.length));
  if (!parts || parts.length < 2) return ugsError('Invalid UGS repository asset path.');
  const revision = parts[0] === 'main' || /^[a-f0-9]{40}$/i.test(parts[0]) ? parts.shift() : 'main';
  if (parts[0] !== 'UGS-Files') return ugsError('UGS repository paths must stay inside UGS-Files.');
  const normalizedUrl = new URL(url.href);
  normalizedUrl.pathname = prefix + parts.map(encodeUgsPathPart).join('/');
  return proxyUgsAsset(new Request(normalizedUrl.href, request), prefix,
    'https://raw.githubusercontent.com/Ultimate-Guy/cosmicgames/' + revision + '/', null);
}

async function serveUgs(request, env) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/ugs\/(.+)$/);
  if (!match) return null;
  const parts = decodeSafeUgsPath(match[1]);
  if (!parts || parts.length !== 1) return ugsError('Invalid UGS path.');
  const requestedRef = url.searchParams.get('ref') || 'main';
  let revision = '';
  if (requestedRef === 'active') {
    try {
      const registry = env?.USERNAME_REGISTRY;
      const response = registry ? await registry.get(registry.idFromName('global')).fetch(new Request('https://internal/active-ugs-revision')) : null;
      const data = response?.ok ? await response.json() : null;
      revision = /^[a-f0-9]{40}$/i.test(String(data?.revision||'')) ? String(data.revision) : COSMIC_UGS_DEFAULT_REVISION;
    } catch (_) { revision = COSMIC_UGS_DEFAULT_REVISION; }
  } else if (requestedRef === 'main') {
    revision = 'main';
  } else if (/^[a-f0-9]{40}$/i.test(requestedRef)) {
    revision = requestedRef;
  }
  if (!revision) return ugsError('Invalid UGS revision. Use active, main, or a full 40-character commit SHA.');
  const upstreamUrl = new URL('https://raw.githubusercontent.com/Ultimate-Guy/cosmicgames/' + revision + '/UGS-Files/' + encodeURIComponent(parts[0]));
  const cdnUrl = 'https://cdn.jsdelivr.net/gh/Ultimate-Guy/cosmicgames@' + revision + '/UGS-Files/' + encodeUgsPathPart(parts[0]);
  const candidate = await fetchUgsEntry(upstreamUrl.href, cdnUrl, {
    headers: {'User-Agent':'Cosmic-UGS-Runtime','Accept':'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'},
    cf: {cacheTtl:3600,cacheEverything:true}
  });
  const upstream = candidate.response;
  if (!upstream) return ugsError('UGS game source could not be reached.', 502);
  if (!upstream.ok) return ugsError('UGS game source unavailable.', upstream.status);

  const headers = new Headers(upstream.headers);
  headers.set('Cache-Control','public, max-age=3600, s-maxage=86400');
  headers.set('Content-Type','text/html; charset=UTF-8');
  headers.delete('Set-Cookie');
  headers.delete('X-Frame-Options');
  headers.delete('Content-Security-Policy');
  headers.delete('Content-Security-Policy-Report-Only');

  let html = await upstream.text();

  // Thief Puzzle's upstream file is malformed: it starts with head content,
  // loads its interface before a real body exists, and ends with an empty
  // <body>. Normalize only this known file on the Worker response.
  if (parts[0].toLowerCase() === 'thiefpuzzle.html') {
    html = '<!doctype html><html lang="en"><head>' + html;
    html = html.replace(
      /<script\s+src=["']gameSnacks-game-interface\.js["'][^>]*>/i,
      tag => '</head><body>' + tag
    );
    html = html.replace(
      /alert\(["']The Menu\/Back Buttons Do Not Work and The Game Does Not Save as of now - Greeni["']\);/i,
      () => "console.info('Thief Puzzle upstream note: menu/back and save may be unavailable.');"
    );
    html = html.replace(/<body>\s*$/i, '');
    html += '</body></html>';
  }

  // Some UGS catalog entries are Google Gadget XML modules containing the
  // actual HTML inside CDATA (or nested inside a <Module> wrapper). Serving
  // the wrapper as text/html produces a blank iframe instead of the game.
  if (/^\s*<Module\b/i.test(html)) {
    const cdata = html.match(/<!\[CDATA\[([\s\S]*?)\]\]>/i);
    if (cdata) {
      html = cdata[1];
    } else {
      const htmlStart = html.search(/<!doctype\s+html|<html\b/i);
      const htmlEnd = html.toLowerCase().lastIndexOf('</html>');
      if (htmlStart >= 0 && htmlEnd > htmlStart) {
        html = html.slice(htmlStart, htmlEnd + 7);
      }
    }
  }

  // Deadplate's RPG Maker/Pixi browser bundle expects a small subset of
  // Node's process global. Provide a browser-safe shim before its game scripts
  // execute; this is scoped to this one upstream entry.
  if(parts[0].toLowerCase()==='cldeadplate.html'&&!/data-cosmic-deadplate-process-shim/i.test(html)){
    const shim='<script data-cosmic-deadplate-process-shim>(function(g){if(!g.process){g.process={browser:true,env:{NODE_ENV:"production"},versions:{},version:"",nextTick:function(callback){return Promise.resolve().then(callback)},cwd:function(){return "/"},umask:function(){return 0}};}})(globalThis);</script>';
    html=html.replace(/<body\b[^>]*>/i,match=>match+'\n'+shim);
  }

  // Deadplate's source repo is far larger than jsDelivr's supported package size.
  // Keep its own files on a narrow same-origin Worker route instead of its CDN base.
  if(parts[0].toLowerCase()==='cldeadplate.html'){
    html=html.replace(
      /https:\/\/cdn\.jsdelivr\.net\/gh\/bubblfan\/web-port@main\/dead-plate\//gi,
      url.origin+'/deadplate-assets/'
    );
    // The upstream Pixi bundle contains a third-party obfuscated redirect and
    // fetch, inserted into the library. Serve the reviewed, pinned copy with
    // that one insertion removed; don't modify unrelated games or scripts.
    html=html.replace(/(src\s*=\s*["'])js\/libs\/pixi\.js(["'])/i,
      (_,open,close)=>open+url.origin+'/assets/deadplate/pixi.js'+close);
    // This upstream plugin is RGSS3 Ruby, despite its .js extension, and
    // cannot run in the browser. Exclude that one invalid plugin before main
    // loads; the engine's audio system is otherwise unchanged.
    const disableRuby='<script data-cosmic-deadplate-ruby-filter>if(Array.isArray(window.$plugins)){window.$plugins=window.$plugins.filter(function(p){return !p||p.name!=="volume setting"});console.warn("Deadplate: incompatible Ruby volume plugin disabled.");}</script>';
    html=html.replace(/(<script\b[^>]*\bsrc\s*=\s*["']js\/main\.js["'][^>]*>)/i,disableRuby+'$1');
  }

  // Keep the original upstream base URL. Rewriting all nested CDN assets
  // through the Worker changed package paths and broke games that worked
  // when loaded directly from jsDelivr.
  if (revision !== 'main') {
    html = html.replace(/(cdn\.jsdelivr\.net\/gh\/Ultimate-Guy\/cosmicgames)@main\//gi, '$1@' + revision + '/');
  }
  if (!/<base\b/i.test(html) && /<head\b/i.test(html)) {
    const base = '<base href="' + url.origin + '/ugs-repo/' + revision + '/UGS-Files/">';
    html = html.replace(/<head\b[^>]*>/i, match => match + base);
  }

  // Route UGS HTML dependencies through the same Worker so CDN fetch failures
  // do not leave the iframe blank. This rewrites only upstream asset URLs;
  // each asset proxy still fetches the original upstream resource.
  html = rewriteUgsTextAsset(html, url.origin);
  // UGS games from cosmicgames repo don't use shift-lock bridge (that's only for Rivals)
  html = injectCosmicProtections(injectCosmicNotificationToasts(injectCosmicAdSuppressor(html, url.href), url.href), url.href);
  html = injectCosmicPageTools(html, url.href);
  headers.set('Cache-Control', 'public, max-age=60, s-maxage=300');
  return new Response(html, {status:upstream.status,headers});
}


async function serveDeadplateAsset(request) {
  const url = new URL(request.url);
  const prefix = '/deadplate-assets/';
  if (!url.pathname.startsWith(prefix)) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed.', {
      status: 405,
      headers: {'Allow':'GET, HEAD','Cache-Control':'no-store'}
    });
  }

  // This endpoint is deliberately pinned to one public repository subfolder.
  // decodeSafeUgsPath rejects traversal, encoded slashes, and backslashes.
  const parts = decodeSafeUgsPath(url.pathname.slice(prefix.length));
  if (!parts || !parts.length) return ugsError('Invalid Deadplate asset path.');

  const upstreamUrl = new URL(
    'https://raw.githubusercontent.com/bubblfan/web-port/a8bea5fd11f88e5a9192857f434e299c40efe7e6/dead-plate/' +
    parts.map(encodeUgsPathPart).join('/')
  );
  upstreamUrl.search = url.search;
  const upstream = await fetch(upstreamUrl.href, {
    method: request.method,
    headers: {'User-Agent':'Cosmic-Deadplate-Asset-Proxy/1.0','Accept':'*/*'},
    cf: {cacheTtl:3600,cacheEverything:true}
  });

  if (!upstream.ok) {
    return new Response('Deadplate asset not found.', {
      status:upstream.status,
      headers:{'Content-Type':'text/plain; charset=UTF-8','Cache-Control':'no-store'}
    });
  }

  const headers = new Headers(upstream.headers);
  const extension = String(parts[parts.length - 1].split('.').pop() || '').toLowerCase();
  const mimeTypes = {
    js:'text/javascript; charset=UTF-8',
    mjs:'text/javascript; charset=UTF-8',
    css:'text/css; charset=UTF-8',
    json:'application/json; charset=UTF-8',
    html:'text/html; charset=UTF-8',
    htm:'text/html; charset=UTF-8',
    xml:'application/xml; charset=UTF-8',
    svg:'image/svg+xml',
    png:'image/png',
    jpg:'image/jpeg',
    jpeg:'image/jpeg',
    gif:'image/gif',
    webp:'image/webp',
    ico:'image/x-icon',
    woff:'font/woff',
    woff2:'font/woff2',
    ttf:'font/ttf',
    otf:'font/otf',
    mp3:'audio/mpeg',
    ogg:'audio/ogg',
    wav:'audio/wav',
    m4a:'audio/mp4',
    mp4:'video/mp4',
    webm:'video/webm',
    wasm:'application/wasm'
  };
  if (mimeTypes[extension]) headers.set('Content-Type', mimeTypes[extension]);
  headers.set('Cache-Control','public, max-age=3600, s-maxage=86400');
  headers.delete('Set-Cookie');
  headers.delete('X-Frame-Options');
  headers.delete('Content-Security-Policy');
  headers.delete('Content-Security-Policy-Report-Only');
  if (request.method === 'GET' && (extension === 'html' || extension === 'htm')) {
    const html = injectCosmicPageTools(injectCosmicNotificationToasts(await upstream.text(), url.href), url.href);
    for (const name of ['Content-Length','Content-Encoding','ETag','Content-MD5']) headers.delete(name);
    return new Response(html, {status:upstream.status,statusText:upstream.statusText,headers});
  }
  return new Response(upstream.body, {
    status:upstream.status,
    statusText:upstream.statusText,
    headers
  });
}


async function serveGfiles(request, env) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/gfiles\/(gfiles|gfiles2|gfiles3|gfiles4|gfiles5)\/(.+)$/);
  if (!match) return null;

  const source = match[1];
  const repo = GFILES_REPOS[source];
  const token = typeof env.GFILES_READ_TOKEN === 'string' ? env.GFILES_READ_TOKEN.trim() : '';
  if (!repo || !token) {
    return new Response('Cosmic gfiles runtime is not configured.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' }
    });
  }

  const parts = match[2].split('/').map(part => decodeURIComponent(part));
  if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || part.includes('\\'))) {
    return new Response('Invalid gfiles path.', { status: 400 });
  }

  const githubPath = parts.map(part => encodeURIComponent(part)).join('/');
  const upstream = await fetch(
    'https://api.github.com/repos/' + repo + '/contents/' + githubPath + '?ref=main',
    {
      headers: {
        Accept: 'application/vnd.github.raw+json',
        Authorization: 'Bearer ' + token,
        'User-Agent': 'Cosmic-gfiles-proxy',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      cf: { cacheTtl: 3600, cacheEverything: true }
    }
  );

  if (!upstream.ok) {
    return new Response('Gfiles asset not found.', {
      status: upstream.status,
      headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' }
    });
  }

  const headers = new Headers(upstream.headers);
  headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  headers.delete('Set-Cookie');

  const type = headers.get('content-type') || '';
  if (type.includes('text/html')) {
    const html = await upstream.text();
    const folder = parts[0] || '';
    const rewritten = injectCosmicPageTools(injectCosmicProtections(injectCosmicNotificationToasts(rewriteGfilesHtml(html, source, folder), url.href), url.href), url.href);
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.delete('ETag');
    headers.delete('Content-MD5');
    return new Response(rewritten, {
      status: upstream.status,
      headers
    });
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}

function studyDecoyHtmlResponse() {
  const html = `<!doctype html>
<html lang="en" data-notification-scope="blocked">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AP Calculus AB — Interactive Study Studio</title>
<meta name="description" content="Free AP Calculus AB study workspace: unit-by-unit formula references, worked examples, unit checks, and a timed mixed quiz covering College Board Units 1-6.">
<meta name="theme-color" content="#1d4ed8">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%231d4ed8'%2F%3E%3Ctext x='32' y='44' font-size='36' font-family='Georgia,serif' text-anchor='middle' fill='%23fff'%3E%E2%88%AA%3C%2Ftext%3E%3C%2Fsvg%3E">
<style>
:root{color-scheme:light;--blue:#1d4ed8;--blue-dark:#1e40af;--ink:#0f172a;--muted:#475569;--line:#e2e8f0;--bg:#f1f5f9;--good:#15803d;--bad:#b91c1c}
*{box-sizing:border-box}
body{margin:0;font:500 15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink)}
.topbar{position:sticky;top:0;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:10px 22px;background:rgba(255,255,255,.93);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:9px;font-weight:700;font-size:1.02rem}
.brand-mark{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;background:var(--blue);color:#fff;font:700 19px/1 Georgia,serif}
.brand-name span{color:var(--blue)}
.top-actions{display:flex;gap:9px}
button{font:inherit}
.ghost-btn{border:1px solid var(--line);background:#fff;color:var(--muted);border-radius:9px;padding:7px 13px;font-weight:600;font-size:13px;cursor:pointer}
.ghost-btn:hover{border-color:#94a3b8;color:var(--ink)}
.signin-btn{border:none;background:var(--blue);color:#fff;border-radius:9px;padding:7px 14px;font-weight:600;font-size:13px;cursor:pointer}
.signin-btn:hover{background:var(--blue-dark)}
.notice{display:flex;align-items:center;justify-content:space-between;gap:14px;max-width:1180px;margin:16px auto 0;padding:11px 16px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;color:#1e3a8a;font-size:.9rem}
.notice button{flex:none}
.layout{display:grid;grid-template-columns:280px minmax(0,1fr);gap:22px;max-width:1180px;margin:18px auto 40px;padding:0 22px;align-items:start}
.side{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;position:sticky;top:72px}
.side-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}
.side-title{font-weight:700;font-size:.8rem;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);margin-bottom:10px}
.progress-bar{height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden}
.progress-bar span{display:block;height:100%;width:0;background:var(--blue);border-radius:99px;transition:width .3s}
.progress-meta{font-size:.85rem;color:var(--muted);margin:8px 0 2px}
.unit-list{list-style:none;margin:10px 0 12px;padding:0}
.unit-row{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;cursor:pointer;font-size:.9rem}
.unit-row:hover{background:#f1f5f9}
.unit-dot{width:20px;height:20px;border-radius:50%;border:1.5px solid #cbd5e1;display:inline-flex;align-items:center;justify-content:center;font-size:11px;color:#fff;flex:none}
.unit-dot.done{background:var(--good);border-color:var(--good)}
.unit-row-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.unit-row-score{color:var(--muted);font-size:.8rem;font-variant-numeric:tabular-nums}
.last-open{font-size:.92rem}
main.content{min-width:0}
h1.page-title{font-size:1.45rem;margin:0 0 4px;color:#1e293b}
.page-sub{color:var(--muted);margin:0 0 16px;font-size:.93rem}
.tabs{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 16px}
.tab{border:1px solid var(--line);background:#fff;color:#1e293b;border-radius:99px;padding:7px 13px;font-weight:600;font-size:13px;cursor:pointer}
.tab:hover{border-color:#94a3b8}
.tab[aria-selected="true"]{background:var(--blue);border-color:var(--blue);color:#fff}
.tab-alt{border-style:dashed}
.card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:24px 26px;box-shadow:0 8px 22px rgba(15,23,42,.05)}
.unit-head{border-bottom:1px solid var(--line);padding-bottom:14px;margin-bottom:4px}
.unit-head h2{margin:0;font-size:1.22rem;color:#1e293b}
.unit-blurb{margin:6px 0 0;color:var(--muted);font-size:.92rem}
ul.formulas{list-style:none;margin:16px 0 0;padding:0}
ul.formulas li{background:#f8fafc;border:1px solid var(--line);border-radius:10px;padding:11px 14px;margin-bottom:9px;font-size:.93rem}
ul.formulas strong{color:var(--blue)}
.example{background:#eff6ff;border:1px solid #dbeafe;border-left:3px solid var(--blue);border-radius:10px;padding:12px 15px;margin-top:14px;font-size:.93rem}
.example b{color:var(--blue)}
svg.illus{display:block;max-width:100%;height:auto;margin-top:16px;border:1px solid var(--line);border-radius:12px;background:#fff}
.quiz{margin-top:22px;border-top:1px dashed var(--line);padding-top:18px}
.quiz-title{font-size:1.02rem;margin:0 0 12px;color:#1e293b}
.q{margin-bottom:18px}
.q-text{margin:0 0 9px;font-weight:600;font-size:.95rem}
.choices{display:grid;gap:8px}
.choice{display:flex;align-items:center;gap:10px;text-align:left;border:1px solid var(--line);background:#fff;border-radius:10px;padding:10px 13px;font-size:.93rem;cursor:pointer;color:var(--ink)}
.choice:hover:not(:disabled){border-color:var(--blue);background:#f8faff}
.choice-key{flex:none;width:22px;height:22px;border-radius:7px;background:#f1f5f9;color:var(--muted);font-weight:700;font-size:12px;display:inline-flex;align-items:center;justify-content:center}
.choice:disabled{cursor:default;opacity:.75}
.choice.right{border-color:var(--good);background:#f0fdf4;opacity:1}
.choice.right .choice-key{background:var(--good);color:#fff}
.choice.wrong{border-color:var(--bad);background:#fef2f2;opacity:1}
.choice.wrong .choice-key{background:var(--bad);color:#fff}
.q-why{margin:9px 0 0;font-size:.88rem;color:var(--muted);background:#f8fafc;border:1px solid var(--line);border-radius:9px;padding:9px 12px}
.q-why.good{color:var(--good);background:#f0fdf4;border-color:#bbf7d0}
.q-why.bad{color:var(--bad);background:#fef2f2;border-color:#fecaca}
.sheet-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:14px}
.sheet-col h3{margin:0 0 9px;font-size:.95rem;color:var(--blue)}
.sheet-col ul{margin:0;padding-left:18px;font-size:.88rem}
.sheet-col li{margin:7px 0}
.quiz-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.timer{flex:none;font-weight:700;font-variant-numeric:tabular-nums;background:#0f172a;color:#fff;border-radius:9px;padding:7px 12px;font-size:.95rem}
.mixed-note{color:var(--muted);font-size:.92rem}
.quiz-result{margin-top:18px;background:#f8fafc;border:1px solid var(--line);border-radius:12px;padding:16px}
.quiz-result h3{margin:0 0 6px}
.quiz-result p{margin:0 0 12px;color:var(--muted);font-size:.92rem}
.primary-btn{border:none;background:var(--blue);color:#fff;border-radius:9px;padding:9px 16px;font-weight:700;font-size:13px;cursor:pointer}
.primary-btn:hover{background:var(--blue-dark)}
footer{max-width:1180px;margin:0 auto;padding:0 22px 34px;color:#64748b;font-size:.82rem}
.study-signin-card p{color:var(--muted);font-size:.85rem;margin:0 0 10px}
.study-signin-card form{display:grid;gap:9px}
.study-signin-card input{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:8px;font:500 14px/1.2 inherit}
.study-signin-card input:focus{outline:2px solid var(--blue);outline-offset:1px;border-color:var(--blue)}
.study-signin-card .signin-btn{width:100%;display:inline-block;text-align:center}
body.focus .side,body.focus footer,body.focus .notice{display:none}
body.focus .layout{grid-template-columns:minmax(0,1fr)}
/* Study dashboard: self-contained, readable without external fonts or assets. */
body{background:#f5f7fc}
.topbar{padding:14px max(22px,calc((100vw - 1136px)/2));box-shadow:0 2px 18px #1e3a8a0a}
.brand-mark{width:38px;height:38px;border-radius:12px;background:linear-gradient(145deg,#2563eb,#4338ca);box-shadow:0 5px 14px #1d4ed833}
.brand-name{letter-spacing:-.04em;font-size:1.15rem}
.notice{max-width:1136px;background:#fff;border-color:#dbeafe;box-shadow:0 4px 14px #1e3a8a08}
.layout{max-width:1180px;gap:24px}
.side-card,.card{border-color:#e6eaf2;box-shadow:0 8px 28px #20335d0a}
.side-card{border-radius:16px;padding:19px}
.study-signin-card label{font-size:.75rem;font-weight:700;color:#334155}
.study-signin-card input{font:500 14px/1.3 system-ui,sans-serif}
.study-hero{position:relative;overflow:hidden;background:linear-gradient(120deg,#172554,#1e40af 72%,#4f46e5);color:#fff;border-radius:20px;padding:28px 30px;margin-bottom:18px;box-shadow:0 14px 30px #1e3a8a22}
.study-hero:after{content:'∫';position:absolute;right:22px;top:-38px;font:170px Georgia,serif;color:#ffffff0d;pointer-events:none}
.study-eyebrow{font-size:.7rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#bfdbfe;margin:0 0 9px}
.study-hero h1.page-title{position:relative;z-index:1;color:#fff;font-size:clamp(1.45rem,3vw,2rem);line-height:1.2;letter-spacing:-.035em;margin:0 0 9px}
.study-hero .page-sub{position:relative;z-index:1;color:#dbeafe;max-width:610px;margin-bottom:18px}
.study-tags{display:flex;flex-wrap:wrap;gap:8px;position:relative;z-index:1}
.study-tags span{background:#ffffff1c;border:1px solid #ffffff30;padding:5px 9px;border-radius:99px;font-size:.75rem;font-weight:700}
.study-plan{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 20px}
.study-plan button{text-align:left;background:#fff;border:1px solid #e6eaf2;border-radius:13px;padding:13px 14px;color:#1e293b;cursor:pointer}
.study-plan button:hover{border-color:#93b4fb;box-shadow:0 4px 14px #1e3a8a14}
.study-plan strong,.study-plan span{display:block}.study-plan strong{font-size:.85rem}.study-plan span{font-size:.76rem;color:#64748b;margin-top:3px}
.study-topic-search{margin:0 0 20px;padding:14px 16px;background:#fff;border:1px solid #dbeafe;border-radius:12px}
.study-topic-search label{display:block;font-weight:700;margin-bottom:6px}.study-search-row{display:flex;gap:7px}.study-search-row input{flex:1;min-width:0;padding:9px;border:1px solid #64748b;border-radius:8px;font:inherit}.study-topic-search p{margin:8px 0 0;color:#334155;font-size:.86rem}.study-topic-search ul{margin:8px 0 0;padding-left:20px}.study-topic-search li+li{margin-top:3px}.study-topic-search a{color:#1e40af}.study-topic-search [hidden]{display:none}
.section-label{margin:0 0 8px;color:#64748b;font-size:.7rem;text-transform:uppercase;letter-spacing:.1em;font-weight:800}
.tabs{gap:6px}.tab{border-radius:9px}.card{padding:28px 30px}
:focus-visible{outline:3px solid #60a5fa;outline-offset:3px}
@media (max-width:900px){.layout{grid-template-columns:minmax(0,1fr)}.side{position:static;min-width:0}.sheet-grid{grid-template-columns:1fr}}
@media (max-width:600px){.topbar{padding:12px 16px}.notice{margin:12px 16px 0}.layout{padding:0 16px;margin-top:14px}.study-hero{padding:23px 20px}.study-plan{grid-template-columns:1fr}.card{padding:20px}.top-actions{flex-wrap:wrap}.brand{font-size:.9rem}}
</style>
</head>
<body>
<header class="topbar">
  <div class="brand"><span class="brand-mark">∫</span><span class="brand-name">Calculus<span>Studio</span></span></div>
  <div class="top-actions">
    <button class="ghost-btn" id="focus-btn" type="button">Focus mode</button>
    <a class="signin-btn" id="signin-open" href="#study-signin">Sign in</a>
  </div>
</header>
<div class="notice"><span>Practice is open to everyone. Your study progress is saved in this browser; signing in opens your account workspace.</span><a class="signin-btn" id="signin-open-2" href="#study-signin">Sign in</a><a href="#study-signup">Request an account</a></div>
<div class="layout">
<aside class="side">
  <div class="side-card">
    <div class="side-title">Your progress</div>
    <div class="progress-bar"><span id="progress-fill"></span></div>
    <div class="progress-meta" id="progress-meta">0 of 24 points · 0%</div>
    <ul class="unit-list" id="unit-list"></ul>
    <button class="ghost-btn" id="reset-progress" type="button">Reset progress</button>
  </div>
  <div class="side-card">
    <div class="side-title">Last opened</div>
    <div class="last-open" id="last-open">Unit 1: Limits &amp; Continuity</div>
  </div>
  <div class="side-card study-signin-card" id="study-signin">
    <div class="side-title">Sign in</div>
    <p>Enter your access code. A returning, approved browser can leave owner approval blank. For a new browser, ask the owner to fill in both fields.</p>
    <form action="/api/entry-auth" method="post">
      <label for="study-access-code">Access code</label>
      <input id="study-access-code" type="password" name="code" placeholder="Access code" autocomplete="off" required>
      <label for="study-owner-password">Owner approval (new browsers)</label>
      <input id="study-owner-password" type="password" name="admin_password" placeholder="Owner enters password" autocomplete="off">
      <button class="signin-btn" type="submit">Enter</button>
    </form>
  </div>
  <div class="side-card study-signin-card" id="study-signup">
    <div class="side-title">New account?</div>
    <p>Send an account creation request to the owner. Submitting the form does not approve this browser or create an account immediately.</p>
    <form action="/api/study-account-request" method="post">
      <label for="study-new-username">Username</label>
      <input id="study-new-username" name="username" maxlength="128" autocomplete="username" required>
      <label for="study-new-password">Password</label>
      <input id="study-new-password" type="password" name="password" maxlength="256" autocomplete="new-password" required>
      <label for="study-confirm-password">Confirm password</label>
      <input id="study-confirm-password" type="password" name="confirm_password" maxlength="256" autocomplete="new-password" required>
      <button class="signin-btn" type="submit">Request an account</button>
    </form>
  </div>
</aside>
<main class="content" id="study-content">
<section class="study-hero" aria-labelledby="study-heading">
  <p class="study-eyebrow">Your calculus study space</p>
  <h1 class="page-title" id="study-heading">AP Calculus AB — Interactive Study Studio</h1>
  <p class="page-sub">Build confidence one concept at a time. Explore clear formula references, worked examples and quick checks for Units 1–6.</p>
  <div class="study-tags"><span>6 course units</span><span>Worked examples</span><span>Practice at your pace</span></div>
  <p><a class="signin-btn" href="/limit-lab/">Open Limit Lab: 72 lessons, practice, and a mixed exam →</a></p>
</section>
<noscript><p class="page-sub">JavaScript is disabled — the quizzes and the Formula Sheet tab need it, but the Unit 1 formula list and worked example still read fine.</p></noscript>
<p class="section-label">Choose where to start</p>
<div class="study-plan" aria-label="Study shortcuts">
  <button type="button" data-study-go="1"><strong>Review a concept →</strong><span>Start with limits and continuity</span></button>
  <button type="button" data-study-go="sheet"><strong>Look up a formula →</strong><span>Keep key rules close at hand</span></button>
  <button type="button" data-study-go="quiz"><strong>Try a mixed quiz →</strong><span>Six questions · 15 minutes</span></button>
</div>
<form class="study-topic-search" id="study-topic-search" role="search" aria-label="Course topics" hidden>
  <label for="study-topic-query">Find a calculus topic</label>
  <div class="study-search-row"><input id="study-topic-query" type="search" maxlength="100" placeholder="Try chain rule or Riemann sums"><button class="primary-btn" type="submit">Search</button></div>
  <p id="study-topic-status" role="status"></p><ul id="study-topic-results" hidden></ul>
</form>
<p class="section-label">Explore the course</p>
<div class="tabs" role="tablist" aria-label="Course tabs">
  <button class="tab" role="tab" aria-selected="true" data-unit="1" type="button">Unit 1</button>
  <button class="tab" role="tab" aria-selected="false" data-unit="2" type="button">Unit 2</button>
  <button class="tab" role="tab" aria-selected="false" data-unit="3" type="button">Unit 3</button>
  <button class="tab" role="tab" aria-selected="false" data-unit="4" type="button">Unit 4</button>
  <button class="tab" role="tab" aria-selected="false" data-unit="5" type="button">Unit 5</button>
  <button class="tab" role="tab" aria-selected="false" data-unit="6" type="button">Unit 6</button>
  <button class="tab tab-alt" role="tab" aria-selected="false" data-view="sheet" type="button">Formula Sheet</button>
  <button class="tab tab-alt" role="tab" aria-selected="false" data-view="quiz" type="button">Mixed Quiz</button>
</div>
<section class="card unit-panel" id="panel-1" role="tabpanel">
  <div class="unit-head"><h2>Unit 1: Limits &amp; Continuity</h2><p class="unit-blurb">How functions behave as inputs approach a value — the foundation every other unit builds on.</p></div>
  <ul class="formulas">
    <li><strong>Limit Laws:</strong> lim [f ± g] = lim f ± lim g, lim [c·f] = c·lim f, and lim [f·g] = (lim f)(lim g) whenever each limit exists.</li>
    <li><strong>Quotient Form:</strong> lim [f/g] = (lim f)/(lim g) whenever lim g ≠ 0.</li>
    <li><strong>Direct Substitution:</strong> if f is continuous at c, then lim(x→c) f(x) = f(c).</li>
    <li><strong>Squeeze Theorem:</strong> if g(x) ≤ f(x) ≤ h(x) near c and lim g = lim h = L, then lim f = L.</li>
    <li><strong>IVT:</strong> if f is continuous on [a, b], it takes every value between f(a) and f(b).</li>
  </ul>
  <div class="example"><b>Worked:</b> lim(x→2) (x² − 4)/(x − 2). Factor the numerator as (x − 2)(x + 2); for x ≠ 2 the fraction equals x + 2, so the limit is 4.</div>
  <svg class="illus" viewBox="0 0 560 160" role="img" aria-label="The graph y equals x plus 2 with an open circle at x equals 2, showing a removable discontinuity"><line x1="30" y1="130" x2="530" y2="130" stroke="#94a3b8" stroke-width="1.5"/><line x1="60" y1="15" x2="60" y2="145" stroke="#94a3b8" stroke-width="1.5"/><line x1="60" y1="120" x2="480" y2="25" stroke="#1d4ed8" stroke-width="2.5"/><circle cx="270" cy="72.5" r="5" fill="#fff" stroke="#1d4ed8" stroke-width="2"/><text x="283" y="68" font-size="12" fill="#334155" font-family="system-ui,sans-serif">A hole at x = 2; the limit is 4</text></svg>
  <div class="quiz" id="quiz-1" data-quiz="1"></div>
</section>
<section class="card unit-panel" id="panel-2" role="tabpanel" hidden>
  <div class="unit-head"><h2>Unit 2: Differentiation — Definition &amp; Properties</h2><p class="unit-blurb">The derivative as a limit, plus the rules that make computation fast.</p></div>
  <div class="unit-body" data-unit="2"></div>
  <div class="quiz" id="quiz-2" data-quiz="2"></div>
</section>
<section class="card unit-panel" id="panel-3" role="tabpanel" hidden>
  <div class="unit-head"><h2>Unit 3: Composite, Implicit &amp; Inverse Functions</h2><p class="unit-blurb">When y is woven into the equation, or hidden inside another function.</p></div>
  <div class="unit-body" data-unit="3"></div>
  <div class="quiz" id="quiz-3" data-quiz="3"></div>
</section>
<section class="card unit-panel" id="panel-4" role="tabpanel" hidden>
  <div class="unit-head"><h2>Unit 4: Contextual Applications of Differentiation</h2><p class="unit-blurb">Rates of change in the real world: related rates, linearization, and motion.</p></div>
  <div class="unit-body" data-unit="4"></div>
  <div class="quiz" id="quiz-4" data-quiz="4"></div>
</section>
<section class="card unit-panel" id="panel-5" role="tabpanel" hidden>
  <div class="unit-head"><h2>Unit 5: Analytical Applications of Differentiation</h2><p class="unit-blurb">Mean value theorem, extrema, and concavity — the full story of a curve.</p></div>
  <div class="unit-body" data-unit="5"></div>
  <div class="quiz" id="quiz-5" data-quiz="5"></div>
</section>
<section class="card unit-panel" id="panel-6" role="tabpanel" hidden>
  <div class="unit-head"><h2>Unit 6: Integration &amp; Accumulation of Change</h2><p class="unit-blurb">Sums, antiderivatives, and the theorem that ties everything together.</p></div>
  <div class="unit-body" data-unit="6"></div>
  <div class="quiz" id="quiz-6" data-quiz="6"></div>
</section>
<section class="card unit-panel" id="panel-sheet" role="tabpanel" hidden>
  <div class="unit-head"><h2>Formula Sheet</h2><p class="unit-blurb">The whole course on one screen, organized the way the course is taught.</p></div>
  <div class="sheet-grid">
    <div class="sheet-col"><h3>Limits &amp; Continuity</h3><ul>
      <li>lim [f ± g] = lim f ± lim g; lim [c·f] = c·lim f; lim [f·g] = (lim f)(lim g)</li>
      <li>Direct substitution when f is continuous at c</li>
      <li>Squeeze Theorem: g ≤ f ≤ h and lim g = lim h = L ⇒ lim f = L</li>
      <li>IVT: continuity on [a, b] forces every intermediate value</li>
      <li>lim(x→0) sin x / x = 1 (radians)</li>
    </ul></div>
    <div class="sheet-col"><h3>Differentiation</h3><ul>
      <li>f′(x) = lim(h→0) [f(x + h) − f(x)] / h</li>
      <li>Power: d/dx xⁿ = n·xⁿ⁻¹</li>
      <li>Product: (fg)′ = f′g + fg′; Quotient: (f/g)′ = (f′g − fg′)/g²</li>
      <li>Chain: d/dx f(g(x)) = f′(g(x))·g′(x)</li>
      <li>(sin x)′ = cos x; (cos x)′ = −sin x; (tan x)′ = sec² x</li>
      <li>(ln u)′ = u′/u; (eᵘ)′ = eᵘ·u′</li>
    </ul></div>
    <div class="sheet-col"><h3>Integration</h3><ul>
      <li>FTC Part 1: d/dx ∫[a→x] f(t) dt = f(x)</li>
      <li>FTC Part 2: ∫[a→b] f(x) dx = F(b) − F(a)</li>
      <li>U-sub: ∫ f(g(x))·g′(x) dx = ∫ f(u) du</li>
      <li>Net change: ∫[a→b] F′(x) dx = F(b) − F(a).</li>
      <li>For a definite integral with substitution, convert both bounds or return to x before evaluating.</li>
    </ul></div>
  </div>
</section>
<section class="card unit-panel" id="panel-quiz" role="tabpanel" hidden>
  <div class="unit-head quiz-head"><div><h2>Mixed Quiz</h2><p class="unit-blurb">One question from every unit. Fifteen minutes on the clock.</p></div><span class="timer" id="quiz-timer">15:00</span></div>
  <div id="mixed-quiz"></div>
  <div class="quiz-result" id="mixed-result" hidden></div>
</section>
</main>
</div>
<footer>© 2026 Calculus Studio · Built for AP exam prep · AP® and AP Calculus are trademarks of the College Board, which is not affiliated with this site.</footer>
<script>
(function(){
"use strict";
var UNITS={
"1":{title:"Unit 1: Limits & Continuity",formulas:[["Limit Laws","lim [f ± g] = lim f ± lim g, lim [c·f] = c·lim f, and lim [f·g] = (lim f)(lim g) whenever each limit exists."],["Quotient Form","lim [f/g] = (lim f)/(lim g) whenever lim g ≠ 0."],["Direct Substitution","if f is continuous at c, then lim(x→c) f(x) = f(c)."],["Squeeze Theorem","if g(x) ≤ f(x) ≤ h(x) near c and lim g = lim h = L, then lim f = L."],["IVT","if f is continuous on [a, b], it takes every value between f(a) and f(b)."]],example:"lim(x→2) (x² − 4)/(x − 2). Factor the numerator as (x − 2)(x + 2); for x ≠ 2 the fraction equals x + 2, so the limit is 4.",quiz:[{q:"Evaluate lim(x→3) (x² − 9)/(x − 3).",c:["0","6","9","Does not exist"],a:1,why:"Factor the numerator as (x − 3)(x + 3). For x ≠ 3 the fraction equals x + 3, so the limit is 3 + 3 = 6."},{q:"What is lim(x→0) sin x / x?",c:["0","1","−1","∞"],a:1,why:"The standard limit, proved with the Squeeze Theorem from sin x ≤ x ≤ tan x."},{q:"f is continuous on [1, 4], f(1) = 2 and f(4) = 7. Which statement must be true?",c:["f has a zero in (1, 4)","f takes the value 5 somewhere in (1, 4)","f is increasing on (1, 4)","f(3) = 5"],a:1,why:"That is exactly the Intermediate Value Theorem: continuity forces every intermediate value."}]},
"2":{title:"Unit 2: Differentiation — Definition & Properties",formulas:[["Definition","f′(x) = lim(h→0) [f(x + h) − f(x)] / h."],["Power Rule","d/dx [xⁿ] = n·xⁿ⁻¹."],["Product Rule","(fg)′ = f′g + fg′."],["Quotient Rule","(f/g)′ = (f′g − fg′) / g²."],["Chain Rule","d/dx [f(g(x))] = f′(g(x))·g′(x)."],["Trig basics","(sin x)′ = cos x, (cos x)′ = −sin x, (tan x)′ = sec² x."]],example:"d/dx [x² sin x] = 2x·sin x + x²·cos x by the Product Rule with f = x² and g = sin x.",quiz:[{q:"Find d/dx [ sin(3x² + 1) ].",c:["cos(3x² + 1)","6x·cos(3x² + 1)","3x·cos(3x² + 1)","−6x·sin(3x² + 1)"],a:1,why:"Chain Rule: the outside sin gives cos(3x² + 1), the inside 3x² + 1 gives 6x. Multiply: 6x·cos(3x² + 1)."},{q:"f(x) = x³. What is f′(2)?",c:["6","8","9","12"],a:3,why:"f′(x) = 3x², so f′(2) = 3·4 = 12."},{q:"f(x) = |x|. Is f differentiable at x = 0?",c:["Yes, f′(0) = 0","Yes, f′(0) = 1","No — the left and right derivatives disagree","Only for x > 0"],a:2,why:"The left-hand derivative is −1 and the right-hand derivative is +1. A corner has no unique tangent, so no derivative."}]},
"3":{title:"Unit 3: Composite, Implicit & Inverse Functions",formulas:[["Implicit method","Differentiate both sides with respect to x, treat y as y(x), then collect dy/dx."],["Inverse functions","if g = f⁻¹, then g′(x) = 1 / f′(g(x))."],["Logarithms","d/dx ln x = 1/x, and d/dx ln|u| = u′/u."],["Exponentials","d/dx eᵘ = eᵘ·u′, and d/dx aᵘ = aᵘ·ln a·u′."],["Inverse trig","d/dx arcsin x = 1/√(1 − x²), d/dx arctan x = 1/(1 + x²)."]],example:"x² + y² = 25 ⇒ 2x + 2y·y′ = 0 ⇒ dy/dx = −x/y where y ≠ 0. At the leftmost and rightmost points, the tangent is vertical.",quiz:[{q:"d/dx ln(x² + 1) = ?",c:["2x / (x² + 1)","1 / (x² + 1)","ln(2x)","1 / (2x)"],a:0,why:"Chain Rule on ln u: the derivative is u′/u with u = x² + 1 and u′ = 2x."},{q:"y = e^(3x). What is y′?",c:["e^(3x)","3·e^(3x)","x·e^(3x − 1)","3x·e^(3x)"],a:1,why:"Exponential stays e^(3x); multiply by the derivative of the exponent, which is 3."},{q:"x³ + y³ = 6xy. At the point (3, 3), dy/dx = ?",c:["−1","0","1","Does not exist"],a:0,why:"Differentiate: 3x² + 3y²y′ = 6y + 6xy′. At (3, 3): 27 + 27y′ = 18 + 18y′, so y′ = −1."}]},
"4":{title:"Unit 4: Contextual Applications of Differentiation",formulas:[["Related rates","Write the geometric relation, differentiate with respect to t, then substitute the instant you need."],["Linearization","L(x) = f(a) + f′(a)(x − a) approximates f near a."],["Motion","v(t) = s′(t) is velocity; a(t) = v′(t) is acceleration; speed is |v(t)|."],["Increasing / decreasing","f′(t) > 0 means increasing; f′(t) < 0 means decreasing."],["At rest","the object is at rest exactly when v(t) = 0."],["L’Hospital’s rule","For a 0/0 or ∞/∞ limit, use the limit of f′/g′ if g′ is nonzero near the approach point and the other hypotheses hold."]],example:"A balloon's volume grows at 120 cm³/s. dV/dt = 4πr²·dr/dt, so at r = 5: 120 = 100π·dr/dt and the radius grows at 6/(5π) ≈ 0.38 cm/s.",quiz:[{q:"A circle's radius grows at 2 cm/s. When r = 5 cm, how fast is the area growing?",c:["10π cm²/s","20π cm²/s","40π cm²/s","5π cm²/s"],a:1,why:"A = πr², so dA/dt = 2πr·dr/dt = 2π·5·2 = 20π cm²/s."},{q:"f(x) = √x. Using the linearization at a = 16, L(17) ≈ ?",c:["4.0","4.125","4.25","4.5"],a:1,why:"f(16) = 4 and f′(x) = 1/(2√x), so f′(16) = 1/8. L(17) = 4 + (1/8)(1) = 4.125."},{q:"v(t) = 3t² − 12t + 9. When is the particle at rest?",c:["t = 0 and 4","t = 1 and 3","t = 2 only","never"],a:1,why:"Set v(t) = 0: 3(t² − 4t + 3) = 3(t − 1)(t − 3), so t = 1 and t = 3."}]},
"5":{title:"Unit 5: Analytical Applications of Differentiation",formulas:[["MVT","continuous on [a, b] and differentiable on (a, b) ⇒ ∃ c with f′(c) = [f(b) − f(a)] / (b − a)."],["EVT","a continuous function on a closed, bounded interval attains both absolute extrema. Compare values at the endpoints and critical points."],["First Derivative Test","a sign change of f′ marks a local max (+ → −) or min (− → +)."],["Second Derivative Test","f′(c) = 0 with f″(c) > 0 ⇒ local min; f″(c) < 0 ⇒ local max."],["Concavity","f″(x) > 0 means concave up; a sign change of f″ marks an inflection point."]],example:"f(x) = x³ − 3x² on [0, 3]: f′ = 3x(x − 2), critical point x = 2. Values: f(0) = 0, f(2) = −4, f(3) = 0 — absolute min −4 at x = 2.",quiz:[{q:"f′(x) = (x − 2)(x + 1). Where is the local maximum?",c:["x = −1","x = 2","x = 0","nowhere"],a:0,why:"Sign of f′: positive on (−∞, −1), negative on (−1, 2), positive on (2, ∞). The + → − switch happens at x = −1."},{q:"If f″(x) > 0 on (a, b), the graph of f on (a, b) is…",c:["concave up","concave down","increasing","decreasing"],a:0,why:"A positive second derivative makes f′ increasing, so the graph is concave up; it says nothing by itself about increasing or decreasing."},{q:"MVT on f(x) = x² over [0, 3]: find c.",c:["c = 3/2","c = 2","c = 9/2","c = 3"],a:0,why:"Average rate of change is (9 − 0)/3 = 3. Solve f′(c) = 2c = 3 ⇒ c = 3/2."}]},
"6":{title:"Unit 6: Integration & Accumulation of Change",formulas:[["Riemann sums","for continuous f, left, right, midpoint and trapezoidal approximations converge as the largest subinterval width tends to zero."],["FTC Part 1","d/dx ∫[a→x] f(t) dt = f(x)."],["FTC Part 2","∫[a→b] f(x) dx = F(b) − F(a) for any antiderivative F."],["U-substitution","if u = g(x), then ∫ f(g(x))·g′(x) dx = ∫ f(u) du."],["Net change","∫[a→b] F′(x) dx = F(b) − F(a)."],["Change of bounds","after substitution, transform both endpoints before evaluating in u."]],example:"∫ 2x·cos(x²) dx. Let u = x², du = 2x dx, so the integral becomes ∫ cos u du = sin u + C = sin(x²) + C.",quiz:[{q:"d/dx ∫[0→x] t² dt = ?",c:["x²","x³/3","2x","x³"],a:0,why:"FTC Part 1: the derivative of the accumulation function is the integrand evaluated at the upper limit."},{q:"∫[1→2] 3x² dx = ?",c:["6","7","8","9"],a:1,why:"An antiderivative is x³, so the integral is 2³ − 1³ = 8 − 1 = 7."},{q:"∫ 2x·cos(x²) dx = ?",c:["cos(x²) + C","sin(x²) + C","−sin(x²) + C","2 sin(x²) + C"],a:1,why:"With u = x² and du = 2x dx, the integral is ∫ cos u du = sin u + C = sin(x²) + C."}]}
};
var STORE_KEY="cs_progress_v1";
var state={lastUnit:"1",units:{},quizBest:null};
var mixedStarted=false;
var quizSeconds=900;
var quizTick=null;
function loadState(){try{var raw=localStorage.getItem(STORE_KEY);if(raw){var p=JSON.parse(raw);if(p&&typeof p==="object"){if(typeof p.lastUnit==="string")state.lastUnit=p.lastUnit;state.units=(p.units&&typeof p.units==="object")?p.units:{};state.quizBest=(typeof p.quizBest==="number")?p.quizBest:null;}}}catch(_){}}
function saveState(){try{localStorage.setItem(STORE_KEY,JSON.stringify(state));}catch(_){}}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
function keyFor(i){return String.fromCharCode(65+i);}
function renderQuiz(host,qs,unitKey){
  if(!host||!qs)return;
  var html="<h3 class=\\"quiz-title\\">Unit check</h3>";
  for(var i=0;i<qs.length;i++){
    html+="<div class=\\"q\\" data-q=\\""+i+"\\"><p class=\\"q-text\\">"+(i+1)+". "+esc(qs[i].q)+"</p><div class=\\"choices\\">";
    for(var j=0;j<qs[i].c.length;j++){
      html+="<button class=\\"choice\\" type=\\"button\\" data-c=\\""+j+"\\"><span class=\\"choice-key\\">"+keyFor(j)+"</span> "+esc(qs[i].c[j])+"</button>";
    }
    html+="</div><p class=\\"q-why\\" hidden></p></div>";
  }
  host.innerHTML=html;
  var answered={};
  var questions=host.querySelectorAll(".q");
  for(var qi=0;qi<questions.length;qi++){
    (function(qEl,qIndex){
      var options=qEl.querySelectorAll(".choice");
      for(var oi=0;oi<options.length;oi++){
        (function(btn){
          btn.addEventListener("click",function(){
            if(answered[qIndex])return;
            answered[qIndex]=true;
            var chosen=Number(btn.getAttribute("data-c"));
            var ok=(chosen===qs[qIndex].a);
            for(var k=0;k<options.length;k++){
              var other=options[k];
              if(Number(other.getAttribute("data-c"))===qs[qIndex].a)other.classList.add("right");
              other.disabled=true;
            }
            if(!ok)btn.classList.add("wrong");
            var why=qEl.querySelector(".q-why");
            why.hidden=false;
            why.textContent=(ok?"Correct. ":"Not quite. ")+qs[qIndex].why;
            why.className="q-why "+(ok?"good":"bad");
            var rec=state.units[unitKey]||(state.units[unitKey]={answered:0,correct:0});
            // Track questions, not clicks across reloads: retrying a correct
            // answer cannot earn another point. Preserve legacy totals.
            if(!rec.answers||typeof rec.answers!=="object")rec.answers={};
            var questionKey=String(qIndex);
            if(ok)rec.answers[questionKey]=true;
            else if(!(questionKey in rec.answers))rec.answers[questionKey]=false;
            var seen=Object.keys(rec.answers).filter(function(k){return /^[0-9]+$/.test(k)&&Number(k)<qs.length;});
            var right=seen.filter(function(k){return rec.answers[k]===true;}).length;
            rec.answered=Math.min(qs.length,Math.max(Number(rec.answered)||0,seen.length));
            rec.correct=Math.min(qs.length,Math.max(Number(rec.correct)||0,right));
            saveState();
            refreshProgress();
          });
        })(options[oi]);
      }
    })(questions[qi],qi);
  }
}
function renderUnit(n){
  var u=UNITS[n];
  if(!u)return;
  var panel=document.getElementById("panel-"+n);
  if(!panel)return;
  var body=panel.querySelector(".unit-body");
  if(body){
    var html="<ul class=\\"formulas\\">";
    for(var i=0;i<u.formulas.length;i++){
      html+="<li><strong>"+esc(u.formulas[i][0])+":</strong> "+esc(u.formulas[i][1])+"</li>";
    }
    html+="</ul><div class=\\"example\\"><b>Worked:</b> "+esc(u.example)+"</div>";
    body.innerHTML=html;
  }
  var quizHost=panel.querySelector(".quiz");
  renderQuiz(quizHost,u.quiz,n);
}
function refreshProgress(){
  var points=0;
  for(var n=1;n<=6;n++){
    var rec=state.units[String(n)];
    if(rec)points+=Math.max(0,Math.min(3,Number(rec.correct)||0));
  }
  if(state.quizBest!==null)points+=Math.max(0,Math.min(6,Number(state.quizBest)||0));
  var total=24;
  var pct=Math.round((points/total)*100);
  var fill=document.getElementById("progress-fill");
  if(fill)fill.style.width=pct+"%";
  var meta=document.getElementById("progress-meta");
  if(meta)meta.textContent=points+" of "+total+" points · "+pct+"%";
  var list=document.getElementById("unit-list");
  if(list){
    var html="";
    for(var n2=1;n2<=6;n2++){
      var key=String(n2);
      var r=state.units[key]||{answered:0,correct:0};
      var done=(r.answered||0)>=3;
      html+="<li class=\\"unit-row\\" data-goto=\\""+key+"\\"><span class=\\"unit-dot"+(done?" done":"")+"\\">"+(done?"✓":"")+"</span><span class=\\"unit-row-name\\">"+esc(UNITS[key].title)+"</span><span class=\\"unit-row-score\\">"+(r.correct||0)+"/3</span></li>";
    }
    var quizDone=(state.quizBest===6);
    html+="<li class=\\"unit-row\\" data-goto=\\"quiz\\"><span class=\\"unit-dot"+(quizDone?" done":"")+"\\">"+(quizDone?"✓":"")+"</span><span class=\\"unit-row-name\\">Mixed Quiz</span><span class=\\"unit-row-score\\">"+(state.quizBest===null?"—":state.quizBest+"/6")+"</span></li>";
    list.innerHTML=html;
    var rows=list.querySelectorAll(".unit-row");
    for(var ri=0;ri<rows.length;ri++){
      (function(row){
        row.addEventListener("click",function(){activate(row.getAttribute("data-goto"));});
      })(rows[ri]);
    }
  }
  var last=document.getElementById("last-open");
  if(last)last.textContent=UNITS[state.lastUnit]?UNITS[state.lastUnit].title:"Unit 1: Limits & Continuity";
}
var tabs=[].slice.call(document.querySelectorAll(".tab"));
function activate(key){
  key=String(key);
  var unitKey=(key==="sheet"||key==="quiz")?null:key;
  if(unitKey&&!UNITS[unitKey])unitKey="1";
  for(var t=0;t<tabs.length;t++){
    var tab=tabs[t];
    var tu=tab.getAttribute("data-unit");
    var tv=tab.getAttribute("data-view");
    var selected=(unitKey&&tu===unitKey)||(!unitKey&&tv===key);
    tab.setAttribute("aria-selected",selected?"true":"false");
    tab.tabIndex=selected?0:-1;
  }
  for(var n=1;n<=6;n++){
    var p=document.getElementById("panel-"+n);
    if(p)p.hidden=(n!==Number(unitKey));
  }
  var sheet=document.getElementById("panel-sheet");
  if(sheet)sheet.hidden=(key!=="sheet");
  var quizP=document.getElementById("panel-quiz");
  if(quizP)quizP.hidden=(key!=="quiz");
  if(key==="quiz"&&!mixedStarted){mixedStarted=true;renderMixed();}
  if(unitKey){state.lastUnit=unitKey;saveState();}
  refreshProgress();
  try{
    history.replaceState(null,"",key==="sheet"?"#formula-sheet":(key==="quiz"?"#mixed-quiz":"#unit-"+unitKey));
  }catch(_){}
}
for(var ti=0;ti<tabs.length;ti++){
  (function(tab,i){
    var tabKey=tab.getAttribute("data-unit")||tab.getAttribute("data-view");
    var panel=document.getElementById("panel-"+tabKey);
    tab.id="study-tab-"+tabKey;
    tab.setAttribute("aria-controls",panel.id);
    panel.setAttribute("aria-labelledby",tab.id);
    tab.addEventListener("keydown",function(event){
      var n=event.key==="ArrowRight"?i+1:event.key==="ArrowLeft"?i-1:event.key==="Home"?0:event.key==="End"?tabs.length-1:null;
      if(n===null)return;
      event.preventDefault();
      var next=tabs[(n+tabs.length)%tabs.length];next.click();next.focus();
    });
    tab.addEventListener("click",function(){
      activate(tab.getAttribute("data-unit")||tab.getAttribute("data-view"));
    });
  })(tabs[ti],ti);
}
var topicSearch=document.getElementById("study-topic-search");
var topicQuery=document.getElementById("study-topic-query");
var topicResults=document.getElementById("study-topic-results");
var topicStatus=document.getElementById("study-topic-status");
function searchTopics(){
  var query=topicQuery.value.trim().toLowerCase();
  topicResults.replaceChildren();topicResults.hidden=true;
  if(!query){topicStatus.textContent="";return;}
  var words=query.split(/\\s+/);
  var aliases={"1":"squeeze intermediate value theorem ivt discontinuity asymptote","2":"derivative tangent secant differentiation","3":"derivative chain rule implicit differentiation inverse","4":"linearization motion velocity acceleration related rates l’hospital","5":"minimum maximum mean value theorem extreme value theorem extrema optimization","6":"riemann sums antiderivative integration fundamental theorem ftc substitution"};
  Object.keys(UNITS).forEach(function(key){
    var unit=UNITS[key];
    var text=[unit.title,aliases[key],unit.formulas.flat().join(" ")].join(" ").toLowerCase();
    if(!words.every(function(word){return text.includes(word);}))return;
    var link=document.createElement("a");link.href="#unit-"+key;link.textContent=unit.title;
    link.addEventListener("click",function(event){event.preventDefault();activate(key);document.getElementById("study-tab-"+key).focus();});
    var row=document.createElement("li");row.append(link);topicResults.append(row);
  });
  var count=topicResults.childElementCount;
  topicResults.hidden=!count;
  topicStatus.textContent=count?(count+(count===1?" unit found":" units found")):"No matching units. Try a shorter topic, such as limits or integration.";
}
topicSearch.hidden=false;
topicSearch.addEventListener("submit",function(event){event.preventDefault();searchTopics();if(topicResults.firstElementChild)topicResults.querySelector("a").focus();});
topicQuery.addEventListener("input",searchTopics);
var studyShortcuts=document.querySelectorAll("[data-study-go]");
for(var si=0;si<studyShortcuts.length;si++){
  studyShortcuts[si].addEventListener("click",function(){
    var key=this.getAttribute("data-study-go");
    activate(key);
    var panel=document.getElementById("panel-"+key);
    if(panel)panel.scrollIntoView({behavior:"smooth",block:"start"});
  });
}
function paintTimer(){
  var timerEl=document.getElementById("quiz-timer");
  if(!timerEl)return;
  var m=Math.floor(quizSeconds/60);
  var s=quizSeconds%60;
  timerEl.textContent=m+":"+(s<10?"0":"")+s;
}
function stopTimer(){if(quizTick){clearInterval(quizTick);quizTick=null;}}
function startTimer(){
  stopTimer();
  quizSeconds=900;
  paintTimer();
  quizTick=setInterval(function(){
    quizSeconds-=1;
    if(quizSeconds<=0){stopTimer();lockMixed();return;}
    paintTimer();
  },1000);
}
function lockMixed(){
  var host=document.getElementById("mixed-quiz");
  if(host){
    var buttons=host.querySelectorAll(".choice");
    for(var i=0;i<buttons.length;i++){if(!buttons[i].disabled)buttons[i].disabled=true;}
  }
  var result=document.getElementById("mixed-result");
  if(result){
    result.hidden=false;
    result.innerHTML="<h3>Time is up</h3><p>Review the explanations above, then run it again.</p><button class=\\"primary-btn\\" type=\\"button\\" id=\\"mixed-again\\">Run it again</button>";
    wireAgain();
  }
}
function wireAgain(){
  var again=document.getElementById("mixed-again");
  if(again)again.addEventListener("click",function(){startMixed();});
}
function finishMixed(correct){
  var result=document.getElementById("mixed-result");
  if(!result)return;
  result.hidden=false;
  result.innerHTML="<h3>"+correct+" of 6 correct</h3><p>"+(correct===6?"Perfect run — you are ready for exam season.":(correct>=4?"Solid. Revisit the units you missed and run it again.":"Keep going — the unit checks above will get you there."))+"</p><button class=\\"primary-btn\\" type=\\"button\\" id=\\"mixed-again\\">Run it again</button>";
  if(state.quizBest===null||correct>state.quizBest){state.quizBest=correct;saveState();}
  refreshProgress();
  wireAgain();
}
function renderMixed(){
  var host=document.getElementById("mixed-quiz");
  var result=document.getElementById("mixed-result");
  if(!host)return;
  if(result)result.hidden=true;
  var html="<p class=\\"mixed-note\\">You will get six questions — one from each unit — and fifteen minutes. Choosing an answer locks it in and shows the explanation.</p>";
  for(var i=0;i<6;i++){
    var unit=UNITS[String(i+1)];
    html+="<div class=\\"q\\" data-q=\\""+i+"\\"><p class=\\"q-text\\">Q"+(i+1)+" · "+esc(unit.title)+": "+esc(unit.quiz[0].q)+"</p><div class=\\"choices\\">";
    for(var j=0;j<unit.quiz[0].c.length;j++){
      html+="<button class=\\"choice\\" type=\\"button\\" data-c=\\""+j+"\\"><span class=\\"choice-key\\">"+keyFor(j)+"</span> "+esc(unit.quiz[0].c[j])+"</button>";
    }
    html+="</div><p class=\\"q-why\\" hidden></p></div>";
  }
  host.innerHTML=html;
  var answered={};
  var correct=0;
  var questions=host.querySelectorAll(".q");
  for(var qi=0;qi<questions.length;qi++){
    (function(qEl,qIndex){
      var options=qEl.querySelectorAll(".choice");
      for(var oi=0;oi<options.length;oi++){
        (function(btn){
          btn.addEventListener("click",function(){
            if(answered[qIndex])return;
            answered[qIndex]=true;
            var unit=UNITS[String(qIndex+1)];
            var chosen=Number(btn.getAttribute("data-c"));
            var ok=(chosen===unit.quiz[0].a);
            for(var k=0;k<options.length;k++){
              var other=options[k];
              if(Number(other.getAttribute("data-c"))===unit.quiz[0].a)other.classList.add("right");
              other.disabled=true;
            }
            if(!ok)btn.classList.add("wrong");
            var why=qEl.querySelector(".q-why");
            why.hidden=false;
            why.textContent=(ok?"Correct. ":"Not quite. ")+unit.quiz[0].why;
            why.className="q-why "+(ok?"good":"bad");
            if(ok)correct+=1;
            if(Object.keys(answered).length===6){
              stopTimer();
              finishMixed(correct);
            }
          });
        })(options[oi]);
      }
    })(questions[qi],qi);
  }
  startTimer();
}
function startMixed(){renderMixed();}
var focusBtn=document.getElementById("focus-btn");
function syncFocus(){
  if(!focusBtn)return;
  var on=!!document.fullscreenElement||document.body.classList.contains("focus");
  focusBtn.textContent=on?"Exit focus":"Focus mode";
}
if(focusBtn){
  focusBtn.addEventListener("click",function(){
    var docEl=document.documentElement;
    if(document.fullscreenElement){if(document.exitFullscreen)document.exitFullscreen();return;}
    if(docEl.requestFullscreen){
      docEl.requestFullscreen().catch(function(){document.body.classList.toggle("focus");syncFocus();});
    }else{
      document.body.classList.toggle("focus");
      syncFocus();
    }
  });
}
document.addEventListener("fullscreenchange",function(){syncFocus();});
syncFocus();
// The sign-in control is a plain HTML form (it works with JavaScript
// disabled and in browsers without <dialog> support). JavaScript only adds a
// smooth jump + focus when the top bar / notice links are clicked.
try{
  var signinPanel=document.getElementById("study-signin");
  var signinInput=signinPanel?signinPanel.querySelector("input"):null;
  function focusSignin(){
    if(!signinPanel||!signinInput)return;
    if(document.body.classList.contains("focus")){document.body.classList.remove("focus");syncFocus();}
    try{signinPanel.scrollIntoView({block:"center"});}catch(_){}
    try{signinInput.focus({preventScroll:true});}catch(_){try{signinInput.focus();}catch(_){}}
  }
  var openBtn=document.getElementById("signin-open");
  var openBtn2=document.getElementById("signin-open-2");
  if(openBtn)openBtn.addEventListener("click",function(e){e.preventDefault();focusSignin();});
  if(openBtn2)openBtn2.addEventListener("click",function(e){e.preventDefault();focusSignin();});
}catch(_){}
var resetBtn=document.getElementById("reset-progress");
if(resetBtn)resetBtn.addEventListener("click",function(){
  try{localStorage.removeItem(STORE_KEY);}catch(_){}
  state={lastUnit:"1",units:{},quizBest:null};
  mixedStarted=false;
  stopTimer();
  saveState();
  for(var n=1;n<=6;n++)renderUnit(String(n));
  refreshProgress();
  activate("1");
});
loadState();
for(var un=1;un<=6;un++)renderUnit(String(un));
refreshProgress();
function locationUnit(){
  if(location.hash==="#formula-sheet")return "sheet";
  if(location.hash==="#mixed-quiz")return "quiz";
  var hashUnit=/^#unit-([1-6])$/.exec(location.hash);
  return hashUnit ? hashUnit[1] : null;
}
window.addEventListener("hashchange",function(){var next=locationUnit();if(next)activate(next);});
activate(locationUnit()||(UNITS[state.lastUnit]?state.lastUnit:"1"));
})();
</script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=UTF-8',
      'Cache-Control': 'no-store',
      'X-Cosmic-Study-Page': '1'
    }
  });
}

function studyDecoySwResponse() {
  return new Response(
    '// Calculus Studio service worker\nself.addEventListener("install",function(){self.skipWaiting();});\nself.addEventListener("activate",function(e){e.waitUntil(self.clients.claim());});\n',
    {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=UTF-8',
        'Cache-Control': 'public, max-age=300'
      }
    }
  );
}

function studyDecoyManifestResponse() {
  return new Response(JSON.stringify({
    name: 'Calculus Studio',
    short_name: 'Calculus',
    description: 'AP Calculus AB unit references, worked examples, and an interactive practice checker.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#1d4ed8'
  }, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=UTF-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

function studyDecoyCatalogResponse() {
  return new Response(JSON.stringify({
    course: 'AP Calculus AB',
    schemaVersion: 1,
    units: [
      { id: 'unit-1', title: 'Limits and Continuity', topics: ['Instantaneous Change', 'One-Sided Limits', 'IVT'] },
      { id: 'unit-2', title: 'Differentiation: Definition and Properties', topics: ['Power Rule', 'Product Rule', 'Quotient Rule'] },
      { id: 'unit-3', title: 'Composite, Implicit, and Inverse Functions', topics: ['Chain Rule', 'Implicit Differentiation'] },
      { id: 'unit-4', title: 'Contextual Applications of Differentiation', topics: ['Related Rates', 'Linearization'] },
      { id: 'unit-5', title: 'Analytical Applications of Differentiation', topics: ['MVT', 'Optimization', 'Concavity'] },
      { id: 'unit-6', title: 'Integration and Accumulation of Change', topics: ['Riemann Sums', 'FTC', 'U-Substitution'] }
    ]
  }, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'Cache-Control': 'private, no-store'
    }
  });
}

function studyDecoyScriptStubResponse() {
  return new Response('// Calculus Studio utilities\nwindow.CalculusStudyMeta=Object.freeze({course:"AP Calculus AB",units:6});\n', {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=UTF-8',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

function studyDecoyFaviconResponse() {
  return new Response(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='#1d4ed8'/><text x='32' y='44' font-size='36' font-family='Georgia,serif' text-anchor='middle' fill='#ffffff'>∫</text></svg>",
    {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=86400'
      }
    }
  );
}

function studyDecoyNotFoundResponse() {
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found — Calculus Studio</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f8fafc;font:500 15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f172a;text-align:center;padding:24px}main{max-width:460px}h1{font-size:1.4rem;margin:10px 0}p{color:#475569}a{color:#1d4ed8;font-weight:600}.mark{font-size:44px;font-family:Georgia,serif;color:#1d4ed8}</style></head><body><main><div class="mark">∅</div><h1>Page not found</h1><p>The page you are looking for does not exist or was moved.</p><p><a href="/">Back to the study studio</a></p></main></body></html>';
  return new Response(html, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=UTF-8',
      'Cache-Control': 'no-store'
    }
  });
}

function serveBotOrDirectScriptDecoy(request, url, forced = false) {
  const path = url.pathname;
  const h = request.headers;
  const ua = String(h.get('User-Agent') || '');
  const isBotUa = /\b(?:GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|Anthropic|PerplexityBot|Perplexity-User|Google-Extended|Bytespider|CCBot|Diffbot|Scrapy)\b|^(?:curl|Wget|python-requests|python-urllib|httpx|aiohttp|undici|node-fetch|axios|Go-http-client)\b/i.test(ua);
  const secDest = String(h.get('Sec-Fetch-Dest') || '').toLowerCase();
  const secSite = String(h.get('Sec-Fetch-Site') || '').toLowerCase();
  const secMode = String(h.get('Sec-Fetch-Mode') || '').toLowerCase();
  const lacksFetchMeta = !secDest && !secSite && !secMode;

  const catalogJsonPaths = new Set([
    '/pages/lessons/games.json',
    '/pages/lessons/games-search-index.json',
    '/pages/lessons/ugs-games.json',
    '/apps/apps.json'
  ]);
  const protectedHtmlPaths = new Set([
    '/', '/index.html', '/offline.html', '/pages/lessons/lessons.html', '/cosmic-hub.html',
    '/cosmic-platform.html', '/cosmic-features.html', '/cosmic-studio.html', '/offline-packs.html',
    '/cosmic-repair.html', '/cosmic-doctor.html', '/chat.html',
    '/settings/settings.html', '/apps/apps.html', '/youtube/youtube.html', '/music/index.html', '/music/online.html', '/music/online'
  ]);

  if (forced) {
    // No valid Entry session: release only the public AP Calculus facade.
    // Anything that belongs to the authenticated app answers with the study
    // decoy or a clean 404 so raw-HTML, script, manifest, SW, catalog, image,
    // and asset inspection reveals nothing beyond the study site itself.
    if (path === '/sw.js' || path === '/cosmic/sw.js') return studyDecoySwResponse();
    if (path === '/manifest.json' || path === '/cosmic/manifest.json') return studyDecoyManifestResponse();
    if (catalogJsonPaths.has(path)) return studyDecoyCatalogResponse();
    if (path === '/favicon.ico') return studyDecoyFaviconResponse();
    if (path === '/robots.txt') {
      return new Response('User-agent: *\nAllow: /\n', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'public, max-age=3600' }
      });
    }
    if (path.startsWith('/scripts/') && path.endsWith('.js')) {
      if (secDest === 'document') return studyDecoyHtmlResponse();
      return studyDecoyScriptStubResponse();
    }
    if (path === '/' || path === '/index.html' || /^\/pages\/lessons\/lessons(?:\.html)?$/.test(path)) {
      return studyDecoyHtmlResponse();
    }
    return studyDecoyNotFoundResponse();
  }

  if (path === '/sw.js' || path === '/cosmic/sw.js') {
    const allowedSwDest = secDest === 'serviceworker' || secDest === 'script';
    if (isBotUa || lacksFetchMeta || secDest === 'document' || secSite === 'cross-site' || secSite === 'none' || !allowedSwDest) {
      return studyDecoySwResponse();
    }
  }

  if (path === '/manifest.json' || path === '/cosmic/manifest.json') {
    if (isBotUa || lacksFetchMeta || secSite === 'cross-site' || secSite === 'none' || secDest !== 'manifest') {
      return studyDecoyManifestResponse();
    }
  }

  if (catalogJsonPaths.has(path) && (isBotUa || lacksFetchMeta || secDest === 'document' || secSite !== 'same-origin')) {
    return studyDecoyCatalogResponse();
  }

  if (path.startsWith('/scripts/') && path.endsWith('.js')) {
    if (secDest === 'document') return studyDecoyHtmlResponse();
    const blockedScriptFetch = isBotUa || lacksFetchMeta || secSite === 'cross-site' || secSite === 'none' ||
      (secDest === 'empty' && secSite !== 'same-origin') ||
      (secDest && secDest !== 'script' && secDest !== 'empty');
    if (blockedScriptFetch) {
      return studyDecoyScriptStubResponse();
    }
  }

  if (protectedHtmlPaths.has(path) && (isBotUa || lacksFetchMeta || (secDest && secDest !== 'document' && secDest !== 'iframe'))) {
    return studyDecoyHtmlResponse();
  }
  return null;
}


function assetResponse(response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  headers.set('CDN-Cache-Control', 'no-store');
  headers.set('Pragma', 'no-cache');
  headers.set('Expires', '0');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function fetchAsset(request, env, entrySessionOk = false) {
  if (!env?.ASSETS?.fetch) {
    return new Response('Cosmic static asset binding is unavailable.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' }
    });
  }
  const source = await env.ASSETS.fetch(request);
  const contentType = source.headers.get('Content-Type') || '';
  if (request.method === 'GET' && source.ok && /text\/html/i.test(contentType)) {
    const url = new URL(request.url);
    let html = injectCosmicPageTools(injectCosmicNotificationToasts(await source.text(), url.href), url.href);
    const headers = new Headers(source.headers);
    if (entrySessionOk && (url.pathname==='/' || url.pathname==='/index.html')) {
      html=html.replace(/<head\b[^>]*>/i, head=>head+'\n<script>window.__COSMIC_HOME_ENTRY_VERIFIED__=true;</script>');
      headers.set('Cache-Control','private, no-store');
      headers.set('CDN-Cache-Control','no-store');
    }
    headers.set('Content-Type', 'text/html; charset=UTF-8');
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.delete('ETag');
    headers.delete('Content-MD5');
    return assetResponse(new Response(html, {status:source.status,statusText:source.statusText,headers}));
  }
  return assetResponse(source);
}


function injectCosmicCdnFailover(html, pageUrl) {
  if (typeof html !== 'string' || !html) return html;
  if (/data-cosmic-cdn-failover/i.test(html)) return html;
  if (!/cdn\.jsdelivr\.net\/gh\/|raw\.githubusercontent\.com\/Ultimate-Guy\/cosmicgames\//i.test(html)) return html;
  let origin;
  try { origin = new URL(pageUrl).origin; } catch (_) { return html; }
  const snippet = `<script data-cosmic-cdn-failover>(function(){var O=${JSON.stringify(origin)};var failed=false;function mapUrl(u){if(!u||typeof u!=='string')return '';var m=u.match(/^https?:\\/\\/cdn\\.jsdelivr\\.net\\/gh\\/([^?#]+)/i);if(m)return O+'/ugs-cdn/gh/'+m[1];var r=u.match(/^https?:\\/\\/raw\\.githubusercontent\\.com\\/Ultimate-Guy\\/cosmicgames\\/([^/]+)\\/([^?#]+)/i);if(r)return O+'/ugs-repo/'+r[1]+'/'+r[2];return '';}function enable(){if(failed)return;failed=true;var b=document.querySelector('base[href]');if(b){var nb=mapUrl(b.getAttribute('href'));if(nb)b.setAttribute('href',nb);}if(typeof window.fetch==='function'){var of=window.fetch.bind(window);window.fetch=function(i,init){var u=typeof i==='string'?i:(i&&i.url)||'';var m=mapUrl(u);if(m)return of(m,init);return of(i,init).catch(function(){var r=mapUrl(u);return r?of(r,init):Promise.reject(new Error('fetch-failed'));});};}if(typeof XMLHttpRequest!=='undefined'){var oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){var args=Array.prototype.slice.call(arguments);var mapped=mapUrl(String(u||''));if(mapped)args[1]=mapped;return oo.apply(this,args);};}}window.addEventListener('error',function(e){var t=e&&e.target;if(!t||t===window)return;var tag=String(t.tagName||'').toUpperCase();if(tag!=='SCRIPT'&&tag!=='LINK'&&tag!=='IMG')return;var attr=tag==='LINK'?'href':'src';var cur=t[attr]||(t.getAttribute&&t.getAttribute(attr))||'';var mapped=mapUrl(cur);if(!mapped||t.dataset&&t.dataset.cosmicFallbackTried)return;enable();if(tag==='SCRIPT'){var s=document.createElement('script');s.src=mapped;s.async=false;s.dataset.cosmicFallbackTried='1';if(t.parentNode)t.parentNode.insertBefore(s,t.nextSibling);else(document.body||document.head||document.documentElement).appendChild(s);}else{if(t.dataset)t.dataset.cosmicFallbackTried='1';t[attr]=mapped;}},true);})();</script>`;
  const head = /<head\b[^>]*>/i;
  if (head.test(html)) return html.replace(head, openHead => openHead + '\n' + snippet + '\n');
  const openHtml = /<html\b[^>]*>/i;
  if (openHtml.test(html)) return html.replace(openHtml, openTag => openTag + '<head>' + snippet + '</head>');
  return snippet + '\n' + html;
}

// Fork releases run on separate origins and never receive Cosmic credentials.
const COSMIC_SOURCE_ORIGINS = {
  geometry: 'https://cosmic-source-geometry-dash.v75ultimate.workers.dev',
  dice: 'https://cosmic-source-dicestack.v75ultimate.workers.dev',
};
const SYNCED_DICE_LAUNCHES = new Set([
  '/files/ebclient.html','/files/eaglercraft-26.2-r46-music.html','/ChromiumClient/ChromiumLauncher.html',
  '/files/Stratus_U2.html','/files/Reflex-0.0.2-1.8_WASM-GC_Offline_Download.html','/files/astraclient.html',
  '/files/Eaglercraft_1.14.4_WASM-GC_Offline_Download.html','/files/EaglercraftX_1.16_WASM-GC_Offline_Download.html',
  '/files/1.20.6-wasm.html','/files/1.21.11-wasm.html','/files/26.2.html','/files/26.3.html','/files/PrecisionOffline.html',
]);
async function preferCosmicSource(env, candidate, fallback) {
  if (!candidate || env.COSMIC_HOSTED_SOURCE_SYNC!=='enabled') return fallback;
  const target=new URL(candidate);
  const source=target.origin===COSMIC_SOURCE_ORIGINS.geometry?'geometry-dash':'dicestack';
  try {
    // The publication workflow probes the actual launch document. At launch,
    // use the small release manifest rather than a second transfer/probe of a
    // potentially 90 MB file hosted on a slow external backing server.
    const service=source==='geometry-dash'?env.COSMIC_SOURCE_GEOMETRY:env.COSMIC_SOURCE_DICESTACK;
    if (!service?.fetch) return fallback;
    const probe=await service.fetch(new Request(new URL('/__cosmic_revision',target)));
    if (!probe.ok || !/^application\/json\b/i.test(probe.headers.get('Content-Type')||'')) return fallback;
    const release=await probe.json();
    const path=target.pathname==='/'?'index.html':target.pathname.slice(1);
    if (release?.source===source && /^[0-9a-f]{40}$/.test(release.commit) &&
        Array.isArray(release.paths) && release.paths.includes(path)) return candidate;
  } catch {}
  return fallback;
}

function geometryCosmicShell(headers) {
  const nonce=base64url(crypto.getRandomValues(new Uint8Array(18)));
  const source=COSMIC_SOURCE_ORIGINS.geometry;
  const policy=`default-src 'none'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; img-src 'self'; script-src 'nonce-${nonce}'; frame-src ${source}; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Real Geometry Dash · Cosmic</title>
  <style nonce="${nonce}">html,body{margin:0;height:100%;background:#050b11;color:#ebfaff;font:600 14px system-ui}body{display:grid;grid-template-rows:auto minmax(0,1fr)}nav{display:flex;align-items:center;gap:8px;padding:6px 10px}nav a,nav button{font:inherit;color:#dff9ff;background:#132732;border:1px solid #548296;border-radius:8px;padding:7px 12px;text-decoration:none;cursor:pointer}nav a:focus-visible,nav button:focus-visible{outline:2px solid white;outline-offset:2px}iframe{display:block;border:0;width:100%;height:100%}body:has(#cosmic-panic-decoy) iframe{visibility:hidden}</style>
  <nav aria-label="Cosmic game controls"><a href="/pages/lessons/lessons.html">← Games</a><button id="geometry-panic" type="button" disabled>Panic</button><button id="geometry-mute" type="button" hidden aria-label="Mute game sound">🔊</button></nav>
  <iframe id="geometry-frame" title="Real Geometry Dash" src="${source}/play/v5" allow="fullscreen; gamepad" allowfullscreen referrerpolicy="no-referrer"></iframe>
  <script nonce="${nonce}" src="/scripts/cosmic-panic.js?v=panic-v1"></script>
  <script nonce="${nonce}" src="/scripts/cosmic-game-audio.js?v=1"></script>
  <script nonce="${nonce}">(()=>{
    const origin=${JSON.stringify(source)},frame=document.getElementById('geometry-frame'), button=document.getElementById('geometry-panic'), panic=window.CosmicPanic;
    window.CosmicGameAudio?.setupButton(document.getElementById('geometry-mute'),frame);
    if(!panic)return;
    const sync=()=>{
      const {key,url,mode}=panic.getConfig();
      frame.contentWindow?.postMessage({type:'cosmic-geometry-panic-key', key:mode==='decoy'||url?key:''},origin);
    };
    const trigger=()=>{
      const {url,mode}=panic.getConfig();
      if((mode==='decoy'||!url)&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
      button.focus();
      panic.trigger();
    };
    button.disabled=false;
    button.addEventListener('click',trigger);
    frame.addEventListener('load',sync);
    window.addEventListener('storage',sync);
    window.addEventListener('message',event=>{
      if(event.origin!==origin||event.source!==frame.contentWindow)return;
      if(event.data?.type==='cosmic-geometry-ready')sync();
      if(event.data?.type==='cosmic-geometry-panic'&&document.activeElement===frame){
        const {key,url,mode}=panic.getConfig();
        if(key&&(mode==='decoy'||url))trigger();
      }
    });
    sync();
  })();</script></html>`;
  return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':policy}});
}

// These game documents belong to their original hosts, not the Cosmic origin.
// Never retrieve or execute their HTML with Cosmic's account/storage privileges.
async function serveHostedGameLaunch(request, env, url, entrySessionOk) {
  if (request.method !== 'GET' || !/^\/pages\/lessons\/game-shell(?:\.html)?$/.test(url.pathname)) return null;
  let game;
  try { game = new URL(url.searchParams.get('game')); } catch { return null; }
  if (!['dicestack88.github.io','gd-webport.pages.dev'].includes(game.hostname)) return null;
  const legacy = new Map([
    ['https://dicestack88.github.io/geometrydash.html','https://gd-webport.pages.dev/'],
    ['https://dicestack88.github.io/Tuffclient','https://dicestack88.github.io/Tuffclient/files/1_1UT15/JS/'],
  ]);
  if (legacy.has(game.href)) game = new URL(legacy.get(game.href));
  const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
  if (!entrySessionOk) return new Response('Not found',{status:404,headers});
  let registered = game.protocol==='https:' && !game.port && !game.username && !game.password && !game.search && !game.hash;
  if (registered) {
    try {
      const response = await env.ASSETS.fetch(new Request(new URL('/pages/lessons/dicestack-games.json',url),{redirect:'manual'}));
      registered = response.ok && (await response.json()).some(row=>row.path===game.href);
    } catch { registered=false; }
  }
  if (!registered) return new Response('Hosted game not found',{status:404,headers});
  // Geometry Dash must never fall back to the unpatched standalone Webport.
  // A versioned URL also bypasses cached launch documents on existing devices.
  if(game.hostname==='gd-webport.pages.dev')return geometryCosmicShell(headers);
  const candidate=SYNCED_DICE_LAUNCHES.has(game.pathname) ? COSMIC_SOURCE_ORIGINS.dice+game.pathname : null;
  const destination=await preferCosmicSource(env,candidate,game.href);
  if (['iframe','frame'].includes(request.headers.get('Sec-Fetch-Dest'))) {
    const markup = '<!doctype html><meta charset="utf-8"><title>Open hosted game</title><a target="_top" rel="noreferrer" href="'+destination+'">Open the hosted game</a>';
    return new Response(markup,{headers:{...headers,'Content-Type':'text/html; charset=UTF-8','Content-Security-Policy':"default-src 'none'"}});
  }
  return new Response(null,{status:302,headers:{...headers,Location:destination}});
}

async function serveGameHtmlAsset(request, env) {
  if (request.method !== 'GET' || !env?.ASSETS?.fetch) return null;
  const url = new URL(request.url);

  // Only transform individual game documents. Do not alter the games catalog,
  // lesson launcher, settings pages, or other Cosmic UI.
  if (!/^\/pages\/lessons\/[^/]+\/.+\.html?$/i.test(url.pathname)) return null;

  const source = await env.ASSETS.fetch(new Request(url.href, {
    method: 'GET',
    headers: { 'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' },
    redirect: 'manual'
  }));
  if (!source.ok || !/text\/html/i.test(source.headers.get('Content-Type') || '')) {
    return assetResponse(source);
  }

  // Game HTML assets from lessons don't use shift-lock bridge (that's only for Rivals)
  const html = injectCosmicPageTools(injectCosmicProtections(injectCosmicNotificationToasts(injectCosmicAdSuppressor(injectCosmicCdnFailover(await source.text(), url.href), url.href), url.href), url.href), url.href);
  if (html === undefined || html === null) return assetResponse(source);

  const headers = new Headers(source.headers);
  headers.set('Content-Type', 'text/html; charset=UTF-8');
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Content-MD5');
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  headers.set('CDN-Cache-Control', 'no-store');
  headers.set('Pragma', 'no-cache');
  headers.set('Expires', '0');
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Content-MD5');

  return new Response(html, {
    status: source.status,
    statusText: source.statusText,
    headers
  });
}

async function serveHub(request, env) {
  if (!env?.ASSETS?.fetch) return null;
  const url = new URL(request.url);
  // Wrangler's canonical HTML URL omits .html. Apply the Entry handoff
  // on that route too, including after an asset redirect from the .html link.
  const hubPaths = new Set(['/pages/lessons/lessons', '/pages/lessons/lessons.html', '/apps/apps.html', '/cosmic-hub.html']);
  if (!hubPaths.has(url.pathname)) return null;

  const source = await env.ASSETS.fetch(new Request(url.href, {
    method: 'GET',
    headers: request.headers,
    redirect: 'manual'
  }));
  if (!source.ok) return assetResponse(source);

  let html = await source.text();
  // The server already verified this client's Entry session, so the page may
  // auto-advance past the access-code card without asking for the code again.
  if (await hasValidEntrySession(request, env)) {
    html = html.replace(/<head\b[^>]*>/i, openHead => openHead + '\n<script>window.__COSMIC_ENTRY_SESSION__=true;</script>');
  }
  const version = encodeURIComponent('cf-' + Date.now().toString(36));
  html = html.replace(/(<script\s+src=["'][^"']*\/scripts\/cosmic-hub\.js)(\?[^"']*)?(["'])/gi, `$1?build=${version}$3`);
  html = html.replace(/(<script\s+src=["'][^"']*\/scripts\/cosmic-hub-repair\.js)(\?[^"']*)?(["'])/gi, `$1?build=${version}$3`);
  html = html.replace(/(<script\s+src=["'][^"']*\/scripts\/cosmic-profile-widget\.js)(\?[^"']*)?(["'])/gi, `$1?build=${version}$3`);

  html = injectCosmicNotificationToasts(html, url.href);
  html = injectCosmicPageTools(injectCosmicProtections(html, url.href), url.href);
  const headers = new Headers(source.headers);
  headers.set('Content-Type', 'text/html; charset=UTF-8');
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  headers.delete('Content-MD5');
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  headers.set('CDN-Cache-Control', 'no-store');
  headers.set('Pragma', 'no-cache');
  headers.set('Expires', '0');
  return new Response(html, { status: source.status, statusText: source.statusText, headers });
}

const COSMIC_DUCKMAIL_ORIGIN = 'https://api.duckmail.sbs';
const COSMIC_MAILTM_ORIGIN = 'https://api.mail.tm';

function mailRelayCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const h = new Headers({
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, X-Cosmic-Username, X-Cosmic-Device, X-Cosmic-Mail-Secret',
    'Cache-Control': 'no-store'
  });
  if (origin && (ALLOWED_ORIGINS.has(origin) || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin))) {
    h.set('Access-Control-Allow-Origin', origin);
    if (ALLOWED_ORIGINS.has(origin)) h.set('Access-Control-Allow-Credentials', 'true');
    h.set('Vary', 'Origin');
  }
  return h;
}

function mailAutoBackupEnabled(env) {
  return env?.COSMIC_MAIL_AUTO_BACKUP === 'enabled';
}

function cloudAutoBackupEnabled(env) {
  return env?.COSMIC_CLOUD_AUTO_BACKUP === 'enabled';
}

function mailAutoBackupConfig(env) {
  try {
    const u = new URL(String(env?.COSMIC_SUPABASE_URL || ''));
    const key = typeof env?.COSMIC_SUPABASE_SECRET_KEY === 'string' ? env.COSMIC_SUPABASE_SECRET_KEY.trim() : '';
    if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname) || u.port || u.pathname !== '/' || u.search || u.hash || u.username || u.password || !key.startsWith('sb_secret_')) return null;
    return { base:u.origin + '/rest/v1/', key };
  } catch { return null; }
}

// Owner-triggered, non-destructive Mail export. This is deliberately not
// advertised as live failover: the scan is not a transaction across pages.
async function mailBackupCursor(payload, secret) {
  const encoded = base64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey('cosmic-mail-backup-v1:' + secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded)));
  return encoded + '.' + base64url(sig);
}

async function readMailBackupCursor(token, secret) {
  try {
    if (typeof token !== 'string' || token.length > 2048) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const key = await hmacKey('cosmic-mail-backup-v1:' + secret);
    if (!(await crypto.subtle.verify('HMAC', key, bytesFromBase64url(parts[1]), new TextEncoder().encode(parts[0])))) return null;
    const value = JSON.parse(new TextDecoder().decode(bytesFromBase64url(parts[0])));
    if (!value || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.id) ||
        !['account','message'].includes(value.kind) || !Number.isSafeInteger(value.after) || value.after < 0 ||
        !Number.isSafeInteger(value.exp) || value.exp <= Date.now()) return null;
    return value;
  } catch { return null; }
}

async function handleCosmicBackupProbe(request, env, kind) {
  if (request.method !== 'POST') return jsonResponse(request, {ok:false,error:'method-not-allowed'},405);
  if (!/^Bearer \S+$/.test(request.headers.get('Authorization') || '') || !(await verifyAdminSession(request, env))) {
    return jsonResponse(request, {ok:false,error:'unauthorized'},401);
  }
  const config = mailAutoBackupConfig(env);
  if (!config) return jsonResponse(request, {ok:false,error:'supabase-not-configured'},503);
  try {
    const headers = {apikey:config.key,'Content-Type':'application/json'};
    // An empty batch exercises gateway credentials and the RPC's execute
    // permission without inserting, updating, or deleting any mailbox data.
    const probe = await fetch(config.base + (kind === 'cloud' ? 'rpc/cosmic_cloud_backup_apply' : 'rpc/cosmic_mail_backup_apply'), {
      method:'POST',headers,body:JSON.stringify({p_source:crypto.randomUUID(),p_events:[]}),signal:AbortSignal.timeout(15000)
    });
    if (!probe.ok) throw new Error('rpc');
    const read = await fetch(config.base + (kind === 'cloud' ? 'cosmic_cloud_backup_current' : 'cosmic_mail_backup_current') + '?select=source_id&limit=0', {
      method:'GET',headers,signal:AbortSignal.timeout(15000)
    });
    if (!read.ok) throw new Error('read');
    return jsonResponse(request, {ok:true,checked:'credentials-rpc-and-read-only',writeVerified:false});
  } catch {
    // Never disclose provider responses, credentials, project configuration or mail.
    return jsonResponse(request, {ok:false,error:'supabase-probe-failed'},503);
  }
}

// Owner-only, read-only evidence that the current Cloud replica namespace
// contains at least one non-deleted record. This does not compare all rows or
// prove recoverability; no user record or identifier is returned to the caller.
async function handleCosmicCloudBackupVerify(request, env) {
  if (request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
  if (!/^Bearer \S+$/.test(request.headers.get('Authorization') || '') || !(await verifyAdminSession(request, env))) {
    return jsonResponse(request,{ok:false,error:'unauthorized'},401);
  }
  const config = mailAutoBackupConfig(env);
  if (!config) return jsonResponse(request,{ok:false,error:'supabase-not-configured'},503);
  try {
    const id = env.USERNAME_REGISTRY.idFromName('global');
    const statusResponse = await env.USERNAME_REGISTRY.get(id).fetch(new Request('https://registry.internal/cloud-backup/status'));
    if (!statusResponse.ok) throw new Error('source');
    const status = await statusResponse.json();
    if (!status.ok || !status.enabled) return jsonResponse(request,{ok:false,error:'backup-disabled'},409);
    const source = String(status.sourceId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(source)) throw new Error('source');
    const response = await fetch(config.base + 'cosmic_cloud_backup_current?select=source_id&source_id=eq.' + source + '&deleted=eq.false&limit=1', {
      method:'GET',headers:{apikey:config.key},signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('replica');
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length > 1 || rows.some(row => row.source_id !== source)) throw new Error('replica');
    return jsonResponse(request,{ok:true,hasCurrentRecords:rows.length === 1,scanAndQueueDrained:status.tablesBackfilled === status.tableCount && status.pending === 0});
  } catch { return jsonResponse(request,{ok:false,error:'backup-verification-unavailable'},503); }
}

async function handleCosmicCloudBackupControl(request, env, action) {
  const method = action === 'status' ? 'GET' : 'POST';
  if (request.method !== method) return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
  if (!/^Bearer \S+$/.test(request.headers.get('Authorization') || '') || !(await verifyAdminSession(request, env))) {
    return jsonResponse(request,{ok:false,error:'unauthorized'},401);
  }
  try {
    const id = env.USERNAME_REGISTRY.idFromName('global');
    const response = await env.USERNAME_REGISTRY.get(id).fetch(new Request('https://registry.internal/cloud-backup/' + action,{method}));
    return jsonResponse(request,await response.json(),response.status);
  } catch { return jsonResponse(request,{ok:false,error:'backup-control-unavailable'},503); }
}

async function handleCosmicMailBackupControl(request, env, action) {
  const expectedMethod = action === 'status' ? 'GET' : 'POST';
  if (request.method !== expectedMethod) return jsonResponse(request, {ok:false,error:'method-not-allowed'},405);
  if (!/^Bearer \S+$/.test(request.headers.get('Authorization') || '') || !(await verifyAdminSession(request, env))) {
    return jsonResponse(request, {ok:false,error:'unauthorized'},401);
  }
  try {
    const id = env.USERNAME_REGISTRY.idFromName('global');
    const response = await env.USERNAME_REGISTRY.get(id).fetch(new Request('https://registry.internal/mail/backup-' + action, {method:expectedMethod}));
    return jsonResponse(request, await response.json(), response.status);
  } catch { return jsonResponse(request, {ok:false,error:'backup-control-unavailable'},503); }
}

async function handleCosmicMailBackup(request, env) {
  if (request.method !== 'POST') return jsonResponse(request, { ok: false, error: 'method-not-allowed' }, 405);
  // A bearer token is mandatory: do not permit cross-site form submissions
  // using the SameSite=None admin cookie alone.
  if (!/^Bearer \S+$/.test(request.headers.get('Authorization') || '') || !(await verifyAdminSession(request, env))) {
    return jsonResponse(request, { ok: false, error: 'unauthorized' }, 401);
  }
  let base;
  try {
    const u = new URL(String(env.COSMIC_SUPABASE_URL || ''));
    if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(u.hostname) || u.port || u.pathname !== '/' || u.search || u.hash || u.username || u.password) throw new Error();
    base = u.origin + '/rest/v1/';
  } catch { return jsonResponse(request, { ok: false, error: 'supabase-not-configured' }, 503); }
  const secret = typeof env.COSMIC_SUPABASE_SECRET_KEY === 'string' ? env.COSMIC_SUPABASE_SECRET_KEY.trim() : '';
  if (!secret.startsWith('sb_secret_')) return jsonResponse(request, { ok: false, error: 'supabase-not-configured' }, 503);
  let body;
  try { body = await request.json(); } catch { return jsonResponse(request, { ok: false, error: 'invalid-json' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonResponse(request, { ok: false, error: 'invalid-json' }, 400);
  const supplied = Object.prototype.hasOwnProperty.call(body, 'cursor');
  let cursor = supplied ? await readMailBackupCursor(body.cursor, env.COSMIC_ADMIN_PASSWORD) : null;
  if (supplied && !cursor) return jsonResponse(request, { ok: false, error: 'invalid-cursor' }, 400);

  async function supabase(path, method, data, prefer) {
    const response = await fetch(base + path, {
      method, headers: { apikey: secret, 'Content-Type': 'application/json', Prefer: prefer || 'return=minimal' },
      body: JSON.stringify(data), signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw new Error('backup-storage-error');
  }
  try {
    if (!cursor) {
      cursor = { id: crypto.randomUUID(), kind: 'account', after: 0, exp: Date.now() + 24 * 60 * 60 * 1000 };
      await supabase('cosmic_mail_backup_runs', 'POST', { id: cursor.id, state: 'scanning' });
    }
    const id = env.USERNAME_REGISTRY.idFromName('global');
    const source = await env.USERNAME_REGISTRY.get(id).fetch(new Request('https://registry.internal/mail/backup-page', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: cursor.kind, after: cursor.after })
    }));
    if (!source.ok) throw new Error('backup-source-error');
    const page = await source.json();
    if (!page.ok || !Array.isArray(page.rows) || page.rows.length > (cursor.kind === 'account' ? 25 : 1)) throw new Error('backup-source-error');
    if (page.rows.length) {
      let last = cursor.after;
      const records = page.rows.map((row) => {
        const rowid = row.backup_rowid;
        if (!Number.isSafeInteger(rowid) || rowid <= last) throw new Error('backup-source-error');
        last = rowid;
        const { backup_rowid, ...payload } = row;
        return { backup_id: cursor.id, kind: cursor.kind, source_rowid: rowid, payload };
      });
      // Replaying the same cursor cannot overwrite already copied records.
      await supabase('cosmic_mail_backup_rows?on_conflict=backup_id,kind,source_rowid', 'POST', records, 'resolution=ignore-duplicates,return=minimal');
      cursor.after = last;
    } else if (cursor.kind === 'account') {
      cursor.kind = 'message';
      cursor.after = 0;
    } else {
      await supabase('cosmic_mail_backup_runs?id=eq.' + cursor.id, 'PATCH', { state: 'scan_complete', completed_at: new Date().toISOString() });
      return jsonResponse(request, { ok: true, complete: true, backupId: cursor.id, consistency: 'non-atomic-scan' });
    }
    return jsonResponse(request, { ok: true, complete: false, backupId: cursor.id, cursor: await mailBackupCursor(cursor, env.COSMIC_ADMIN_PASSWORD) });
  } catch {
    // No upstream bodies, secrets, or mailbox contents in browser errors/logs.
    return jsonResponse(request, { ok: false, error: 'mail-backup-failed', retryable: supplied }, 503);
  }
}

async function handleCosmicMailApi(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: mailRelayCorsHeaders(request) });
  }
  const subPath = url.pathname.slice('/api/mail'.length) || '/';
  const allowedPaths = new Set(['/register', '/send', '/messages', '/directory', '/agentmail-check']);
  if (!allowedPaths.has(subPath)) {
    const h = mailRelayCorsHeaders(request);
    h.set('Content-Type', 'application/json');
    return new Response(JSON.stringify({ ok: false, error: 'not-found' }), { status: 404, headers: h });
  }
  try {
    const target = new URL('/mail' + subPath, request.url);
    target.search = url.search;
    const headers = new Headers(request.headers);
    const id = env.USERNAME_REGISTRY.idFromName('global');
    const upstream = await env.USERNAME_REGISTRY.get(id).fetch(new Request(target, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body
    }));
    const outHeaders = mailRelayCorsHeaders(request);
    outHeaders.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
    return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
  } catch (err) {
    const h = mailRelayCorsHeaders(request);
    h.set('Content-Type', 'application/json');
    return new Response(JSON.stringify({ ok: false, error: 'cosmic-mail-unavailable' }), { status: 503, headers: h });
  }
}

async function handleCosmicMailRelay(request, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: mailRelayCorsHeaders(request) });
  }
  if (!['GET', 'POST', 'PATCH', 'DELETE', 'HEAD'].includes(request.method)) {
    return new Response(JSON.stringify({ ok: false, error: 'method-not-allowed' }), {
      status: 405,
      headers: (() => {
        const h = mailRelayCorsHeaders(request);
        h.set('Content-Type', 'application/json');
        return h;
      })()
    });
  }
  const suffixPath = url.pathname.slice('/api/mail-relay'.length) || '/';
  if (suffixPath.includes('..') || suffixPath.includes('\\')) {
    return new Response(JSON.stringify({ ok: false, error: 'invalid-path' }), {
      status: 400,
      headers: (() => {
        const h = mailRelayCorsHeaders(request);
        h.set('Content-Type', 'application/json');
        return h;
      })()
    });
  }
  const suffix = suffixPath + (url.search || '');
  const forwardHeaders = new Headers();
  for (const name of ['accept', 'content-type', 'authorization']) {
    const val = request.headers.get(name);
    if (val) forwardHeaders.set(name, val);
  }
  if (!forwardHeaders.has('accept')) forwardHeaders.set('accept', 'application/json');
  forwardHeaders.set('user-agent', 'Cosmic-Mail-Relay/1.0');

  let bodyBuffer = null;
  if (request.method === 'POST' || request.method === 'PATCH') {
    bodyBuffer = await request.arrayBuffer();
  }

  let targetUrl;
  if (suffixPath === '/duck' || suffixPath.startsWith('/duck/')) {
    const duckPath = suffixPath.slice('/duck'.length) || '/';
    targetUrl = COSMIC_DUCKMAIL_ORIGIN + duckPath + (url.search || '');
  } else {
    targetUrl = COSMIC_MAILTM_ORIGIN + suffix;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body: bodyBuffer ? bodyBuffer.slice(0) : undefined,
      signal: controller.signal
    });
    const outHeaders = mailRelayCorsHeaders(request);
    const ct = upstream.headers.get('content-type');
    if (ct) outHeaders.set('Content-Type', ct);
    const cd = upstream.headers.get('content-disposition');
    if (cd) outHeaders.set('Content-Disposition', cd);
    outHeaders.set('Cache-Control', 'no-store');
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: outHeaders });
  } catch (err) {
    const h = mailRelayCorsHeaders(request);
    h.set('Content-Type', 'application/json');
    return new Response(JSON.stringify({ ok: false, error: 'mail-relay-unreachable', detail: String(err?.message || 'upstream failed') }), {
      status: 502,
      headers: h
    });
  } finally {
    clearTimeout(timer);
  }
}

// Search uses fixed public endpoints and returns only text and validated links.
// Do not forward client headers/cookies or accept arbitrary fetch destinations.
async function cosmicPrxySearchRead(url, accept, signal) {
  const agent='CosmicSearch/1.0 (https://github.com/Ultimate-Guy/cosmic)';
  const response=await fetch(url,{redirect:'error',signal,headers:{Accept:accept,'User-Agent':agent,'Api-User-Agent':agent}});
  if(!response.ok||!response.body)throw new Error('search-upstream-unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let text='',bytes=0;
  try{
    for(;;){
      const {value,done}=await reader.read();if(done)return text+decoder.decode();
      bytes+=value.byteLength;
      if(bytes>262144){await reader.cancel();throw new Error('search-response-too-large');}
      text+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock();}
}
async function handleMusicCatalog(request, env, url) {
  const reply = (body, status = 200) => Response.json(body, {status, headers: {
    'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff',
  }});
  if (!(await hasValidEntrySession(request, env))) return reply({ok:false,error:'not-found'},404);
  if (request.method !== 'GET') return reply({ok:false,error:'method-not-allowed'},405);
  const q = (url.searchParams.get('q') || '').trim();
  if (!q || q.length > 120 || /[\u0000-\u001f\u007f]/.test(q)) return reply({ok:false,error:'invalid-query'},400);
  // Public metadata only. Never request streams, provider credentials, session tokens or arbitrary URLs.
  const target = new URL('https://apiv2.monochrome.st/catalog/search/tracks');
  target.search = new URLSearchParams({q,limit:'16'});
  try {
    const raw = JSON.parse(await cosmicPrxySearchRead(target, 'application/json', AbortSignal.timeout(6500)));
    if (!Array.isArray(raw.tracks)) throw new Error('missing-tracks');
    const ids = new Set(), tracks = [];
    const label = (value, size) => typeof value === 'string' ? value.trim().slice(0,size) : '';
    for (const row of raw.tracks.slice(0,32)) {
      const id = row?.trackId ?? row?.id;
      const title = label(row?.title,180);
      if (typeof id !== 'string' || !/^(?:\d{1,25}|x:[A-Za-z0-9_-]{1,128})$/.test(id) || !title || ids.has(id)) continue;
      if (row.playable === false) continue;
      const artist = Array.isArray(row.artistNames) ? label(row.artistNames.slice(0,5).map(name=>label(name,80)).filter(Boolean).join(', '),240) : '';
      const album = label(row.albumTitle,180);
      const duration = Number.isSafeInteger(row.duration) && row.duration > 0 && row.duration <= 86400000 ? row.duration : 0;
      const artwork = typeof row.artwork==='string' && /^https:\/\/apiv2\.monochrome\.st\/default\/proxy\/mi\/[A-Za-z0-9_-]{1,1024}\.(?:jpe?g|png|webp)$/.test(row.artwork) ? row.artwork : '';
      ids.add(id);tracks.push({id,title,artist,explicit:row.explicit === true,...(album ? {album} : {}),...(duration ? {duration} : {}),...(artwork ? {artwork} : {})});
      if (tracks.length === 16) break;
    }
    return reply({ok:true,tracks});
  } catch {
    return reply({ok:false,error:'catalog-unavailable'},502);
  }
}
async function handleMusicDownloadConfig(request,env) {
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
  if(!await hasValidEntrySession(request,env))return new Response(null,{status:404,headers});
  if(request.method!=='GET')return new Response(null,{status:405,headers});
  // This is an independently provisioned public site key, not a session or secret.
  const key=env.COSMIC_MONOCHROME_TURNSTILE_SITE_KEY;
  return Response.json({playbackSiteKey:typeof key==='string'&&/^[0-9A-Za-z_-]{12,80}$/.test(key)?key:null},{headers});
}
async function handleMusicLibrary(request,env,url) {
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
  if(!await hasValidEntrySession(request,env))return new Response(null,{status:404,headers});
  const library=url.pathname==='/api/music/library';
  const id=/^\/api\/music\/recording\/([a-z0-9][a-z0-9-]{0,63})\/([a-f0-9]{40})$/.exec(url.pathname);
  if(!library&&!id)return new Response(null,{status:410,headers});
  if(request.method!=='GET')return new Response(null,{status:405,headers});
  try{
    const path=library?'/library':`/recording/${id[1]}/${id[2]}`;
    const upstream=await env.COSMIC_SOURCE_MUSIC?.fetch(new Request(new URL(path,'https://cosmic-source-music.v75ultimate.workers.dev')));
    if(library){
      // An old source deployment returns the old frontend, never expose its HTML.
      if(!upstream?.ok||!/^application\/json\b/i.test(upstream.headers.get('Content-Type')||''))return Response.json({ok:true,tracks:[]},{headers});
      const data=await upstream.json();
      if(data?.ok===true&&Array.isArray(data.tracks))return Response.json({ok:true,tracks:data.tracks},{headers});
    }else if(upstream?.ok&&/^audio\/(?:flac|mpeg|mp4|wav|ogg|aac|webm)$/.test(upstream.headers.get('Content-Type')||'')){
      const length=Number(upstream.headers.get('Content-Length'));
      if(length>0&&length<=96*1024*1024)return new Response(upstream.body,{headers:{...headers,'Content-Type':upstream.headers.get('Content-Type'),'Content-Length':String(length),'Content-Disposition':'attachment'}});
    }else if(upstream?.status===404)return new Response(null,{status:404,headers});
  }catch {}
  return new Response(null,{status:502,headers});
}
function cosmicPrxySearchText(value) {
  const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  return String(value||'').replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/,'$1').replace(/&(#(?:x[\da-f]+|\d+)|amp|lt|gt|quot|apos);/gi,(full,code)=>{
    if(code[0]!=='#')return entities[code.toLowerCase()]||full;
    const number=code[1]?.toLowerCase()==='x'?parseInt(code.slice(2),16):Number(code.slice(1));
    return number>0&&number<=0x10ffff?String.fromCodePoint(number):full;
  }).trim();
}
function cosmicPrxySearchResults(items) {
  const results=[],seen=new Set();
  for(const item of items){
    try{
      const url=new URL(item.url);
      const title=String(item.title||'').trim().slice(0,240);
      if(!title||!['https:','http:'].includes(url.protocol)||url.username||url.password||url.href.length>2000||seen.has(url.href))continue;
      seen.add(url.href);results.push({title,url:url.href});
      if(results.length>=12)break;
    }catch(_){}
  }
  return results;
}
// Stable entry points; DogeHub allocates its Scramjet route at navigation time.
const COSMIC_PRXY_DAILY_APPS=new Map([
  ['?game=krillion',{name:'Krillion.io',target:'http://krillion.io/'}],
  ['?game=nokrillion',{name:'NoKrillion (Official)',target:'http://playdaily.org/noillirk'}]
]);
const COSMIC_PRXY_CHECK_PATH='/apps/cosmic-pr-xy/session-check.html';
const COSMIC_PRXY_CDN_ANCESTOR='https://cdn.jsdelivr.net';
const COSMIC_DOGEHUB_COPY='Ultimate-Guy/dogehub-staticv2';
const COSMIC_DOGEHUB_FRAME_BASE=`https://cdn.jsdelivr.net/gh/${COSMIC_DOGEHUB_COPY}`;
const COSMIC_DOGEHUB_FRAME=`${COSMIC_DOGEHUB_FRAME_BASE}@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg`;
const COSMIC_DOGEHUB_MAIN=`${COSMIC_DOGEHUB_FRAME_BASE}@main/index.svg`;
const COSMIC_DOGEHUB_ALLOWED_FRAMES=new Set([
  COSMIC_DOGEHUB_FRAME,
  `${COSMIC_DOGEHUB_FRAME_BASE}@86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg`,
  `${COSMIC_DOGEHUB_FRAME_BASE}@c1709d73b3d13e352e222bac4e98dc0486dad839/index.svg`,
  `${COSMIC_DOGEHUB_FRAME_BASE}@0b0da010966226a94147d6fcb54f6577d7a4c0eb/index.svg`,
  COSMIC_DOGEHUB_MAIN,
  `${COSMIC_DOGEHUB_FRAME_BASE}@cca11018c097d5dc4aa0ea4a080262618c96e580/index.svg`
]);
const COSMIC_RETIRED_PRXY_ORIGIN='https://cosmicpr0xy.p-5778.workers.dev';
const COSMIC_RETIRED_PRXY_GAME_ORIGIN='https://cosmicpr0xy.v75ultimate.workers.dev';
const COSMIC_PRXY_APP_ANCESTOR='https://cosmicv2.v75ultimate.workers.dev';
const COSMIC_PRXY_STATUS_COOKIE='__Secure-cosmic_prxy_status';
const COSMIC_PRXY_STATUS_AGE=30*24*60*60;
const COSMIC_PRXY_STATUS_ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Only the reviewed launcher uses this binding; previous pins remain exact rollback paths.
function cosmicPrxyWorkerUrl(env,origin) {
  if (typeof env.COSMIC_PRXY_WORKER_URL!=='string') return null;
  try {
    const url=new URL(env.COSMIC_PRXY_WORKER_URL.trim());
    if (url.protocol!=='https:' || url.username || url.password || url.hash || url.port ||
        url.origin===origin || url.origin===COSMIC_PRXY_APP_ANCESTOR ||
        url.origin===COSMIC_RETIRED_PRXY_ORIGIN || url.origin===COSMIC_RETIRED_PRXY_GAME_ORIGIN || url.origin===COSMIC_PRXY_CDN_ANCESTOR) return null;
    return url;
  } catch (_) { return null; }
}

function cosmicDogeHubPages() {
  return [{origin:'https://ultimate-guy.github.io',repo:'dogehub-staticv2'}];
}
function cosmicPrxyStatusCookie(value,maxAge) {
  return `${COSMIC_PRXY_STATUS_COOKIE}=${value}; Path=${COSMIC_PRXY_CHECK_PATH}; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=None`;
}
function cosmicPrxyStatusKey(env) {
  const secret=env.COSMIC_ADMIN_PASSWORD;
  return typeof secret==='string' && secret ? hmacKey('cosmic-prxy-status-v1:'+secret) : null;
}
async function withCosmicPrxyStatusCookie(request,response,env) {
  // Set the status cookie only after a successful first-party password login.
  // The bearer token stays in the existing same-origin login response, never
  // in this cookie or in the embeddable document.
  if (response.status!==200 || request.headers.get('Origin')!==new URL(request.url).origin) return response;
  try {
    const key=await cosmicPrxyStatusKey(env);
    if (!key) return response;
    const login=await response.clone().json();
    const id=login?.session?.id;
    if (login?.ok!==true || typeof id!=='string' || !COSMIC_PRXY_STATUS_ID.test(id)) return response;
    const payload=id+'.'+(Math.floor(Date.now()/1000)+COSMIC_PRXY_STATUS_AGE);
    const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(payload));
    response.headers.append('Set-Cookie',cosmicPrxyStatusCookie(payload+'.'+base64url(new Uint8Array(signature)),COSMIC_PRXY_STATUS_AGE));
  } catch (_) { /* Optional status must not break normal sign-in. */ }
  return response;
}
const COSMIC_PRXY_SIGNED_OUT=Object.freeze({signedIn:false,allowAutoCloak:false});
async function readCosmicPrxyStatusSession(request,env) {
  const match=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)__Secure-cosmic_prxy_status=([a-f0-9-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})(?=;|$)/);
  if (!match || !COSMIC_PRXY_STATUS_ID.test(match[1]) || Number(match[2])<=Math.floor(Date.now()/1000)) return COSMIC_PRXY_SIGNED_OUT;
  let timer;
  try {
    const key=await cosmicPrxyStatusKey(env);
    if(!key || !await crypto.subtle.verify('HMAC',key,bytesFromBase64url(match[3]),new TextEncoder().encode(match[1]+'.'+match[2]))) return COSMIC_PRXY_SIGNED_OUT;
    const registry=env.USERNAME_REGISTRY;
    return await Promise.race([
      registry.get(registry.idFromName('global')).fetch(new Request('https://internal/prxy-status-session',{method:'POST',body:match[1]})).then(response=>response.status===204
        ? {signedIn:true,allowAutoCloak:response.headers.get('X-Cosmic-Prxy-Allow-Auto-Cloak')==='1'}
        : COSMIC_PRXY_SIGNED_OUT),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(COSMIC_PRXY_SIGNED_OUT),1500);})
    ]);
  } catch (_) { return COSMIC_PRXY_SIGNED_OUT; }
  finally { clearTimeout(timer); }
}
function isCurrentCosmicPrxyTarget(target) {
  if (target===COSMIC_DOGEHUB_MAIN || target===COSMIC_DOGEHUB_FRAME) return true;
  try {
    const url=new URL(target);
    // Only the old app root is an app bookmark. Do not pretend legacy
    // destination links can be translated by the companion launcher.
    return url.origin===COSMIC_RETIRED_PRXY_ORIGIN || url.href===COSMIC_RETIRED_PRXY_GAME_ORIGIN+'/';
  } catch (_) { return false; }
}
function cosmicPrxyLauncherError(request,status,message) {
  return new Response(request.method==='HEAD'?null:message,{status,headers:{
    'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
  }});
}
// Runs inside the Cosmic-owned popup. Only the exact sandboxed Worker child
// may announce readiness; the opener separately authenticates this window.
const COSMIC_PRXY_POPUP_BRIDGE=String.raw`function cosmicPrxyPopupBridge(workerOrigin,parentOrigin,requestId) {
  const frame=document.getElementById('cosmic-cloak-worker');
  const ready=event=>{
    if(!event.isTrusted || event.origin!==workerOrigin || event.source!==frame.contentWindow ||
      event.data?.type!=='dogehub-cloak-shell-ready') return;
    window.removeEventListener('message',ready);
    window.opener?.postMessage({type:'cosmic-prxy-popup-ready',requestId},parentOrigin);
  };
  window.addEventListener('message',ready);
}`;

// Serialized into the configured Cosmic launcher; no user-provided URL or
// client-stored account identity is consumed here.
// Keep this as literal browser code: bundler helpers are not in the document.
const COSMIC_PRXY_PARENT_HANDOFF=String.raw`function cosmicPrxyParentHandoff(config,popupBridge) {
  if (window!==window.top) return;
  const frame=document.getElementById('appframe');
  const prompt=document.getElementById('prxy-cloak-prompt');
  const message=document.getElementById('prxy-cloak-message');
  const openButton=document.getElementById('prxy-cloak-open');
  const cancelButton=document.getElementById('prxy-cloak-cancel');
  const fallback=document.getElementById('prxy-cloak-fallback');
  const workerOrigin=new URL(config.shell).origin;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let active=null;
  function reply(request,status) {
    frame.contentWindow?.postMessage({type:'dogehub-cloak-parent-result',requestId:request.id,status},workerOrigin);
  }
  async function entitled() {
    try {
      const res=await fetch(config.check,{method:'POST',credentials:'same-origin',cache:'no-store',
        redirect:'error',signal:AbortSignal.timeout(2200)});
      return res.ok && (await res.json()).allowAutoCloak===true;
    } catch (_) { return false; }
  }
  function clear(request,close) {
    clearTimeout(request.timeout);
    clearInterval(request.watch);
    if(request.blob)URL.revokeObjectURL(request.blob);
    if(close)try{request.popup?.close();}catch(_){}
    if(active===request)active=null;
    prompt.hidden=true;
  }
  function stop(request,status) {
    if(active!==request)return;
    clear(request,true);
    reply(request,status);
  }
  function bridgeScript(request) {
    return '('+popupBridge.toString()+')('+[workerOrigin,location.origin,request.id].map(value=>JSON.stringify(value)).join(',')+');';
  }
  const popupCss='html,body,iframe{box-sizing:border-box;width:100%;height:100%;margin:0;border:0;background:#050b11}iframe{display:block}';
  const sandbox='allow-scripts allow-same-origin allow-top-navigation-by-user-activation';
  function popupHtml(request) {
    // Use only fixed configuration plus the validated UUID. Include a
    // restrictive policy for the new document without broadening any iframe.
    const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const policy="default-src 'none'; script-src 'nonce-"+config.nonce+"'; style-src 'nonce-"+config.nonce+"'; frame-src "+workerOrigin+"; base-uri 'none'; form-action 'none'";
    return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<meta http-equiv="Content-Security-Policy" content="'+escape(policy)+'"><meta name="referrer" content="no-referrer"><title>Cosmic Pr-xy</title>'+
      '<style nonce="'+config.nonce+'">'+popupCss+'</style>'+
      '<iframe id="cosmic-cloak-worker" title="Cosmic Pr-xy" sandbox="'+sandbox+'" src="'+escape(config.shell)+'"></iframe>'+
      '<script nonce="'+config.nonce+'">'+bridgeScript(request)+'</scr'+'ipt></html>';
  }
  window.addEventListener('message',async event=>{
    if(!event.isTrusted)return;
    const data=event.data;
    if (event.source===frame.contentWindow && event.origin===workerOrigin && data?.type==='dogehub-cloak-parent-request') {
      if(active || !['blank','blob'].includes(data.mode) || typeof data.requestId!=='string' ||
        !uuid.test(data.requestId) || Object.keys(data).length!==3)return;
      const request=active={id:data.requestId,mode:data.mode,phase:'checking'};
      const allowed=await entitled();
      if(active!==request)return;
      if(!allowed){stop(request,'failed');return;}
      request.phase='prompted';
      request.timeout=setTimeout(()=>stop(request,'cancelled'),115000);
      message.textContent='Open Cosmic Pr-xy in '+(request.mode==='blank'?'About:Blank':'Blob')+'?';
      fallback.hidden=true;
      openButton.hidden=false;
      cancelButton.hidden=false;
      prompt.hidden=false;
      reply(request,'prompted');
      return;
    }
    const request=active;
    if (!request || request.phase!=='opening' || event.source!==request.popup || event.origin!==location.origin ||
        data?.type!=='cosmic-prxy-popup-ready' || data.requestId!==request.id) return;
    request.phase='verifying';
    const allowed=await entitled();
    if(active!==request)return;
    if(!allowed || request.popup.closed){stop(request,'failed');return;}
    try{request.popup.opener=null;}catch(_){}
    clear(request,false);
    // The top-level tab can navigate itself. If navigation is blocked or
    // cancelled by the browser, preserve the working popup and offer a link.
    const showFallback=()=>{
      if(active)return;
      message.textContent='Cosmic Pr-xy is ready in the new tab. You can leave this tab using the link below.';
      openButton.hidden=true;
      cancelButton.hidden=true;
      fallback.hidden=false;
      prompt.hidden=false;
      reply(request,'navigation-blocked');
    };
    try{location.replace(fallback.href);setTimeout(showFallback,1500);}catch(_){showFallback();}
  });
  openButton.addEventListener('click',async event=>{
    const request=active;
    if(!event.isTrusted || !navigator.userActivation?.isActive || request?.phase!=='prompted')return;
    // Reserve a window synchronously, but don't load the Worker shell until
    // the server rechecks entitlement (which may have changed since prompt).
    try{request.popup=window.open('about:blank','_blank');}catch(_){}
    if(!request.popup || request.popup.closed){stop(request,'blocked');return;}
    request.phase='authorizing';
    openButton.hidden=true;
    message.textContent='Opening Cosmic Pr-xy…';
    clearTimeout(request.timeout);
    request.timeout=setTimeout(()=>stop(request,'failed'),20000);
    request.watch=setInterval(()=>{if(request.popup.closed)stop(request,'cancelled');},200);
    const allowed=await entitled();
    if(active!==request)return;
    if(!allowed || request.popup.closed){stop(request,'failed');return;}
    request.phase='opening';
    try {
      if(request.mode==='blank'){
        // document.open() can copy the opener's URL into the blank tab.
        // Build the inherited-origin document directly so it stays about:blank.
        const doc=request.popup.document;
        doc.title='Cosmic Pr-xy';
        const style=doc.createElement('style');
        style.nonce=config.nonce;style.textContent=popupCss;doc.head.append(style);
        const child=doc.createElement('iframe');
        child.id='cosmic-cloak-worker';child.title='Cosmic Pr-xy';child.referrerPolicy='no-referrer';
        child.setAttribute('sandbox',sandbox);
        doc.body.append(child);
        const script=doc.createElement('script');
        script.nonce=config.nonce;script.textContent=bridgeScript(request);doc.body.append(script);
        child.src=config.shell;
      }else{
        request.blob=URL.createObjectURL(new Blob([popupHtml(request)],{type:'text/html'}));
        request.popup.location.replace(request.blob);
      }
    } catch (_) { stop(request,'failed'); }
  });
  cancelButton.addEventListener('click',event=>{if(event.isTrusted&&active)stop(active,'cancelled');});
  window.addEventListener('pagehide',()=>{if(active)clear(active,true);});
}`;

function cosmicDogeHubLauncher(request,env,frame,{fromApps=false,dailyApp=null}={}) {
  // Only this one public launcher bypasses page injection and the outer Apps
  // gate. The DogeHub engine still asks Cosmic to verify account plus Entry.
  const source=new URL(frame);
  // The canonical launcher link stays stable. A configured wrapper must load
  // the one reviewed @main DogeHub path (checked by the release browser probe).
  const frameAttribute=source.href.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nonce=base64url(crypto.getRandomValues(new Uint8Array(18)));
  const launcherOrigin=new URL(request.url).origin;
  const configured=cosmicPrxyWorkerUrl(env,launcherOrigin);
  const handoff=source.href===configured?.href && source.pathname==='/' && !source.search;
  const check=launcherOrigin+COSMIC_PRXY_CHECK_PATH;
  const shell=handoff?new URL('/?cosmic_cloak_shell=1',source):null;
  const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; frame-src ${source.origin};${handoff?' connect-src '+check+';':''} frame-ancestors 'self'; base-uri 'none'; form-action 'none'`};
  if (/^[a-f0-9]{40}$/.test(COSMIC_DEPLOYMENT_COMMIT)) headers['X-Cosmic-Commit']=COSMIC_DEPLOYMENT_COMMIT;
  if (env.COSMIC_VERSION_METADATA?.id) headers['X-Cosmic-Worker-Version']=env.COSMIC_VERSION_METADATA.id;
  const remembered=fromApps
    ? JSON.stringify(new URL('/apps/app.html?'+new URLSearchParams({url:COSMIC_DOGEHUB_MAIN,name:'Cosmic Pr-xy'}),request.url).href)
    : 'location.href';
  const backLabel=fromApps?'Return to Cosmic Apps':'Return to Cosmic Games';
  const backText=fromApps?'← Apps':'← g-mes';
  const backPath=fromApps?'/apps/apps.html':'../pages/lessons/lessons.html';
  if(fromApps)headers['CDN-Cache-Control']='no-store';
  const cloakUI=handoff?`<style nonce="${nonce}">#prxy-cloak-prompt{position:fixed;z-index:2147483647;inset:auto 12px 12px auto;max-width:min(25rem,calc(100% - 48px));padding:14px 16px;background:#091a24;color:#eefaff;border:2px solid #2dccff;border-radius:12px;font:600 15px system-ui}#prxy-cloak-prompt button,#prxy-cloak-prompt a{margin:8px 8px 0 0;color:#02131b;background:#88e7ff;border:0;border-radius:6px;padding:8px 12px;font:inherit}#prxy-cloak-message{margin:0}</style>
<section id="prxy-cloak-prompt" aria-label="Cosmic Pr-xy Auto Cloak" hidden><p id="prxy-cloak-message" role="status"></p><button id="prxy-cloak-open" type="button">Open Cosmic Pr-xy</button><button id="prxy-cloak-cancel" type="button">Cancel</button><a id="prxy-cloak-fallback" href="https://www.google.com/" hidden>Continue to Google</a></section>
<script nonce="${nonce}" data-cosmic-prxy-parent-handoff>(${COSMIC_PRXY_PARENT_HANDOFF})(${JSON.stringify({shell:shell.href,check:check+'?parent-handoff=1',nonce})},${COSMIC_PRXY_POPUP_BRIDGE});</script>`:'';
  // The official addresses are fixed and only shown in Cosmic's own UI.
  // They are not sent to an untrusted frame or spliced into a stale route ID.
  const dailyUI=dailyApp?`<style nonce="${nonce}">#prxy-daily{position:fixed;z-index:2147483646;inset:auto 12px 12px auto;width:min(25rem,calc(100% - 56px));padding:12px 16px;border:1px solid #2dccff;border-radius:12px;background:#091a24;color:#eefaff;font:600 14px system-ui}#prxy-daily label{display:block;margin:8px 0}#prxy-daily input{box-sizing:border-box;width:100%;padding:7px;margin-top:4px;color:#091a24;background:#eefaff;border-radius:5px}#prxy-daily button{padding:6px 10px;border:0;border-radius:5px;color:#02131b;background:#88e7ff;font:inherit}#prxy-daily p{margin:6px 0}#prxy-daily-status:empty{display:none}</style>
<details id="prxy-daily" open><summary>${dailyApp.name}</summary><p>Copy the official address and paste it into Cosmic Pr-xy’s address bar.</p><label>Official game address<input id="prxy-daily-url" readonly value="${dailyApp.target}"></label><button id="prxy-daily-copy" type="button">Copy game address</button><p id="prxy-daily-status" role="status"></p></details>
<script nonce="${nonce}">
  document.getElementById('prxy-daily-copy').addEventListener('click',async()=>{
    const input=document.getElementById('prxy-daily-url');
    const message=document.getElementById('prxy-daily-status');
    try{await navigator.clipboard.writeText(input.value);message.textContent='Copied. Paste into Cosmic Pr-xy and press Enter.';}
    catch(_){input.focus();input.select();message.textContent='Address selected. Use your browser’s Copy command.';}
  });
</script>`:'';
  // Keep this inline control in sync with apps/app.html; the public shell cannot load Entry-gated scripts.
  const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${dailyApp?.name||'Cosmic Pr-xy'}</title><style nonce="${nonce}">html,body{margin:0;height:100%;overflow:hidden;background:#050b11}iframe{position:fixed;inset:0;display:block;width:100%;height:100%;border:0}</style><style nonce="${nonce}" data-cosmic-games-button>.home{position:fixed;top:12px;left:12px;z-index:2147483647;padding:8px 14px;border:2px solid #2dccff;border-radius:10px;background:#0d1a21;color:#2dccff;font:700 14px system-ui,sans-serif;cursor:grab;user-select:none;touch-action:none;box-shadow:0 4px 16px rgba(0,0,0,.55)}.home:hover{background:#16303b}.home:active{cursor:grabbing}</style><script nonce="${nonce}" data-dogehub-return>try{sessionStorage.setItem('cosmicDogeHubLauncherReturnV1',${remembered});}catch(_){}</script><button type="button" class="home" id="home" aria-label="${backLabel}">${backText}</button><iframe id="appframe" title="Cosmic Pr-xy" src="${frameAttribute}" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"></iframe><script nonce="${nonce}" data-cosmic-games-button>
(() => {
  const home = document.getElementById('home');
  const frame = document.getElementById('appframe');
  let drag = null;
  let suppressClick = false;
  function place(left, top) {
    const {width, height} = home.getBoundingClientRect();
${fromApps?"    home.style.right = 'auto';\n    home.style.bottom = 'auto';\n":''}    home.style.left = Math.max(0, Math.min(innerWidth - width, left)) + 'px';
    home.style.top = Math.max(0, Math.min(innerHeight - height, top)) + 'px';
  }
  home.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) {
      suppressClick = false;
      event.preventDefault();
      return;
    }
    location.href='${backPath}';
  });
  home.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || drag) return;
    suppressClick = false;
    const {left, top} = home.getBoundingClientRect();
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, left, top, moved:false, pointerEvents:frame.style.pointerEvents};
    // Keep the gesture in the launcher even when the pointer crosses an embedded app.
    frame.style.pointerEvents = 'none';
    home.setPointerCapture(event.pointerId);
  });
  home.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) place(drag.left + dx, drag.top + dy);
  });
  function endDrag(event) {
    if (event.pointerId !== drag?.id) return;
    suppressClick = drag.moved;
    frame.style.pointerEvents = drag.pointerEvents;
    drag = null;
  }
  home.addEventListener('pointerup', endDrag);
  home.addEventListener('pointercancel', endDrag);
  home.addEventListener('lostpointercapture', endDrag);
  addEventListener('resize', () => {
    if (!home.style.left) return;
    const {left, top} = home.getBoundingClientRect();
    place(left, top);
  });
})();
</script>${dailyUI}${cloakUI}</html>`;
  return new Response(request.method==='HEAD'?null:page,{headers});
}
async function handleCosmicPrxyStatusPage(request,env) {
  const headers={'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'};
  if (request.method==='POST') {
    if(request.headers.get('Origin')!==new URL(request.url).origin) return new Response(null,{status:403,headers});
    if(new URL(request.url).search==='?parent-handoff=1') {
      const [session,entry]=await Promise.all([readCosmicPrxyStatusSession(request,env),hasValidEntrySession(request,env)]);
      return Response.json({allowAutoCloak:session.signedIn && entry && session.allowAutoCloak},{headers});
    }
    return new Response(null,{status:204,headers:{...headers,'Set-Cookie':cosmicPrxyStatusCookie('',0)}});
  }
  if (request.method!=='GET' && request.method!=='HEAD') return new Response(null,{status:405,headers});
  const nonce=base64url(crypto.getRandomValues(new Uint8Array(18)));
  headers['Content-Type']='text/html; charset=utf-8';
  const parents=[...new Set(cosmicDogeHubPages().map(page=>page.origin))];
  // CSP checks every ancestor, including the outer CDN page. It doesn't grant
  // jsDelivr permission to query the frame; only a configured Pages parent can.
  const wrapper=cosmicPrxyWorkerUrl(env,new URL(request.url).origin);
  const ancestors=parents.length?[...parents,COSMIC_PRXY_CDN_ANCESTOR,COSMIC_PRXY_APP_ANCESTOR,...(wrapper?[wrapper.origin]:[])].join(' '):"'none'";
  headers['Content-Security-Policy']=`default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors ${ancestors}`;
  if (request.method==='HEAD') return new Response(null,{headers});
  const [session,entry]=await Promise.all([readCosmicPrxyStatusSession(request,env),hasValidEntrySession(request,env)]);
  const allowAutoCloak=session.signedIn && entry && session.allowAutoCloak;
  return new Response(`<!doctype html><meta charset="utf-8"><title>Cosmic session status</title><script nonce="${nonce}">
  if (window.parent !== window) window.addEventListener('message', event => {
    if (event.source !== window.parent || !${JSON.stringify(parents)}.includes(event.origin) ||
        event.data?.type !== 'cosmic-prxy-session-request') return;
    window.parent.postMessage({type:'cosmic-prxy-session', signedIn:${session.signedIn}, entry:${entry}, allowAutoCloak:${allowAutoCloak}}, event.origin);
  });
  </script>`,{headers});
}

function cosmicPrxySessionReply(body,status=200) {
  return Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
function cosmicPrxySessionConfig(env) {
  const secret=env.COSMIC_SESSION_HMAC_SECRET;
  const issuer=env.COSMIC_SESSION_ISSUER;
  const signingSecretConfigured=typeof secret==='string' && secret.length>0;
  const ready=env.COSMIC_PRXY_EMBED_ENABLED==='enabled' && signingSecretConfigured &&
    new TextEncoder().encode(secret).length>=32 &&
    typeof issuer==='string' && !!issuer && issuer.trim()===issuer && issuer.length<=256;
  return {ready,signingSecretConfigured};
}
async function handleCosmicPrxySessionConfig(request,env) {
  if (request.method!=='GET') return cosmicPrxySessionReply({error:'method-not-allowed'},405);
  if (!await hasValidEntrySession(request,env)) return cosmicPrxySessionReply({error:'unauthorized'},401);
  return cosmicPrxySessionReply(cosmicPrxySessionConfig(env));
}
async function handleCosmicPrxySession(request,env,url) {
  if (request.method!=='POST') return cosmicPrxySessionReply({error:'method-not-allowed'},405);
  if (request.headers.get('Origin')!==url.origin ||
      (request.headers.has('Sec-Fetch-Site') && request.headers.get('Sec-Fetch-Site')!=='same-origin')) {
    return cosmicPrxySessionReply({error:'forbidden'},403);
  }
  if (url.search) return cosmicPrxySessionReply({error:'invalid-request'},400);
  if (!await hasValidEntrySession(request,env)) return cosmicPrxySessionReply({error:'unauthorized'},401);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||'')) {
    return cosmicPrxySessionReply({error:'unsupported-media-type'},415);
  }
  try {
    const id=env.USERNAME_REGISTRY.idFromName('global');
    const internal=new Request(new URL('/cosmic-pr-xy/session',url.origin),request);
    // Keep this response same-origin only; never use the generic CORS wrapper.
    return await env.USERNAME_REGISTRY.get(id).fetch(internal);
  } catch (_) {
    return cosmicPrxySessionReply({error:'relay-unavailable'},503);
  }
}

async function handleCosmicPrxySearch(request, env) {
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=UTF-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(request.method!=='GET')return reply({ok:false,error:'method-not-allowed'},405);
  if(!(await hasValidEntrySession(request,env)))return reply({ok:false,error:'not-found'},404);
  const q=(new URL(request.url).searchParams.get('q')||'').trim();
  if(!q||q.length>180)return reply({ok:false,error:'invalid-search'},400);
  let webResults=null;
  try{
    const url=new URL('https://www.bing.com/search');url.searchParams.set('q',q);url.searchParams.set('format','rss');
    const xml=await cosmicPrxySearchRead(url,'application/rss+xml, application/xml',AbortSignal.timeout(2600));
    if(!/<rss\b/i.test(xml))throw new Error('invalid-search-response');
    webResults=cosmicPrxySearchResults([...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map(([,item])=>({
      title:cosmicPrxySearchText(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1]),
      url:cosmicPrxySearchText(item.match(/<link>([\s\S]*?)<\/link>/i)?.[1])
    })));
    if(webResults.length)return reply({ok:true,scope:'web',results:webResults});
  }catch(_){}
  try{
    const url=new URL('https://en.wikipedia.org/w/api.php');
    url.search=new URLSearchParams({action:'opensearch',search:q,namespace:'0',limit:'12',format:'json'});
    const text=await cosmicPrxySearchRead(url,'application/json',AbortSignal.timeout(2600));
    const [,titles,,links]=JSON.parse(text);
    if(!Array.isArray(titles)||!Array.isArray(links))throw new Error('invalid-search-response');
    const results=cosmicPrxySearchResults(titles.map((title,index)=>({title,url:links[index]})));
    if(results.length)return reply({ok:true,scope:'reference',results});
    webResults??=[];
  }catch(_){}
  try{
    const url=new URL('https://api.crossref.org/works');
    url.search=new URLSearchParams({query:q,rows:'10',select:'title,URL'});
    const text=await cosmicPrxySearchRead(url,'application/json',AbortSignal.timeout(3000));
    const items=JSON.parse(text)?.message?.items;
    if(!Array.isArray(items))throw new Error('invalid-search-response');
    const results=cosmicPrxySearchResults(items.map(item=>({title:item?.title?.[0],url:item?.URL})));
    return reply({ok:true,scope:'reference',results});
  }catch(_){}
  if(webResults)return reply({ok:true,scope:'web',results:webResults});
  // The normal browser search must always be usable, even when every
  // upstream results feed declines Worker traffic. This is a public
  // search link, never an automatically loaded proxy destination.
  const external=new URL('https://duckduckgo.com/');external.searchParams.set('q',q);
  return reply({ok:true,scope:'external',results:[],search_url:external.href});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // The generated file is reachable only through the owner API above.
    let decodedAssetPath=url.pathname;
    try{decodedAssetPath=decodeURIComponent(decodedAssetPath);}catch(_){}
    if(decodedAssetPath.replace(/^\/+|\/+$/g,'').toLowerCase()===GAME_CATALOG_HISTORY_ASSET.slice(1))return new Response(null,{status:404});
    if ((request.method==='GET' || request.method==='HEAD') &&
        ['/apps/cosmic-pr-xy','/apps/cosmic-pr-xy/','/apps/cosmic-pr-xy/index','/apps/cosmic-pr-xy/index.html',
          '/apps/cosmic-pr-xy/embed','/apps/cosmic-pr-xy/launch'].includes(url.pathname)) {
      const dailyApp=url.pathname==='/apps/cosmic-pr-xy/embed'?COSMIC_PRXY_DAILY_APPS.get(url.search):null;
      if(dailyApp) {
        if(!await hasValidEntrySession(request,env))return studyDecoyHtmlResponse();
        const companion=cosmicPrxyWorkerUrl(env,url.origin);
        return companion?cosmicDogeHubLauncher(request,env,companion.href,{fromApps:true,dailyApp})
          :cosmicPrxyLauncherError(request,503,'Cosmic Pr-xy is temporarily unavailable. Try again from Apps.');
      }
      // Old bookmarked app documents must not expose the retired provider
      // picker. Keep the same bounded launch and sign-in path as the Apps tile.
      if (url.search) return cosmicPrxyLauncherError(request,400,'Open Cosmic Pr-xy from Apps.');
      const companion=cosmicPrxyWorkerUrl(env,url.origin);
      return companion
        ? cosmicDogeHubLauncher(request,env,companion.href,{fromApps:true})
        : cosmicPrxyLauncherError(request,503,'Cosmic Pr-xy is temporarily unavailable. Try again from Apps.');
    }
    if ((request.method==='GET' || request.method==='HEAD') && /^\/apps\/app(?:\.html)?$/.test(url.pathname)) {
      const targets=url.searchParams.getAll('url');
      if(targets.length===1){
        const dailyUrl=[...COSMIC_PRXY_DAILY_APPS.keys()].find(query=>targets[0]===url.origin+'/apps/cosmic-pr-xy/embed'+query);
        if(dailyUrl){
          if(!await hasValidEntrySession(request,env))return studyDecoyHtmlResponse();
          return new Response(null,{status:302,headers:{Location:'/apps/cosmic-pr-xy/embed'+dailyUrl,'Cache-Control':'no-store'}});
        }
      }
      // The label is presentation only. Saved links with an old label or
      // extra metadata still resolve to the fixed server-configured Worker.
      if (targets.some(isCurrentCosmicPrxyTarget)) {
        if (targets.length!==1) return cosmicPrxyLauncherError(request,400,'Invalid Cosmic Pr-xy launch link. Open it again from Apps.');
        const companion=cosmicPrxyWorkerUrl(env,url.origin);
        // A missing binding is an operational error, not a reason to expose
        // a standalone CDN frame. Rollback still has explicit pinned URLs.
        if (!companion) return cosmicPrxyLauncherError(request,503,'Cosmic Pr-xy is temporarily unavailable. Try again from Apps.');
        return cosmicDogeHubLauncher(request,env,companion.href);
      }
      if (targets.length===1 && COSMIC_DOGEHUB_ALLOWED_FRAMES.has(targets[0])) {
        return cosmicDogeHubLauncher(request,env,targets[0]);
      }
    }
    if (url.pathname===COSMIC_PRXY_CHECK_PATH) return handleCosmicPrxyStatusPage(request,env);
    if (url.pathname==='/api/cosmic-pr-xy/return-config') return request.method==='GET'
      ? cosmicPrxySessionReply({copies:[COSMIC_DOGEHUB_COPY],pages:cosmicDogeHubPages(),workerUrl:cosmicPrxyWorkerUrl(env,url.origin)?.href||null}) : cosmicPrxySessionReply({error:'method-not-allowed'},405);
    if (url.pathname==='/api/cosmic-pr-xy/session-config') return handleCosmicPrxySessionConfig(request,env);
    if (url.pathname==='/api/cosmic-pr-xy/session') return handleCosmicPrxySession(request,env,url);
    if (url.pathname==='/api/music/download-config') return handleMusicDownloadConfig(request,env);
    if (url.pathname==='/api/music/catalog') return handleMusicCatalog(request,env,url);
    if (url.pathname.startsWith('/api/music/')) return handleMusicLibrary(request,env,url);
    if (request.method==='GET' && /^\/music\/online(?:\.html)?$/.test(url.pathname) && await hasValidEntrySession(request,env)) {
      return new Response(null,{status:302,headers:{Location:'/music/index.html','Cache-Control':'no-store'}});
    }
    if (url.pathname === '/api/mail-relay' || url.pathname.startsWith('/api/mail-relay/')) return handleCosmicMailRelay(request, url);
    if (url.pathname.startsWith('/api/mail/')) return handleCosmicMailApi(request, env, url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
    if (url.pathname === '/api/entry-auth') return handleEntryAuth(request, env);
    if (url.pathname === '/api/study-account-request') return handleStudyAccountRequest(request,env);
    if (url.pathname === '/api/developer/mail-backup') return handleCosmicMailBackup(request, env);
    if (url.pathname === '/api/developer/mail-backup-probe') return handleCosmicBackupProbe(request, env, 'mail');
    if (url.pathname === '/api/developer/cloud-backup-probe') return handleCosmicBackupProbe(request, env, 'cloud');
    if (url.pathname === '/api/developer/cloud-backup-verify') return handleCosmicCloudBackupVerify(request, env);
    if (url.pathname === '/api/developer/cloud-backup-status') return handleCosmicCloudBackupControl(request, env, 'status');
    if (url.pathname === '/api/developer/cloud-backup-reseed') return handleCosmicCloudBackupControl(request, env, 'reseed');
    if (url.pathname === '/api/developer/mail-backup-status') return handleCosmicMailBackupControl(request, env, 'status');
    if (url.pathname === '/api/developer/mail-backup-reseed') return handleCosmicMailBackupControl(request, env, 'reseed');
    if (url.pathname === '/api/motd') {
      if (request.method !== 'GET') return jsonResponse(request, { ok: false, error: 'method-not-allowed' }, 405);
      const message = typeof env?.FUTURNITURE_MOTD_HTML === 'string' ? env.FUTURNITURE_MOTD_HTML.trim() : '';
      const headers = corsHeaders(request);
      headers.set('Cache-Control', 'no-store');
      if (!message) return new Response(null, { status: 204, headers });
      headers.set('Content-Type', 'text/html; charset=utf-8');
      return new Response(message, { status: 200, headers });
    }
    // The global site-ban lookup runs for HTML navigations only. API routes
    // enforce bans inside their own account/feature handlers; static resources
    // never make a separate moderation request.
    if(shouldCheckGlobalSiteBan(request,url)){
      const siteBan=await cosmicLookupSiteBan(request,env);
      if(siteBan?.lookupUnavailable){
        console.warn('Cosmic moderation lookup unavailable during page navigation; continuing with public content.');
      }else if(siteBan){
        return cosmicSiteBanResponse(request,siteBan);
      }
    }
    if (url.pathname === '/api/admin/session') return handleAdminSession(request, env);
    if (url.pathname === '/api/site-ban-appeals' && ['GET','POST'].includes(request.method)) return forwardRegistryPath(request,env,'/site-ban-appeals');
    if (url.pathname === '/api/community/submissions') return forwardRegistryPath(request, env, '/community/submissions');
    if (url.pathname === '/api/extensions/source-audit') {
      if(request.method!=='GET')return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request,env,'/extension-source-audit');
    }
    if (url.pathname === '/api/community/reviews') return forwardRegistryPath(request, env, '/community/reviews');
    if (url.pathname === '/api/chat/realtime') {
      if(request.method!=='GET')return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request,env,'/chat-realtime');
    }
    if (url.pathname === '/api/chat') {
      if (request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return cosmicWithDeviceCookie(await forwardRegistryPath(request,env,'/chat'),request);
    }
    if (url.pathname === '/api/cosmic-features') {
      if (request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return cosmicWithDeviceCookie(await forwardRegistryPath(request,env,'/features'),request);
    }
    if (url.pathname === '/api/private-identity' && ['GET','POST'].includes(request.method)) {
      return forwardRegistryPath(request,env,'/private-identity');
    }
    if (url.pathname === '/api/source-lockfiles') return forwardRegistryPath(request, env, '/source-lockfiles');
    if (url.pathname === '/api/source-lockfiles/active-revision') {
      if (request.method !== 'GET') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/active-ugs-revision');
    }
    if (url.pathname === '/api/source-lockfiles/check-upstream') {
      if (request.method !== 'GET') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/source-lockfiles/check-upstream');
    }
    if (url.pathname === '/api/accounts/data') {
      if (request.method !== 'GET') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/account-data');
    }
    if (url.pathname === '/api/accounts/sessions') {
      if (request.method !== 'GET') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/sessions');
    }
    if (url.pathname === '/api/accounts/revoke-sessions') {
      if (request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/revoke-sessions');
    }
    if (url.pathname === '/api/accounts/delete') {
      if (request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/delete-account');
    }
    if (url.pathname === '/api/admin/community/queue' || url.pathname === '/api/admin/community/moderate') {
      const adminAuthorized = await verifyAdminSession(request, env);
      if (!adminAuthorized) {
        const authHeader = request.headers.get('Authorization') || '';
        const ownerUser = String(request.headers.get('X-Cosmic-Username') || url.searchParams.get('username') || '').trim().toLowerCase();
        if (!authHeader.startsWith('Bearer ') || (ownerUser && ownerUser !== 'thedevilangel')) {
          return jsonResponse(request,{ok:false,error:'unauthorized'},401);
        }
      }
      if (url.pathname.endsWith('/queue') && request.method !== 'GET') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      if (url.pathname.endsWith('/moderate') && request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      return forwardRegistryPath(request, env, '/admin/community', { 'X-Cosmic-Admin-Verified': adminAuthorized ? '1' : '0' });
    }
    if (url.pathname === '/api/admin/test-account') {
      if (request.method !== 'POST') return jsonResponse(request,{ok:false,error:'method-not-allowed'},405);
      // Explicit admin bearer only; an Entry cookie or a browser admin cookie is not enough.
      if (!/^Bearer \S+$/.test(request.headers.get('Authorization')||'') || !(await verifyAdminSession(request,env))) {
        return jsonResponse(request,{ok:false,error:'unauthorized'},401);
      }
      return forwardRegistryPath(request,env,'/admin/test-account',{'X-Cosmic-Admin-Verified':'1'});
    }
    if (url.pathname === '/api/admin/accounts' || url.pathname === '/api/admin/account') return handleAdminAccounts(request, env);
    if (url.pathname === '/api/document-check' && request.method === 'GET') {
      const id=url.searchParams.get('id')||'';
      if(!/^[0-9a-f]{32}$/.test(id))return new Response(null,{status:404});
      // A content check only: no session, application content or credentials.
      return new Response('<!doctype html><title>Document check</title><p>document-check:'+id+'</p>',{
        headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'}
      });
    }
    if (url.pathname === '/api/prxy/search') return handleCosmicPrxySearch(request,env);
    if (url.pathname === '/api/site-state') return handleSiteState(request, env);
    if (url.pathname === '/api/admin/site-state') return handleAdminSiteState(request, env);
    if (url.pathname === '/api/admin/game-history') return handleAdminGameHistory(request,env);
    if (url.pathname === '/api/admin/global') return handleAdminGlobal(request, env);
    if (url.pathname === '/api/deployment-status') return handleDeploymentStatus(request, env);
    if (url.pathname === '/api/developer/sysinfo') return handleDeveloperSysinfo(request, env);
    if (url.pathname === '/api/hub-diagnostics') {
      // Internal asset diagnostic: only released to Entry-session holders so
      // unauthenticated inspection cannot map the real document surface.
      if (!(await hasValidEntrySession(request, env))) return jsonResponse(request, { ok: false, error: 'not-found' }, 404);
      return handleHubDiagnostics(request, env);
    }
    if (url.pathname === '/api/developer/do-health') {
      // Registry Durable Object health: only released to Entry-session
      // holders. Wakes the registry, reports the wake outcome and the last
      // stored startup error (cleared automatically once a migration pass
      // succeeds), so a migration regression names its culprit here instead
      // of 500ing every Cosmic Cloud API.
      if (!(await hasValidEntrySession(request, env))) return jsonResponse(request, { ok: false, error: 'not-found' }, 404);
      const health = { ok: true, wake: null, wake_error: null, state_status: null, state_body: null, last_startup_error: null };
      const registry = env.USERNAME_REGISTRY;
      const globalDO = registry.get(registry.idFromName('global'));
      try {
        const response = await globalDO.fetch(new Request(new URL('/state', request.url), request));
        health.wake = 'ok';
        health.state_status = response.status;
        health.state_body = (await response.text()).slice(0, 400);
      } catch (error) {
        health.ok = false;
        health.wake = 'error';
        health.wake_error = String((error && error.name) || 'Error') + ': ' + String((error && error.message) || error);
      }
      try {
        const errorResponse = await globalDO.fetch(new Request('https://internal/startup-error'));
        if (errorResponse.ok) {
          const data = await errorResponse.json();
          health.last_startup_error = data?.startup_error || null;
        }
      } catch (_) {}
      return jsonResponse(request, health);
    }
    if (url.pathname === '/api/ai') return handleAI(request, env);
    if (url.pathname === '/api/mail-relay' || url.pathname.startsWith('/api/mail-relay/')) return handleCosmicMailRelay(request, url);
    if (url.pathname === '/api/admin/auth' || url.pathname === '/api/admin-auth') return handleAdminAuth(request, env);
    if (url.pathname === '/api/site-ban-check' && request.method === 'GET') {
      const response=await forwardRegistryPath(request, env, '/site-ban-check');
      return cosmicWithDeviceCookie(response,request);
    }
    if (url.pathname === '/api/accounts/login' && request.method === 'POST') {
      const response=await forwardRegistryPath(request, env, '/login');
      // Keep the HttpOnly device hint aligned with the current browser ID.
      // A stale cookie is retained as a trusted fallback during login, but
      // the header is authoritative and should become the cookie going forward.
      return withCosmicPrxyStatusCookie(request,cosmicWithDeviceCookie(response,request),env);
    }
    if (url.pathname === '/api/accounts/password' && request.method === 'POST') {
      return forwardRegistryPath(request, env, '/password');
    }
    if (url.pathname === '/api/accounts/password-recovery' && request.method === 'POST') {
      let body;try{body=await request.json()}catch{return jsonResponse(request,{ok:false,error:'invalid-json'},400)}
      const adminPassword=typeof body?.admin_password==='string'?body.admin_password:'';
      if(!env.COSMIC_ADMIN_PASSWORD||adminPassword!==env.COSMIC_ADMIN_PASSWORD)return jsonResponse(request,{ok:false,error:'invalid-admin-password'},401);
      const username=String(body?.username||''),newPassword=typeof body?.new_password==='string'?body.new_password:'';
      if(newPassword.length<8||newPassword.length>256)return jsonResponse(request,{ok:false,error:'weak-password'},400);
      try{
        const id=env.USERNAME_REGISTRY.idFromName('global');
        const internal=await env.USERNAME_REGISTRY.get(id).fetch(new Request(new URL('/password-recovery',request.url),{method:'POST',headers:{'Content-Type':'application/json','X-Cosmic-Admin-Authorized':'1'},body:JSON.stringify({username,new_password:newPassword})}));
        return forwardJsonResponse(request,internal);
      }catch(_){return jsonResponse(request,{ok:false,error:'cosmic-cloud-unavailable'},503)}
    }
    if (url.pathname === '/api/cosmic-profile' && request.method === 'GET') {
      const username=(url.searchParams.get('username')||'').trim();
      const token=(request.headers.get('Authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1]||url.searchParams.get('account_token')||'';
      try {
        const id=env.USERNAME_REGISTRY.idFromName('global');
        // A Cloud profile read must stay a GET all the way into the Durable
        // Object. Forwarding this as POST calls cloudProfileWrite() and saves
        // an empty profile, which can erase the user's sync snapshot just by
        // verifying an account token.
        const internalUrl=new URL('/profile',request.url);
        internalUrl.searchParams.set('username',username);
        const internalHeaders=new Headers();
        if(token)internalHeaders.set('Authorization','Bearer '+token);
        for(const name of ['Cookie','CF-Connecting-IP','X-Cosmic-Device']){
          const value=request.headers.get(name);
          if(value)internalHeaders.set(name,value);
        }
        const internal = await env.USERNAME_REGISTRY.get(id).fetch(
          new Request(internalUrl,{method:'GET',headers:internalHeaders})
        );
        return forwardJsonResponse(request, internal);
      } catch (error) {
        console.error('Cosmic profile verification request failed:', {
          errorName: String(error?.name || 'Error'),
          errorMessage: String(error?.message || '').slice(0,240)
        });
        // An Entry session is not proof that an account token is valid. Never
        // manufacture a successful profile or empty snapshot during an outage:
        // clients retain local data and treat 503 as verification pending.
        return jsonResponse(request,{ok:false,error:'cosmic-cloud-unavailable'},503);
      }
    }
    if (url.pathname === '/api/cosmic-events' && request.method === 'GET') {
      return forwardRegistryPath(request, env, '/events');
    }
    if (url.pathname === '/api/admin/cosmic-event' && request.method === 'POST') {
      if (!(await verifyAdminSession(request,env))) return jsonResponse(request,{ok:false,error:'unauthorized'},401);
      return forwardRegistryPath(request, env, '/events');
    }
    if (url.pathname === '/api/cosmic-profile' && request.method === 'POST') {
      return forwardRegistryPath(request, env, '/profile');
    }
    if (url.pathname === '/api/cosmic-profile/resolve' && request.method === 'POST') {
      return forwardRegistryPath(request, env, '/profile/resolve');
    }
    if (url.pathname.startsWith('/api/rooms/') && (request.method === 'GET' || request.method === 'POST')) {
      const code=url.pathname.split('/').pop();
      return forwardRegistryPath(request, env, '/rooms/'+code);
    }
    if ((url.pathname === '/api/usernames/reserve' || url.pathname === '/api/accounts/activity') && request.method === 'POST') {
      const target = url.pathname === '/api/usernames/reserve' ? '/reserve' : '/activity';
      return forwardRegistryPath(request, env, target);
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      // Serve just the generated study materials here, not project source or account assets.
      if (url.pathname === '/limit-lab') {
        return Response.redirect(new URL('/limit-lab/'+url.search,url.origin),308);
      }
      if (/^\/limit-lab\/(?:(?:exam|formulas)\/|units\/[1-6]\/(?:[a-z0-9-]+\/)?|assets\/(?:site\.css|no-js\.css|mark\.svg|core\.mjs|study\.mjs))?$/.test(url.pathname)) {
        if (!env.ASSETS) return new Response(null,{status:503});
        const source=await env.ASSETS.fetch(request);
        const headers=new Headers(source.headers);
        headers.set('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
        headers.set('Referrer-Policy','no-referrer');
        headers.set('X-Content-Type-Options','nosniff');
        return assetResponse(new Response(source.body,{status:source.status,headers}));
      }
      // Keep the first-party login page and its own assets separate. Do not
      // inject site scripts here or turn account sign-in into an Entry grant.
      if (/^\/apps\/cosmic-pr-xy\/login(?:\.html|\.js|\.css)?$/.test(url.pathname)) {
        if (!env.ASSETS) return new Response(null,{status:503});
        const assetUrl=new URL(url.pathname === '/apps/cosmic-pr-xy/login.html' ? '/apps/cosmic-pr-xy/login' : url.pathname,url.origin);
        // Resolve both public spellings to the same asset without an external
        // redirect, conditional request, or shared UI transformation.
        const source=await env.ASSETS.fetch(new Request(assetUrl,{method:request.method}));
        const headers=new Headers(source.headers);
        headers.set('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
        headers.set('Referrer-Policy','no-referrer');
        headers.set('X-Content-Type-Options','nosniff');
        return assetResponse(new Response(source.body,{status:source.status,headers}));
      }
      // Raw-content gate: without a valid Entry session every non-API GET is
      // answered by the AP Calculus facade (decoy page, stub scripts, decoy
      // SW/manifest/catalog, math favicon) or a clean 404. The real HTML,
      // scripts, catalogs, images, and proxied game documents are only
      // released to requests carrying the signed Entry session cookie, so a
      // headless browser with a perfect fingerprint still cannot pull the
      // application source out of the site.
      const entrySessionOk = await hasValidEntrySession(request, env);
      if (!entrySessionOk) {
        const facade = serveBotOrDirectScriptDecoy(request, url, true);
        if (facade) return cosmicWithDeviceCookie(facade, request);
      }
      const maintenance = await isMaintenanceMode(env);
      const bypass = maintenance ? await handleMaintenanceBypass(request, env) : false;
      const isMaintenanceAsset = url.pathname === '/api/site-state' || url.pathname === '/api/admin/site-state' ||
        /^(\/scripts\/cosmic-dev-tools\.js|\/worker\.js|\/sw\.js)$/i.test(url.pathname);
      if (maintenance && !bypass && !isMaintenanceAsset && !url.pathname.startsWith('/api/')) {
        return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cosmic • Maintenance</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050c12;color:#f2f7fa;font:16px system-ui,sans-serif;text-align:center}main{max-width:560px;padding:32px;border:1px solid #2dccff;border-radius:22px;background:#07131a;box-shadow:0 25px 80px rgba(0,0,0,.55)}h1{color:#2dccff}</style></head><body><main><div style="font-size:48px">☄</div><h1>Cosmic is under maintenance</h1><p>${await getMaintenanceMessage(env)}</p></main></body></html>`,{status:503,headers:{'Content-Type':'text/html; charset=UTF-8','Cache-Control':'no-store'}});
      }
      if (url.pathname.startsWith('/deadplate-assets/')) {
        const asset = await serveDeadplateAsset(request);
        if (asset) return cosmicWithDeviceCookie(withGameAssetCors(asset, request), request);
      }
      if (url.pathname.startsWith('/gfiles/')) {
        const gfiles = await serveGfiles(request, env);
        if (gfiles) return cosmicWithDeviceCookie(withGameAssetCors(gfiles, request), request);
      }
      if (url.pathname.startsWith('/ugs-cdn/')) {
        const asset = await serveUgsCdn(request, env);
        if (asset) return cosmicWithDeviceCookie(withGameAssetCors(asset, request), request);
      }
      if (url.pathname.startsWith('/ugs-repo/')) {
        const asset = await serveUgsRepoAsset(request);
        if (asset) return cosmicWithDeviceCookie(withGameAssetCors(asset, request), request);
      }
      if (url.pathname.startsWith('/ugs/')) {
        const ugs = await serveUgs(request, env);
        if (ugs) return cosmicWithDeviceCookie(withGameAssetCors(ugs, request), request);
      }
      // A valid signed Entry session is the access decision. The header
      // sniffing in serveBotOrDirectScriptDecoy only protects the no-session
      // surface: a key holder must reach the real content from ANY client.
      // Older Firefox releases, in-app WebViews, and privacy configurations
      // omit the Sec-Fetch-* headers that a raw header check would mistake
      // for a bot, and bouncing a signed holder back to the facade is what
      // made the site "show the calculus page" to real users.
      const hostedGame = await serveHostedGameLaunch(request, env, url, entrySessionOk);
      if (hostedGame) return cosmicWithDeviceCookie(hostedGame,request);
      const hub = await serveHub(request, env);
      if (hub) return cosmicWithDeviceCookie(hub,request);
      const gameHtml = await serveGameHtmlAsset(request, env);
      if (gameHtml) return cosmicWithDeviceCookie(gameHtml,request);
      return cosmicWithDeviceCookie(await fetchAsset(request, env, entrySessionOk),request);
    }
    return cosmicWithDeviceCookie(await fetchAsset(request, env),request);
  }
};
export { UsernameRegistry };
