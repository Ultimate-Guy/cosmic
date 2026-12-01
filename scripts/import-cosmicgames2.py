#!/usr/bin/env python3
"""Import deduplicated Cosmic Games 2 entries from their pinned source files.

Filenames in this repository are usually internal IDs/revisions. Display names
come from page metadata, visible headings, inline game configuration, or actual
CDN project paths. Unidentified files are reported, never named after IDs.
"""
from __future__ import annotations
import argparse, hashlib, html, json, re, unicodedata
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import quote, unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LESSONS = ROOT / "pages" / "lessons"
LOCAL_REGISTRY = LESSONS / "games.json"
IMPORTED_REGISTRY = LESSONS / "ugs-games.json"
STATE_PATH = ROOT / ".github" / "source-sync" / "cosmicgames2-state.json"
REPORT_PATH = ROOT / ".github" / "source-sync" / "cosmicgames2-report.json"
GENERIC = {"game","games","index","home","main","app","application","google","untitled","loading","loader","welcome","play","html5 game","unblocked games","best unblocked games","error","not found","pick a name"}
GENERIC_PATH = {"","assets","asset","static","public","dist","build","src","source","www","site","app","apps","game","games","web","main","master","gh-pages","latest","index","js","css","img","images","media","files","file","lib","libs","vendor","bundle","chunks","fonts","font","data","streamingassets","level2"}
GENERIC_REPOS = {"games","html5games","unblockedgames","googleclass","youtubeplayables","flashgames","gamefiles","webgames","gfiles","gamesnacks","classroom6x","website","sites","common","framework","project","lacysflashgames"}
COMMON_ASSETS = {"main","index","app","game","script","bundle","loader","engine","vendor","runtime","framework","manifest","service-worker","worker","ruffle","gamesnacks","analytics","google-analytics","gtag","jquery","phaser","pixi","createjs","three","babylon","playcanvas","style","styles","global","config","settings","utils","helpers","favicon","logo","icon","font","fonts","common","shared","nape","bluebird","window","api","ga","sdk","js1","appnewgm"}
KNOWN = {
"2048":"2048","adofai":"A Dance of Fire and Ice","amongus":"Among Us","b3313":"B3313",
"brawlstars":"Brawl Stars","bowmasters":"Bowmasters","crazycattle3d":"Crazy Cattle 3D","cc3dmobile":"Crazy Cattle 3D Mobile",
"drivemad":"Drive Mad","fnaf":"Five Nights at Freddy's","fnaf1":"Five Nights at Freddy's","fivenightsatfreddy":"Five Nights at Freddy's","fivenightsatfreddys":"Five Nights at Freddy's",
"fnaf2":"Five Nights at Freddy's 2","fnaf3":"Five Nights at Freddy's 3","fnaf4":"Five Nights at Freddy's 4","donottakethiscathome":"Do Not Take This Cat Home",
"geometrydash":"Geometry Dash","gunmayhem":"Gun Mayhem","motox3m":"Moto X3M","motox3m2":"Moto X3M 2",
"motox3m3":"Moto X3M 3","motox3m4":"Moto X3M 4","motox3mpoolparty":"Moto X3M Pool Party",
"ovo":"OvO","pvz":"Plants vs. Zombies","retrobowl":"Retro Bowl","subwaysurfers":"Subway Surfers",
"templerun2":"Temple Run 2","theworldshardestgame":"The World's Hardest Game",
"theworldshardestgame4":"The World's Hardest Game 4","worlds4":"The World's Hardest Game 4",
"1v1lol":"1v1.LOL","1v1tennis":"1v1 Tennis","100in1nes":"100-in-1 NES","soundboard":"Soundboard",
"thisistheonlylevel2":"This Is the Only Level 2","worldbox":"WorldBox","tombofthemask":"Tomb of the Mask","learn2fly2":"Learn to Fly 2",
"endoparasitic2":"Endoparasitic 2","ss f1":"Super Smash Flash 1","ssf1":"Super Smash Flash 1",
"jsab":"Just Shapes & Beats","roam0120":"Roam 0120","17bucks":"17 Bucks",
"fpaworld3":"FPA World 3","tta3secure":"TTA3 Secure","tboiwotl":"The Binding of Isaac: Wrath of the Lamb",
"tboiwotlv1666":"The Binding of Isaac: Wrath of the Lamb v1.666",
"gnmath":"GN-Math","sm64":"Super Mario 64","angrybirdschromesourcehtml5":"Angry Birds Chrome",
"googlefeudmain":"Google Feud","bobtherobber2":"Bob the Robber 2"
}

def norm(value):
    text=unicodedata.normalize("NFKD",str(value or ""))
    text="".join(c for c in text if not unicodedata.combining(c)).casefold()
    return re.sub(r"[^a-z0-9]+","",text)

# Canonical display names for well-known games and observed source-title variants.
# Keys are normalized so punctuation/case changes in upstream metadata still match.
TITLE_OVERRIDES = {
    "soniccd": "Sonic CD",
    "oneshot": "OneShot",
    "oneshotworldmachineedition": "OneShot: World Machine Edition",
    "mxoffroadmountainbike": "MX Offroad Mountain Bike",
    "playblackjack": "Play Blackjack",
    "gncodeeditor": "GN Code Editor",
    "themanfromthewindow": "The Man from the Window",
    "oshioshipunch": "Oshi Oshi Punch",
    "roomsort": "Room Sort",
    "fnafworld": "FNaF World",
    "rereun": "RE:RUN",
    "repo": "R.E.P.O.",
    "pokemonheartgold": "Pokémon HeartGold",
    "pokemonred": "Pokémon Red",
    "dimensionincident": "Dimension Incident",
    "fpnfullyrecraftedweb": "FPN Fully Recrafted Web",
    "whosyourdaddy": "Who's Your Daddy",
    "lethalape": "Lethal Ape",
    "rocketgoal": "Rocket Goal",
    "miside": "MiSide",
    "cloverpit": "CloverPit",
    "minutestilldawn": "Minutes Till Dawn",
    "lobotomycorporation": "Lobotomy Corporation",
    "ravenfieldsteam": "Ravenfield Steam",
    "dontyoulectureme": "Don't You Lecture Me",
    "highwayracer2remastered": "Highway Racer 2 Remastered",
    "sonicexeoriginal": "Sonic.EXE (Original)",
    "javascriptps1": "JavaScript PS1",
    "scaryshawarmakiosktheanomaly": "Scary Shawarma Kiosk: The Anomaly",
    "plantsvszombiesgotyedition": "Plants vs. Zombies GOTY Edition",
    "chatbotai aigpt": "Chat Bot AI (A.I. GPT)",
    "celestepico": "Celeste PICO",
    "ninjavsevilcorp": "Ninja vs. EvilCorp",
    "gettingoveritwithbennettfoddy": "Getting Over It with Bennett Foddy",
    "thelegendofzeldaocarinaoftime": "The Legend of Zelda: Ocarina of Time",
    "thelegendofzeldamajoras mask": "The Legend of Zelda: Majora's Mask",
    "fridaynightfunkinvsdaveandbambiv3": "Friday Night Funkin': Vs. Dave and Bambi v3",
    "fridaynightfunkinvsundertale": "Friday Night Funkin': Vs. Undertale",
    "needforspeedcarbon": "Need for Speed: Carbon",
    "pacmanworld": "Pac-Man World",
    "pacmanworld2": "Pac-Man World 2",
    "dantheman": "Dan the Man",
    "mutilateadoll2": "Mutilate a Doll 2",
    "fivenightsatfreddysintothepit": "Five Nights at Freddy's: Into the Pit",
    "breathofthewildnds": "Breath of the Wild NDS",
    "scampton the great": "Scampton the Great",
    "peak": "PEAK",
    "endroll": "ENDROLL",
    "fish": "FISH",
}
CANONICAL_TITLES = {norm(key): value for key, value in KNOWN.items()}
CANONICAL_TITLES.update({norm(key): value for key, value in TITLE_OVERRIDES.items()})

TITLE_SMALL_WORDS = {
    "a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into",
    "nor", "of", "off", "on", "onto", "or", "over", "per", "the", "to", "up",
    "via", "vs", "with", "without",
}
TITLE_ACRONYMS = {
    "3d": "3D", "4k": "4K", "ai": "AI", "api": "API", "bopcity": "BOPCITY",
    "cg": "CG", "fps": "FPS", "fnf": "FNF", "fpn": "FPN", "fc": "FC", "goty": "GOTY",
    "gn": "GN", "html5": "HTML5", "ld47": "LD47", "mmo": "MMO", "mx": "MX",
    "nds": "NDS", "nes": "NES", "ps1": "PS1", "rpg": "RPG", "swat": "SWAT",
    "vr": "VR", "usa": "USA", "uk": "UK", "pico": "PICO",
    "cd": "CD", "cpu": "CPU", "dlc": "DLC", "ds": "DS", "dsi": "DSi",
    "gba": "GBA", "gbc": "GBC", "gta": "GTA", "html": "HTML", "js": "JS",
    "ps2": "PS2", "ps3": "PS3", "ps4": "PS4", "ps5": "PS5", "snes": "SNES",
}
TITLE_WORD_RE = re.compile(r"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*")

def format_display_title(value):
    """Normalize imported names to readable title case without flattening known branding."""
    text=html.unescape(str(value or ""))
    text=re.sub(r"<[^>]*>"," ",text)
    text=text.replace("_"," ")
    text=re.sub(r"\s+"," ",text).strip(" \t\r\n-_|•:")
    text=re.sub(r"\s+([,.;:!?])",r"\1",text)
    text=re.sub(r"([,;!?])(?=\S)",r"\1 ",text)
    text=re.sub(r":(?=\S)",": ",text)
    if not text:
        return ""
    key=norm(text)
    if key in CANONICAL_TITLES:
        return CANONICAL_TITLES[key]

    # Most upstream IDs/title fields use CamelCase; add spaces only when no
    # explicit canonical brand style matched above.
    text=re.sub(r"(?<=[a-z0-9])(?=[A-Z])"," ",text)
    text=re.sub(r"(?<=[A-Z])(?=[A-Z][a-z])"," ",text)
    text=re.sub(r"\s+"," ",text).strip()
    matches=list(TITLE_WORD_RE.finditer(text))
    if not matches:
        return text
    out=[]
    cursor=0
    have_word=False
    for match in matches:
        separator=text[cursor:match.start()]
        out.append(separator)
        word=match.group(0)
        lowered=word.casefold()
        after_colon=":" in separator
        if lowered in TITLE_ACRONYMS:
            fixed=TITLE_ACRONYMS[lowered]
        elif have_word and not after_colon and lowered in TITLE_SMALL_WORDS:
            fixed=lowered
        elif re.fullmatch(r"[vV]\d+(?:[.-]\d+)*",word):
            # Preserve version markers such as v1.666 and v3.
            fixed=word
        elif re.fullmatch(r"[A-Za-z]+\d+[A-Za-z0-9]*",word):
            # Keep source spelling for mixed alpha/numeric build labels such as b1.3.
            fixed=word
        else:
            fixed=lowered[:1].upper()+lowered[1:]
        out.append(fixed)
        cursor=match.end()
        have_word=True
    out.append(text[cursor:])
    return "".join(out).strip()

def normalize_imported_entry(row):
    """Return an imported catalog row with a consistently formatted display name."""
    normalized=dict(row)
    original=str(normalized.get("name") or "")
    formatted=format_display_title(original)
    if formatted:
        normalized["name"]=formatted
    return normalized, (original != normalized.get("name",original))


def generic_title(value):
    value=re.sub(r"\s+"," ",html.unescape(str(value or ""))).strip(" \t\r\n-_|•:")
    key=norm(value)
    return (not value or value.casefold() in GENERIC or len(value)>100 or len(key)<3
            or not re.search(r"[A-Za-z0-9]",value)
            or bool(re.search(r"\b(?:this|the)\s+\w+\s+version\s+is\s+broken\b",value,re.I))
            or bool(re.search(r"\.(?:min\.)?(?:m?js|cjs|css|json|xml|wasm|data|swf|svg|png|jpe?g|webp|ico|woff2?|ttf|zip)$",value,re.I))
            or bool(re.search(r"\b(?:sdk|loader)\s*(?:\.(?:m?js|cjs))?$",value,re.I))
            or key in {norm("keyboard controls"),norm("sandboxels introduction controls")}
            or (len(value)>72 and len(value.split())>9)
            or bool(re.match(r"^(?:this file is from\b|pick a name\b|click to (?:play|start)\b|last updated\b|uploaded on\b|game will launch in\b|launching game in\b)",value,re.I))
            or bool(re.search(r"\b\d{1,2}/\d{1,2}/\d{2,4}\b",value) and "file" in value.casefold())
            or (len(key)>=9 and sum(ch.isdigit() for ch in key)>=3 and sum(ch.isdigit() for ch in key)/len(key)>=0.22)
            or (len(key)>=12 and sum(ch.isdigit() for ch in key)>=2 and sum(ch in "aeiou" for ch in key)/len(key)<0.22))

def slug_title(value):
    raw=unquote(value or "").strip().strip("/")
    raw=re.sub(r"\.(?:min\.)?(?:html?|mjs|cjs|js|swf|wasm|data|json|xml|css|png|jpe?g|svg|webp|ico|zip)(?:\.[a-z0-9]+)?$","",raw,flags=re.I)
    raw=re.sub(r"\.(?:min|bundle)$","",raw,flags=re.I)
    # UGS encrypted asset filenames sometimes prefix the actual game slug with a numeric ID.
    raw=re.sub(r"^\d{3,}[_\s]+(?=[A-Za-z])","",raw)
    key=norm(raw)
    if key in CANONICAL_TITLES: return CANONICAL_TITLES[key]
    if key in {norm(x) for x in GENERIC_PATH | GENERIC} or key in {norm(x) for x in GENERIC_REPOS} or key in {norm(x) for x in COMMON_ASSETS}: return ""
    if len(key)<3 or re.fullmatch(r"\d{3,}",raw) or re.fullmatch(r"[a-f0-9]{18,}",raw,re.I): return ""
    if (len(key)>=9 and sum(ch.isdigit() for ch in key)>=3 and sum(ch.isdigit() for ch in key)/len(key)>=0.22) or (len(key)>=12 and sum(ch.isdigit() for ch in key)>=2 and sum(ch in "aeiou" for ch in key)/len(key)<0.22): return ""
    value=re.sub(r"([A-Z]+)([A-Z][a-z])",r"\1 \2",raw)
    value=re.sub(r"(?<=[a-z0-9])(?=[A-Z])"," ",value)
    value=re.sub(r"(?<=[A-Za-z])(?=\d)"," ",value)
    value=re.sub(r"[_\-]+"," ",value)
    value=re.sub(r"\s+"," ",value).strip()
    value=re.sub(r"\bmotox3m\b","Moto X3M",value,flags=re.I)
    value=re.sub(r"\badofai\b","A Dance of Fire and Ice",value,flags=re.I)
    value=re.sub(r"\b1v1lol\b","1v1.LOL",value,flags=re.I)
    value=re.sub(r"\b3d\b","3D",value,flags=re.I)
    value=re.sub(r"\bnes\b","NES",value,flags=re.I)
    return format_display_title(value)

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.titles={"title":[],"h1":[],"h2":[],"custom":[]}
        self.active=None; self.active_tag=None; self.active_text=[]
        self.meta=[]; self.urls=[]; self.base_href=""
        self.has_game_surface=False

    def _finish_active(self):
        if self.active in self.titles:
            value=re.sub(r"\s+"," "," ".join(self.active_text)).strip()
            if value:
                self.titles[self.active].append(value)
        self.active=None
        self.active_tag=None
        self.active_text=[]

    def handle_starttag(self,tag,attrs):
        t=tag.casefold(); a={str(k).casefold():(v or "") for k,v in attrs}
        if t in {"title","h1","h2"}:
            # Keep separate elements separate: a page can contain several h1s,
            # and merging them creates fake game names from menus and UI labels.
            self._finish_active()
            self.active=t; self.active_tag=t; self.active_text=[]
        elif self.active is None:
            class_or_id=(a.get("class","")+" "+a.get("id","")).casefold()
            if t in {"div","span","p","strong"} and re.search(r"(?:^|[\s_-])(?:loading-title|game-title|product-title|game-name|gametitle|game-title-text)(?:$|[\s_-])",class_or_id):
                self.active="custom"; self.active_tag=t; self.active_text=[]
        if t=="meta":
            key=a.get("property") or a.get("name") or a.get("itemprop") or ""
            if key and a.get("content"): self.meta.append((key.casefold(),html.unescape(a["content"].strip())))
        if t=="base" and a.get("href") and not self.base_href: self.base_href=a["href"].strip()
        if t in {"script","iframe","embed","source","audio","video","img","link","object","param"}:
            for attr in ("src","href","data","value"):
                val=a.get(attr,"").strip()
                if val: self.urls.append((t,val))
        if t in {"iframe","canvas","object","embed","audio","video"}: self.has_game_surface=True
        for attr in ("id","class"):
            if re.search(r"(?:game|canvas|player|unity|ruffle)",a.get(attr,""),re.I): self.has_game_surface=True

    def handle_endtag(self,tag):
        if tag.casefold()==self.active_tag:
            self._finish_active()

    def handle_data(self,data):
        val=data.strip()
        if val and self.active in self.titles:
            self.active_text.append(val)

    def close(self):
        super().close()
        self._finish_active()

def cdn_details(raw):
    try: parsed=urlsplit(html.unescape(raw.strip()))
    except ValueError: return None
    host=(parsed.hostname or "").casefold(); parts=[unquote(p) for p in parsed.path.split("/") if p]
    if host=="cdn.jsdelivr.net" and len(parts)>=3 and parts[0].casefold()=="gh":
        repo,_,ref=parts[2].partition("@")
        return {"owner":parts[1],"repo":repo,"ref":ref,"rest":parts[3:]} if repo else None
    if host in {"rawcdn.githack.com","raw.githack.com","raw.githubusercontent.com"} and len(parts)>=3:
        return {"owner":parts[0],"repo":parts[1],"ref":parts[2],"rest":parts[3:]}
    return None

def safe_slug(value):
    value=unquote(value or "").strip().strip("/")
    value=re.sub(r"^\d{3,}[_\s]+(?=[A-Za-z])","",value)
    key=norm(value)
    if key in KNOWN: return KNOWN[key]
    if not value or ".github.io" in value.casefold() or len(key)<=3 or key in {norm(x) for x in GENERIC_PATH | GENERIC | GENERIC_REPOS | COMMON_ASSETS}: return ""
    if re.fullmatch(r"\d{3,}",value) or re.fullmatch(r"[a-f0-9]{18,}",value,re.I): return ""
    if value.casefold().endswith((".css",".json",".xml",".png",".jpg",".jpeg",".gif",".svg",".ico",".woff",".woff2",".ttf",".map")): return ""
    result=slug_title(value)
    return "" if generic_title(result) else result

def url_candidates(raw):
    details=cdn_details(raw)
    if not details: return []
    rest=details["rest"]; choices=[]
    repo_key=norm(details["repo"])
    tail=norm(rest[-1]) if rest else ""
    # These short folders are version names within known game repositories, not titles themselves.
    contextual={}
    if repo_key=="fnaf":
        contextual={
            "sl":"Five Nights at Freddy's: Sister Location",
            "w":"FNaF World",
            "ps":"Freddy Fazbear's Pizzeria Simulator",
            "ucn":"Ultimate Custom Night",
            "3":"Five Nights at Freddy's 3",
            "4":"Five Nights at Freddy's 4",
            "4halloween":"Five Nights at Freddy's 4: Halloween Edition",
        }
    elif repo_key=="cuttheropegames" and tail=="og":
        contextual={"og":"Cut the Rope"}
    elif repo_key=="vex" and tail in {"4","5"}:
        contextual={tail:"Vex "+tail}
    elif repo_key=="slendytubbies" and tail=="2d":
        contextual={"2d":"Slendytubbies 2D"}
    if tail in contextual:
        choices.append((103,contextual[tail],raw))
    meaningful=[part for part in rest if norm(part) not in {norm(x) for x in GENERIC_PATH}]
    for part in reversed(meaningful):
        cand=safe_slug(PurePosixPath(part).name)
        if cand:
            choices.append((84 if re.search(r"\.[a-z0-9]{1,8}$",part,re.I) else 92,cand,raw)); break
    for part in reversed(rest):
        stem=PurePosixPath(part).name; cand=safe_slug(stem)
        if cand and (stem.casefold().endswith((".swf",".wasm",".unityweb",".data")) or
                     (stem.casefold().endswith((".js",".mjs")) and norm(stem) not in {norm(x) for x in COMMON_ASSETS})):
            choices.append((89,cand,raw)); break
    repo=safe_slug(details["repo"])
    if repo: choices.append((65,repo,raw))
    return choices

def clean_title(value):
    value=html.unescape(str(value or ""))
    value=re.sub(r"<[^>]*>"," ",value)
    value=re.sub(r"\s+"," ",value).strip(" \t\r\n-_|•:")
    value=re.sub(r"\s+(?:\||—|–)\s+(?:unblocked|html5 game|online game|free game).*$","",value,flags=re.I)
    value=re.sub(r"\s*\((?:html\s+by|game\s+by|by)\s+[^)]+\)\s*$","",value,flags=re.I)
    return format_display_title(value)[:100]

def structured_game_titles(document):
    """Prefer a source page's explicit VideoGame name over unrelated headings."""
    choices=[]
    pattern=r"""<script\b[^>]*\btype\s*=\s*["']application/ld\+json["'][^>]*>([\s\S]*?)</script\s*>"""
    for match in re.finditer(pattern,document[:2_000_000],re.I):
        try:
            payload=json.loads(html.unescape(match.group(1)).strip())
        except (TypeError,ValueError):
            continue
        pending=[payload]; visited=0
        while pending and visited<2500:
            node=pending.pop()
            if isinstance(node,list):
                pending.extend(node[:200])
                continue
            if not isinstance(node,dict):
                continue
            visited+=1
            types=node.get("@type",[])
            if isinstance(types,str): types=[types]
            if any(isinstance(value,str) and norm(value) in {"videogame","game"} for value in types):
                title=clean_title(node.get("name"))
                if not generic_title(title):
                    choices.append((120,title,"jsonld:VideoGame"))
            for field in ("@graph","mainEntity","subjectOf","hasPart","itemListElement","@included"):
                child=node.get(field)
                if isinstance(child,(dict,list)): pending.append(child)
    return choices

def extract_name(document,parser):
    choices=structured_game_titles(document)
    for key,value in parser.meta:
        if key in {"og:title","twitter:title","title","application-name","apple-mobile-web-app-title"}:
            title=clean_title(value)
            if not generic_title(title):
                choices.append((110 if key=="og:title" else 108 if key in {"title","application-name","apple-mobile-web-app-title"} else 106,title,"meta:"+key))
    for tag,priority in (("title",104),("custom",102),("h1",100),("h2",88)):
        for raw_title in parser.titles[tag]:
            title=clean_title(raw_title)
            if not generic_title(title): choices.append((priority,title,tag))
    patterns=(r"""(?:productName|gameName|gameTitle|game_name|game_title|appName|appTitle)\s*[:=]\s*["']([^"'<>\r\n]{2,100})["']""",r"""document\.title\s*=\s*["']([^"'<>\r\n]{2,100})["']""")
    for pattern in patterns:
        for match in re.finditer(pattern,document[:2_000_000],re.I):
            title=clean_title(match.group(1))
            if not generic_title(title): choices.append((95,title,"inline-config")); break
    if parser.base_href: choices.extend(url_candidates(parser.base_href))
    for _tag,url in parser.urls[:300]:
        if any(x in url.casefold() for x in ("googletagmanager","google-analytics","googlesyndication","pagead","ruffle-rs","gamesnacks.js","jquery","fontawesome")): continue
        choices.extend(url_candidates(url))
    if not choices: return None,"no reliable title evidence"
    choices.sort(key=lambda x:x[0],reverse=True)
    for _score,title,source in choices:
        if not generic_title(title): return clean_title(title),source
    return None,"only generic title evidence"

def fingerprints(parser):
    """Return identity fingerprints for game roots and runtime assets, not shared styling."""
    found=set()
    if parser.base_href:
        d=cdn_details(parser.base_href)
        if d:
            rest=[norm(part) for part in d["rest"] if part]
            repo_norm=norm(d["repo"])
            if rest or repo_norm not in {norm(x) for x in GENERIC_REPOS}:
                found.add("/".join([d["owner"].casefold(),repo_norm,*rest]))
    # Ignore CSS, images, fonts, analytics, and other common support assets.
    # Those are often shared by different games and are not safe duplicate IDs.
    for tag,raw in parser.urls[:300]:
        if tag not in {"script","object","embed","param"}: continue
        d=cdn_details(raw)
        if not d: continue
        parsed=urlsplit(raw)
        filename=PurePosixPath(unquote(parsed.path)).name
        suffix=PurePosixPath(filename).suffix.casefold()
        if suffix not in {".swf",".wasm",".unityweb",".data",".js",".mjs",".html",".htm"}: continue
        if norm(PurePosixPath(filename).stem) in {norm(x) for x in COMMON_ASSETS}: continue
        parts=[norm(part) for part in d["rest"] if part]
        if not parts: continue
        found.add("/".join([d["owner"].casefold(),norm(d["repo"]),*parts]))
    return found

def local_html_fingerprints(rows, root=ROOT):
    """Index source identities from existing local game HTML to avoid re-importing copies."""
    root=Path(root).resolve()
    found={}
    for row in rows:
        raw=str(row.get("path") or "").strip()
        raw=re.split(r"[?#]",raw,maxsplit=1)[0]
        if not raw or re.match(r"^https?://",raw,re.I):
            continue
        relative=PurePosixPath(unquote(raw.lstrip("/")))
        if not relative.parts or any(part in {"",".",".."} for part in relative.parts):
            continue
        file=(root/Path(*relative.parts)).resolve()
        try:
            file.relative_to(root)
        except ValueError:
            continue
        if not file.is_file() or file.suffix.casefold() not in {".html",".htm"}:
            continue
        try:
            doc=file.read_text(encoding="utf-8",errors="replace")
        except OSError:
            continue
        parser=PageParser()
        try:
            parser.feed(doc); parser.close()
        except Exception:
            pass
        label=f"{str(row.get('name') or relative.name)} ({relative.as_posix()})"
        for fp in fingerprints(parser):
            found.setdefault(fp,label)
    return found

def should_skip_runtime(document,parser):
    lower=document[:2_000_000].casefold()
    if "this minecraft version is broken" in lower or "use either 1.8 or 1.12 sorry" in lower:
        return "known broken placeholder page"
    if not parser.has_game_surface and not parser.base_href and not any(
        x in lower for x in ("requestanimationframe","createunityinstance","ruffle-player","game-loop","gameloop","new phaser")
    ) and not re.search(r"<canvas\b|<iframe\b|<object\b|<embed\b",document,re.I):
        return "no credible game surface"
    return None

def aliases_for_row(row):
    out=set()
    def add(value):
        key=norm(value)
        if not key: return
        out.add(key)
        if key in CANONICAL_TITLES:
            out.add(norm(CANONICAL_TITLES[key]))
    add(row.get("name"))
    source_path=str(row.get("source_path") or "").replace("\\","/")
    if source_path:
        stem=PurePosixPath(source_path).stem
        add(stem)
        if source_path.casefold().startswith("ugs-files/") and stem.casefold().startswith("cl") and len(stem)>2:
            add(stem[2:])
    raw=str(row.get("path") or "")
    if not raw.startswith("http"):
        parent=PurePosixPath(unquote(raw)).parent.name
        if parent: out.add(norm(parent))
    else:
        # Local catalog entries can carry a relative path in an absolute CDN or worker URL.
        match=re.search(r"pages/lessons/([^/?]+)/",raw,re.I)
        if match: out.add(norm(unquote(match.group(1))))
    return out

def read_array(path):
    raw=path.read_text(encoding="utf-8")
    try:
        value=json.loads(raw)
    except json.JSONDecodeError:
        value=json.loads(re.sub(r",(\s*[}\]])",r"\1",raw))
    if not isinstance(value,list) or any(not isinstance(x,dict) for x in value): raise ValueError(str(path)+" must be an array of objects")
    return value


def external_source_exclusion(source_path):
    """Return a reason for catalog inputs that are not standalone games."""
    normalized=str(source_path or "").replace(chr(92),"/").strip("/").casefold()
    if normalized=="stockable/sites/gnmath.svg":
        return "external multi-game portal is not a standalone game entry"
    return None

def excluded_catalog_runtime(relative):
    """Keep a restricted legacy payload out of the public game catalog."""
    return PurePosixPath(str(relative or "")).name.casefold()=="866.html"

def needs_worker_html_mime_proxy(relative, parser=None):
    """Use the Worker for HTML documents so text/plain upstreams still launch as pages."""
    suffix=PurePosixPath(str(relative or "")).suffix.casefold()
    # Imported games can be served from repositories with inconsistent MIME
    # metadata. Proxy the one document per launch; nested JS/WASM/images stay
    # direct to their upstream CDNs and no longer generate extra Worker hits.
    return suffix in {".html",".htm",".html-a"}

def catalog_url(relative, source_commit, parser=None, repository="Ultimate-Guy/cosmicgames2"):
    """Build a revision-pinned URL; use the Worker only for HTML with a known MIME problem."""
    cleaned=str(relative or "").replace(chr(92),"/").lstrip("/")
    parts=PurePosixPath(cleaned).parts
    if not cleaned or any(part in {"",".",".."} for part in parts):
        raise ValueError("Unsafe catalog source path: "+repr(relative))
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+",str(repository)):
        raise ValueError("Unsafe catalog source repository: "+repr(repository))
    if not re.fullmatch(r"[0-9a-f]{40}",str(source_commit),re.I):
        raise ValueError("Catalog source must be pinned to a full commit SHA.")
    encoded=quote(cleaned,safe="/")
    if needs_worker_html_mime_proxy(cleaned,parser):
        return f"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/{repository}@{source_commit}/{encoded}"
    return f"https://cdn.jsdelivr.net/gh/{repository}@{source_commit}/{encoded}"

def gnmath_html_filename(zone):
    """Resolve a GN-Math zones record to one HTML file in the pinned source checkout."""
    if not isinstance(zone,dict):
        return None
    raw=str(zone.get("url") or "").strip()
    marker="{HTML_URL}/"
    if not raw.startswith(marker):
        return None
    filename=raw[len(marker):]
    # The public source catalog includes one name ending in .html-a.
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.() -]*\.html(?:-[a-z0-9]+)?",filename,re.I):
        return None
    if PurePosixPath(filename).name!=filename or filename in {".",".."}:
        return None
    return filename

def gnmath_catalog_entry(zone, assets_commit, html_commit):
    """Build an individual game record from GN-Math's public zones metadata."""
    filename=gnmath_html_filename(zone)
    if not filename:
        return None
    try:
        game_id=int(zone.get("id"))
    except (TypeError,ValueError):
        return None
    if game_id<0:
        return None
    name=format_display_title(zone.get("name") or "")
    if not name or not norm(name):
        return None
    special=zone.get("special",[])
    if not isinstance(special,list):
        special=[special]
    special=[str(value).strip() for value in special if str(value).strip()]
    key=norm(name)
    category="Multiplayer" if any(x in key for x in ("multiplayer","soccer","basketball","football","brawl","party","racing")) else "Puzzle" if any(x in key for x in ("puzzle","2048","chess","wordle","sudoku","mahjong","tetris")) else "Arcade"
    return {
        "name":name,
        "path":catalog_url(filename,html_commit,repository="freebuisness/html"),
        "category":category,
        "tags":["GN-Math",*special],
        "featured":False,
        "source":"GN-Math",
        "source_path":f"gn-math/assets/zones.json#{game_id}",
        "revision":assets_commit,
        "html_revision":html_commit,
        "gnmath_id":game_id,
        "name_evidence":"gn-math/assets/zones.json name"
    }

def main():
    cli=argparse.ArgumentParser()
    cli.add_argument("--source",required=True,type=Path)
    cli.add_argument("--source-commit",required=True)
    cli.add_argument("--stockable-commit",required=True)
    cli.add_argument("--cosmicgames-commit",required=True)
    cli.add_argument("--existing-source",required=True,type=Path)
    cli.add_argument("--gnmath-assets",required=True,type=Path)
    cli.add_argument("--gnmath-html",required=True,type=Path)
    cli.add_argument("--gnmath-assets-commit",required=True)
    cli.add_argument("--gnmath-html-commit",required=True)
    args=cli.parse_args()
    commits=(args.source_commit,args.stockable_commit,args.cosmicgames_commit,args.gnmath_assets_commit,args.gnmath_html_commit)
    if not all(re.fullmatch(r"[0-9a-f]{40}",value,re.I) for value in commits):
        raise SystemExit("All upstream sources must be pinned to full commit SHAs.")
    source=args.source.resolve(); old_source=args.existing_source.resolve()
    gnmath_assets=args.gnmath_assets.resolve(); gnmath_html=args.gnmath_html.resolve()
    if not source.is_dir() or not old_source.is_dir() or not gnmath_assets.is_dir() or not gnmath_html.is_dir():
        raise SystemExit("All four source repository checkouts are required.")
    local=read_array(LOCAL_REGISTRY)
    raw_previous=read_array(IMPORTED_REGISTRY)
    previous=[]
    title_normalizations=[]
    for row in raw_previous:
        normalized,changed=normalize_imported_entry(row)
        previous.append(normalized)
        if changed:
            title_normalizations.append({
                "source":str(row.get("source") or ""),
                "source_path":str(row.get("source_path") or row.get("path") or ""),
                "original_name":str(row.get("name") or ""),
                "normalized_name":str(normalized.get("name") or "")
            })
    owned=lambda row: (
        (str(row.get("source","")).casefold()=="ugs2" and str(row.get("source_path","")).casefold().startswith("cosmicgames2/"))
        or (str(row.get("source","")).casefold()=="gn-math" and str(row.get("source_path","")).casefold().startswith("gn-math/"))
        or (str(row.get("source","")).casefold()=="stockable" and str(row.get("source_path","")).casefold()=="stockable/sites/gnmath.svg")
    )
    # Keep one entry per normalized title across the pre-existing catalogs.
    # Prefer local games, then the first legacy UGS entry; report removed legacy
    # duplicates rather than letting them block the new source import.
    retained=[]; legacy_duplicates=[]
    retained_title_owner={norm(row.get("name")):str(row.get("source_path") or row.get("path") or row.get("name")) for row in local if norm(row.get("name"))}
    for row in previous:
        if owned(row): continue
        key=norm(row.get("name"))
        if not key:
            legacy_duplicates.append({"name":row.get("name"),"source_path":row.get("source_path"),"reason":"title contains no searchable letters or numbers"})
            continue
        if key in retained_title_owner:
            legacy_duplicates.append({"name":row.get("name"),"source_path":row.get("source_path"),"reason":"normalized title duplicates "+retained_title_owner[key]})
            continue
        retained.append(row)
        retained_title_owner[key]=str(row.get("source_path") or row.get("path") or row.get("name"))
    aliases=set()
    for row in local+retained: aliases.update(aliases_for_row(row))
    existing_fingerprints=local_html_fingerprints(local)
    old_root=old_source/"UGS-Files" if (old_source/"UGS-Files").is_dir() else old_source
    for file in sorted(p for p in old_root.rglob("*") if p.is_file() and p.suffix.casefold() in {".html",".htm"}):
        try: doc=file.read_text(encoding="utf-8",errors="replace")
        except OSError: continue
        parser=PageParser()
        try: parser.feed(doc); parser.close()
        except Exception: pass
        name,_=extract_name(doc,parser)
        if name: aliases.update(aliases_for_row({"name":name}))
        stem=file.stem.casefold()
        if stem.startswith("cl") and len(stem)>2: aliases.update(aliases_for_row({"name":stem[2:]}))
        for fp in fingerprints(parser): existing_fingerprints.setdefault(fp,file.name)
    candidates=sorted(p for p in source.rglob("*") if p.is_file() and p.suffix.casefold() in {".html",".htm"} and ".git" not in p.parts)
    zones=read_array(gnmath_assets/"zones.json")
    added=[]; duplicate_rows=list(legacy_duplicates); unresolved=[]; blocked=[]
    seen_titles={}; seen_fingerprints={}; seen_content={}
    for file in candidates:
        raw=file.read_bytes()
        blob=hashlib.sha1(b"blob "+str(len(raw)).encode("ascii")+b"\0"+raw).hexdigest()
        doc=raw.decode("utf-8",errors="replace")
        parser=PageParser()
        try: parser.feed(doc); parser.close()
        except Exception: pass
        relative=file.relative_to(source).as_posix()
        if excluded_catalog_runtime(relative):
            blocked.append({"file":relative,"reason":"restricted catalog content is not imported"})
            continue
        lower=doc[:2_000_000].casefold()
        reason=should_skip_runtime(doc,parser)
        if reason:
            blocked.append({"file":relative,"reason":reason}); continue
        name,evidence=extract_name(doc,parser)
        if not name:
            unresolved.append({"file":relative,"reason":evidence}); continue
        if not parser.has_game_surface and not parser.base_href and not any(x in lower for x in ("requestanimationframe","createunityinstance","ruffle-player","game-loop","gameloop","new phaser")):
            # Allow inline games with substantial game-specific runtime code, but
            # don't catalog plain notice pages that only happen to have a script.
            if not re.search(r"<canvas\b|<iframe\b|<object\b|<embed\b",doc,re.I):
                blocked.append({"file":relative,"name":name,"reason":"no credible game surface"}); continue
        fps=fingerprints(parser); key=norm(name)
        collision=next((fp for fp in sorted(fps) if fp in existing_fingerprints),None)
        if collision:
            duplicate_rows.append({"file":relative,"name":name,"reason":"same game CDN source as existing Cosmic game/source "+existing_fingerprints[collision]}); continue
        collision=next((fp for fp in sorted(fps) if fp in seen_fingerprints),None)
        if collision:
            duplicate_rows.append({"file":relative,"name":name,"reason":"same CDN source as "+seen_fingerprints[collision]}); continue
        if blob in seen_content:
            duplicate_rows.append({"file":relative,"name":name,"reason":"identical HTML to "+seen_content[blob]}); continue
        if key in aliases:
            duplicate_rows.append({"file":relative,"name":name,"reason":"duplicate of an existing Cosmic game"}); continue
        if key in seen_titles:
            duplicate_rows.append({"file":relative,"name":name,"reason":"duplicate title of "+seen_titles[key]}); continue
        entry={"name":name,"path":catalog_url(relative,args.source_commit,parser),
               "category":"Utility" if any(x in key for x in ("math","soundboard","calculator","typing","education")) else "Puzzle" if any(x in key for x in ("puzzle","2048","chess","wordle","sudoku","mahjong")) else "Multiplayer" if any(x in key for x in ("multiplayer","soccer","basketball","football","brawl","party","racing")) else "Arcade",
               "tags":["UGS2"],"featured":False,"source":"UGS2","source_path":"cosmicgames2/"+relative,
               "revision":args.source_commit,"name_evidence":evidence}
        added.append(entry); seen_titles[key]=relative; seen_content[blob]=relative
        for fp in fps: seen_fingerprints[fp]=relative
        aliases.add(key)
    # Import the public GN-Math game list as individual, pinned HTML entries.
    gnmath_added=[]
    gnmath_blocked=[]
    gnmath_duplicates=0
    gnmath_skipped_ids=[]
    for zone in zones:
        try:
            zone_id=int(zone.get("id"))
        except (TypeError,ValueError):
            blocked.append({"source":"GN-Math","file":str(zone.get("url") or ""),"name":zone.get("name"),"reason":"invalid or missing numeric game ID"})
            gnmath_blocked.append(zone)
            continue
        if zone_id<0:
            gnmath_skipped_ids.append(zone_id)
            continue
        filename=gnmath_html_filename(zone)
        entry=gnmath_catalog_entry(zone,args.gnmath_assets_commit,args.gnmath_html_commit)
        if not filename or not entry:
            blocked.append({"source":"GN-Math","file":str(zone.get("url") or ""),"name":zone.get("name"),"reason":"unsupported GN-Math URL or missing game metadata"})
            gnmath_blocked.append(zone)
            continue
        source_file=gnmath_html/filename
        if not source_file.is_file():
            blocked.append({"source":"GN-Math","file":filename,"name":entry["name"],"reason":"pinned HTML source file is missing"})
            gnmath_blocked.append(zone)
            continue
        key=norm(entry["name"])
        if not key:
            unresolved.append({"source":"GN-Math","file":filename,"reason":"empty searchable game title"})
            continue
        if key in aliases or key in seen_titles:
            duplicate_rows.append({"source":"GN-Math","file":filename,"name":entry["name"],"reason":"duplicate of an existing Cosmic or imported game"})
            gnmath_duplicates+=1
            continue
        raw=source_file.read_bytes()
        blob=hashlib.sha1(b"blob "+str(len(raw)).encode("ascii")+b"\0"+raw).hexdigest()
        doc=raw.decode("utf-8",errors="replace")
        parser=PageParser()
        try:
            parser.feed(doc); parser.close()
        except Exception:
            pass
        skip_reason=should_skip_runtime(doc,parser)
        if skip_reason:
            blocked.append({"source":"GN-Math","file":filename,"name":entry["name"],"reason":skip_reason})
            gnmath_blocked.append(zone)
            continue
        fps=fingerprints(parser)
        collision=next((fp for fp in sorted(fps) if fp in existing_fingerprints),None)
        if collision:
            duplicate_rows.append({"source":"GN-Math","file":filename,"name":entry["name"],"reason":"same CDN source as existing cosmicgames file "+existing_fingerprints[collision]})
            gnmath_duplicates+=1
            continue
        collision=next((fp for fp in sorted(fps) if fp in seen_fingerprints),None)
        if collision:
            duplicate_rows.append({"source":"GN-Math","file":filename,"name":entry["name"],"reason":"same CDN source as "+seen_fingerprints[collision]})
            gnmath_duplicates+=1
            continue
        if blob in seen_content:
            duplicate_rows.append({"source":"GN-Math","file":filename,"name":entry["name"],"reason":"identical HTML to "+seen_content[blob]})
            gnmath_duplicates+=1
            continue
        added.append(entry)
        gnmath_added.append(entry)
        seen_titles[key]="GN-Math/"+filename
        aliases.add(key)
        seen_content[blob]="GN-Math/"+filename
        for fp in fps:
            seen_fingerprints[fp]="GN-Math/"+filename

    # The legacy SVG is tracked for provenance but is not a standalone game row.
    gnmath_reason=external_source_exclusion("Stockable/sites/gnmath.svg")
    if gnmath_reason:
        blocked.append({"source":"GN-Math","file":"Stockable/sites/gnmath.svg","name":"GN-Math","reason":gnmath_reason})
    merged=retained+added
    merged=retained+added
    title_owner={}
    for row in merged:
        key=norm(row.get("name"))
        if not key: raise SystemExit("Empty imported title at "+str(row.get("source_path")))
        if key in title_owner: raise SystemExit(f"duplicate imported title {row.get('name')!r}: {title_owner[key]} and {row.get('source_path')}")
        title_owner[key]=str(row.get("source_path") or row.get("path") or row["name"])
    IMPORTED_REGISTRY.write_text(json.dumps(merged,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    STATE_PATH.parent.mkdir(parents=True,exist_ok=True)
    importer_sha=hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    state={"schemaVersion":2,"importer_sha":importer_sha,
           "cosmicgames2":{"repository":"Ultimate-Guy/cosmicgames2","branch":"main","commit":args.source_commit},
           "cosmicgames":{"repository":"Ultimate-Guy/cosmicgames","branch":"main","commit":args.cosmicgames_commit},
           "gnmath":{"repository":"Stockable/sites","branch":"main","commit":args.stockable_commit,
                     "assetsRepository":"gn-math/assets","assetsBranch":"main","assetsCommit":args.gnmath_assets_commit,
                     "htmlRepository":"freebuisness/html","htmlBranch":"main","htmlCommit":args.gnmath_html_commit,
                     "sourceGameCount":len(zones),"importedGameCount":len(gnmath_added),
                     "duplicateGameCount":gnmath_duplicates,"blockedGameCount":len(gnmath_blocked),
                     "catalogStatus":"individual games imported"}}
    STATE_PATH.parent.mkdir(parents=True,exist_ok=True)
    STATE_PATH.write_text(json.dumps(state,indent=2)+"\n",encoding="utf-8")
    report={"schemaVersion":2,"generatedAt":datetime.now(timezone.utc).isoformat(),"sources":state,"sourceHtmlFiles":len(candidates),
            "gnMathSourceRecords":len(zones),"gnMathSkippedNonGameIds":gnmath_skipped_ids,
            "newCosmicgames2Games":sum(1 for x in added if x.get("source")=="UGS2"),
            "newGnMathGames":len(gnmath_added),"gnMathDuplicatesSkipped":gnmath_duplicates,
            "addedCount":len(added),"duplicateCount":len(duplicate_rows),
            "unresolvedCount":len(unresolved),"blockedCount":len(blocked),
            "titleNormalizationCount":len(title_normalizations),
            "titleNormalizations":title_normalizations,
            "newGames":[{"name":x["name"],"source":x.get("source"),"source_path":x["source_path"],
                         "revision":x["revision"],"html_revision":x.get("html_revision"),
                         "name_evidence":x.get("name_evidence")} for x in added],
            "duplicates":duplicate_rows,"unresolved":unresolved,"blocked":blocked}
    REPORT_PATH.parent.mkdir(parents=True,exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({k:report[k] for k in ("sourceHtmlFiles","gnMathSourceRecords","newCosmicgames2Games","newGnMathGames","gnMathDuplicatesSkipped","addedCount","duplicateCount","unresolvedCount","blockedCount")},indent=2))

if __name__=="__main__": main()
