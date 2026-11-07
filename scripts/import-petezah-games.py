#!/usr/bin/env python3
"""Pinned, deduplicated import of PeteZah Games into Cosmic's existing imported registry."""
from __future__ import annotations
import argparse, hashlib, html, json, posixpath, re, unicodedata
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

ROOT=Path(__file__).resolve().parents[1]
LESSONS=ROOT/"pages"/"lessons"
LOCAL=LESSONS/"games.json"
IMPORTED=LESSONS/"ugs-games.json"
STATE=ROOT/".github"/"source-sync"/"petezah-games-state.json"
REPORT=ROOT/".github"/"source-sync"/"petezah-games-report.json"
REPO="Ultimate-Guy/Games-lib"
GENERIC={"","game","games","index","home","main","app","application","google","youtube","loading","loader","welcome","play","html5 game","error","not found","untitled"}
GENERIC_PATH={"assets","asset","static","public","dist","build","src","source","www","site","app","apps","game","games","web","main","master","index","js","css","img","images","media","files","file","lib","libs","vendor"}
PAYLOAD={".swf",".wasm",".unityweb",".data",".unity3d",".zip",".pak",".rom",".nes",".gba",".gb",".bin"}
IMAGES={".png",".jpg",".jpeg",".webp",".gif"}
BLOCK=re.compile(r"\b(adult|porn|hentai|sex game|casino|gambling|roulette|gun|firearm|weapon|sniper|shooter|shooting|military|war|assault|combat|tank|archer|knife|sword|bullet|rifle|pistol|grenade|battle)\b|buckshot[- ]?roulette",re.I)

def norm(v):
    v=unicodedata.normalize("NFKD",str(v or ""))
    v="".join(c for c in v if not unicodedata.combining(c)).casefold()
    return re.sub(r"\s+"," ",re.sub(r"[^a-z0-9]+"," ",v)).strip()

def titleize(v):
    v=re.sub(r"([a-z0-9])([A-Z])",r"\1 \2",str(v or ""))
    return re.sub(r"\s+"," ",re.sub(r"[_-]+"," ",v)).strip().title()

def read(path,limit=2_000_000):
    return path.read_bytes()[:limit].decode("utf-8",errors="replace")

def clean(v):
    v=html.unescape(re.sub(r"<[^>]+>"," ",str(v or "")))
    return re.sub(r"\s+"," ",v).strip(" \t\r\n|:-")[:100]

def get_title(folder,doc):
    meta=folder/"game.json"
    if meta.is_file():
        try:
            data=json.loads(read(meta,100_000))
            if isinstance(data,dict):
                for field in ("title","name","gameName","displayName"):
                    name=clean(data.get(field,""))
                    if name and norm(name) not in GENERIC:return name,"game.json:"+field
        except (ValueError,OSError):pass
    patterns=[
      (r"<meta\b[^>]*(?:name|property)\s*=\s*['\"](?:og:title|twitter:title|title)['\"][^>]*content\s*=\s*['\"]([^'\"]+)","meta-title"),
      (r"<title\b[^>]*>([\s\S]*?)</title\s*>","html-title"),
      (r"<h1\b[^>]*>([\s\S]*?)</h1\s*>","h1"),
      (r"(?:gameName|productName|displayName)\s*[:=]\s*['\"]([^'\"]{2,100})['\"]","inline-game-name")]
    for pattern,ev in patterns:
        m=re.search(pattern,doc,re.I)
        if m:
            name=clean(m.group(1))
            if name and norm(name) not in GENERIC and norm(name)!=norm(folder.name):return name,ev
    name=titleize(folder.name)
    if len(norm(name))>=2 and norm(name) not in GENERIC:return name,"folder-name-fallback"
    return "","no-reliable-title"

def has_surface(doc):
    return bool(re.search(r"<(?:canvas|iframe|object|embed)\b|createUnityInstance|ruffle|requestAnimationFrame|gameLoop|new\s+Phaser|new\s+PIXI|<script\b",doc,re.I))


class DependencyParser(HTMLParser):
    """Collect local startup assets referenced directly by an entry page."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs=[]
        self.inline=[]
        self.capture=None

    def handle_starttag(self,tag,attrs):
        tag=tag.casefold();a={str(k).casefold():(v or "") for k,v in attrs}
        if tag=="script":
            if a.get("src"):self.refs.append(("required",a["src"],"script"))
            self.capture="script"
        elif tag=="iframe":
            if a.get("src"):self.refs.append(("required",a["src"],"iframe"))
        elif tag in ("object","embed"):
            ref=a.get("data") or a.get("src")
            if ref:self.refs.append(("required",ref,tag))
        elif tag in ("audio","video","source"):
            if a.get("src"):self.refs.append(("optional",a["src"],tag))
            if tag=="video" and a.get("poster"):self.refs.append(("optional",a["poster"],"poster"))
        elif tag=="img":
            if a.get("src"):self.refs.append(("optional",a["src"],"image"))
        elif tag=="link" and a.get("href"):
            rel=set(a.get("rel","").casefold().split())
            if "modulepreload" in rel or ("preload" in rel and a.get("as","").casefold() in ("script","fetch")):
                self.refs.append(("required",a["href"],"preload"))
            elif "stylesheet" in rel:
                self.refs.append(("optional",a["href"],"stylesheet"))
        for candidate in a.get("srcset","").split(","):
            ref=candidate.strip().split()
            if ref:self.refs.append(("optional",ref[0],"srcset"))
        if a.get("style"):
            for m in re.finditer(r"url\(\s*['\"]?([^'\")]+)['\"]?\s*\)",a["style"],re.I):
                self.refs.append(("optional",m.group(1),"inline-style"))
        if tag=="style":self.capture="style"

    def handle_startendtag(self,tag,attrs):
        self.handle_starttag(tag,attrs)
        if tag in ("script","style"):self.capture=None

    def handle_endtag(self,tag):
        if tag.casefold()==self.capture:self.capture=None

    def handle_data(self,data):
        if self.capture:self.inline.append((self.capture,data))


def resolve_source_asset(source,folder,raw):
    """Resolve a local URL using the pinned jsDelivr repository-root semantics."""
    value=html.unescape(str(raw or "")).strip()
    if not value or value.startswith("//") or re.search(r"\$\{|{{|\bundefined\b",value):return None
    try:parsed=urlsplit(value)
    except ValueError:return None
    if parsed.scheme or parsed.netloc or not parsed.path:return None
    path=unquote(parsed.path.replace("\\","/"))
    if path.startswith("/"):
        relative=posixpath.normpath(path.lstrip("/"))
    else:
        relative=posixpath.normpath(posixpath.join(folder.relative_to(source).as_posix(),path))
    if relative in ("", "."):return None
    if relative==".." or relative.startswith("../"):return relative
    candidate=(source/Path(*relative.split("/"))).resolve()
    try:candidate.relative_to(source.resolve())
    except ValueError:return relative
    return relative if candidate.is_file() else relative


def nonessential_site_script(raw,label):
    """Recognize optional site telemetry/decoration, not game-runtime code."""
    try:path=urlsplit(html.unescape(str(raw or "")).strip()).path.casefold()
    except ValueError:return False
    name=path.rsplit("/",1)[-1]
    return (
        path in ("/gtag/js","/gtm.js","/analytics.js","/google-analytics.js","/widget.min.js")
        or "analytics" in name
        or name in ("adsbygoogle.js","cloak.js")
        or "/pagead/" in path
        or "/widgetbot/" in path
        or label in ("tracking-pixel","social-widget")
    )


def audit_entry_dependencies(source,folder,doc):
    """Return required and optional local assets that do not exist in the pinned source tree."""
    parser=DependencyParser()
    try:
        parser.feed(doc);parser.close()
    except Exception:
        return ["entry HTML could not be parsed"],[]
    refs=list(parser.refs)
    for kind,body in parser.inline:
        if kind=="style":
            refs.extend(("optional",m.group(1),"inline-css") for m in re.finditer(r"url\(\s*['\"]?([^'\")]+)['\"]?\s*\)",body,re.I))
            refs.extend(("optional",m.group(1),"css-import") for m in re.finditer(r"@import\s+['\"]([^'\"]+)['\"]",body,re.I))
            continue
        patterns=[
            (r"\b(?:fetch|importScripts)\s*\(\s*['\"]([^'\"]+)['\"]","fetch/worker"),
            (r"\bnew\s+(?:Shared)?Worker\s*\(\s*['\"]([^'\"]+)['\"]","worker"),
            (r"\bUnityLoader\.instantiate\s*\(\s*['\"][^'\"]+['\"]\s*,\s*['\"]([^'\"]+)['\"]","unity-payload"),
            (r"\b(?:player|rufflePlayer)\.load\s*\(\s*['\"]([^'\"]+)['\"]","emulator-payload"),
            (r"\b(?:dataUrl|frameworkUrl|codeUrl|wasmUrl|streamingAssetsUrl|loaderUrl)\s*:\s*['\"]([^'\"]+)['\"]","runtime-payload"),
            (r"\bimport\s*\(\s*['\"]([^'\"]+)['\"]\s*\)","module"),
            (r"\bimport\s+[^;]*?\s+from\s+['\"]([^'\"]+)['\"]","module"),
        ]
        for pattern,label in patterns:
            refs.extend(("required",m.group(1),label) for m in re.finditer(pattern,body,re.I))
    missing_required=set();missing_optional=set()
    for severity,raw,label in refs:
        value=html.unescape(str(raw or "")).strip()
        if nonessential_site_script(value,label):
            continue
        try:parsed=urlsplit(value)
        except ValueError:continue
        # The browser resolves /asset.js against cdn.jsdelivr.net itself, not
        # against /gh/OWNER/REPO@SHA/. A package page cannot safely use a
        # repository-root URL unless it is rewritten before serving.
        if parsed.path.startswith("/") and not value.startswith("//"):
            target="root-relative:"+parsed.path
            if severity=="required":missing_required.add(target)
            else:missing_optional.add(target)
            continue
        relative=resolve_source_asset(source,folder,value)
        if not relative:continue
        if relative==".." or relative.startswith("../"):
            target=f"outside-source:{value}"
        else:
            target=relative
            if (source/Path(*relative.split("/"))).is_file():continue
        if severity=="required":missing_required.add(target)
        else:missing_optional.add(target)
    return sorted(missing_required),sorted(missing_optional)

def payload(folder):
    total=0; choices=[]
    for p in folder.rglob("*"):
        if not p.is_file() or ".git" in p.parts:continue
        try:size=p.stat().st_size
        except OSError:continue
        total+=size
        if p.suffix.casefold() in PAYLOAD and size>=64*1024:choices.append((size,p))
    if not choices:return total,0,None
    size,path=max(choices,key=lambda x:x[0]); h=hashlib.sha256()
    try:
        with path.open("rb") as f:
            for chunk in iter(lambda:f.read(1024*1024),b""):h.update(chunk)
    except OSError:return total,size,None
    return total,size,path.suffix.casefold()+":"+str(size)+":"+h.hexdigest()

def aliases(rows):
    out=set()
    for row in rows:
        for raw in (row.get("name"),row.get("source_path"),row.get("path")):
            v=str(raw or "").replace("\\","/").rstrip("/")
            if v.startswith("http"):
                v=re.sub(r"[?#].*$","",v);v=re.sub(r"@[0-9a-f]{40}","",v,flags=re.I)
            parts=[x for x in v.split("/") if x]
            if not parts:continue
            leaf=parts[-1];key=norm(leaf.rsplit(".",1)[0] if "." in leaf else leaf)
            if key and key not in GENERIC_PATH:out.add(key)
            if len(parts)>1:
                parent=norm(parts[-2])
                if parent and parent not in GENERIC_PATH:out.add(parent)
    return out

def source_url(path,sha):
    if not re.fullmatch(r"[0-9a-f]{40}",sha,re.I):raise ValueError("Source must use a full commit SHA.")
    if not path or any(p in {"",".",".."} for p in path.split("/")):raise ValueError("Unsafe source path.")
    return f"https://cdn.jsdelivr.net/gh/{REPO}@{sha}/{quote(path,safe='/')}"

def game_entry_url(path,sha):
    """Serve pinned HTML through Cosmic so MIME and relative asset paths stay reliable."""
    if not re.fullmatch(r"[0-9a-f]{40}",sha,re.I):raise ValueError("Source must use a full commit SHA.")
    if not path or any(p in {"",".",".."} for p in path.split("/")):raise ValueError("Unsafe source path.")
    return f"/ugs-cdn/gh/{REPO}@{sha}/{quote(path,safe='/')}"

def image_url(folder,sha):
    choices=[]
    for p in folder.iterdir():
        if p.is_file() and p.suffix.casefold() in IMAGES:
            n=norm(p.stem);rank=0 if any(x in n for x in ("thumbnail","thumb","cover","preview","screenshot")) else 1
            choices.append((rank,p.name.casefold(),p.name))
    return source_url(folder.name+"/"+sorted(choices)[0][2],sha) if choices else None

def category(name):
    n=norm(name)
    if any(x in n for x in ("math","typing","calculator","wordle","chess","sudoku","2048","alchemy","puzzle")):return "Puzzle"
    if any(x in n for x in ("soccer","basket","volley","party","racing","multiplayer")):return "Multiplayer"
    return "Arcade"

def build(source,sha,local,previous):
    if not re.fullmatch(r"[0-9a-f]{40}",sha,re.I):raise ValueError("Invalid pinned source SHA.")
    retained=[x for x in previous if str(x.get("source","")).casefold()!="petezahgames"]
    known=aliases(local+retained); seen_names={}; seen_payload={}
    added=[]; duplicates=[]; unresolved=[]; blocked=[]
    folders=sorted(p for p in source.iterdir() if p.is_dir() and (p/"index.html").is_file())
    for folder in folders:
        rel=folder.name+"/index.html"
        try:doc=read(folder/"index.html")
        except OSError:
            blocked.append({"file":rel,"reason":"entry file unreadable"});continue
        name,evidence=get_title(folder,doc)
        if not name:
            unresolved.append({"file":rel,"reason":evidence});continue
        k,folder_key=norm(name),norm(folder.name)
        if BLOCK.search(name) or BLOCK.search(folder.name):
            blocked.append({"file":rel,"name":name,"reason":"age-review-required"});continue
        if not has_surface(doc):
            blocked.append({"file":rel,"name":name,"reason":"no credible game surface"});continue
        missing_required,missing_optional=audit_entry_dependencies(source,folder,doc)
        if missing_required:
            blocked.append({"file":rel,"name":name,"reason":"missing required startup assets","missingRequiredAssets":missing_required});continue
        if k in known or folder_key in known:
            duplicates.append({"file":rel,"name":name,"reason":"normalized title/source alias already represented in Cosmic"});continue
        if k in seen_names or folder_key in seen_names:
            duplicates.append({"file":rel,"name":name,"reason":"duplicate title inside Games-lib: "+seen_names.get(k,seen_names.get(folder_key,""))});continue
        total,largest,fingerprint=payload(folder)
        if total>250*1024*1024 or largest>100*1024*1024:
            blocked.append({"file":rel,"name":name,"bytes":total,"largestPayloadBytes":largest,"reason":"oversized package; manual review required"});continue
        if fingerprint and fingerprint in seen_payload:
            duplicates.append({"file":rel,"name":name,"reason":"identical game payload to "+seen_payload[fingerprint]});continue
        row={"name":name,"path":game_entry_url(rel,sha),"category":category(name),"tags":["PeteZahGames"],
             "featured":False,"source":"PeteZahGames","source_path":rel,"revision":sha,
             "name_evidence":evidence,"source_bytes":total,"payload_fingerprint":fingerprint or ""}
        image=image_url(folder,sha)
        if image:row["image"]=image
        row["dependency_validation"]="static-entry-assets-pass"
        if missing_optional:row["asset_warnings"]=missing_optional[:32]
        added.append(row);seen_names[k]=rel;seen_names[folder_key]=rel;known.update((k,folder_key))
        if fingerprint:seen_payload[fingerprint]=rel
    merged=retained+added; owner={}
    for row in merged:
        k=norm(row.get("name"))
        if not k:raise ValueError("Empty title at "+str(row.get("source_path")))
        if k in owner:raise ValueError(f"duplicate imported title {row.get('name')!r}: {owner[k]} and {row.get('source_path')}")
        owner[k]=str(row.get("source_path") or row.get("path") or row.get("name"))
    report={"schemaVersion":1,"generatedAt":datetime.now(timezone.utc).isoformat(),"repository":REPO,"revision":sha,
            "sourceFolders":len(folders),"newGames":len(added),"duplicatesSkipped":len(duplicates),
            "unresolvedTitles":len(unresolved),"blocked":len(blocked),
            "missingRequiredAssetPackages":sum(1 for x in blocked if x.get("reason")=="missing required startup assets"),
            "optionalAssetWarnings":sum(len(x.get("asset_warnings",[])) for x in added),
            "games":[{"name":x["name"],"source_path":x["source_path"],"revision":x["revision"],"name_evidence":x["name_evidence"],
                      "dependency_validation":x.get("dependency_validation","static-entry-assets-pass"),"asset_warnings":x.get("asset_warnings",[])} for x in added],
            "duplicates":duplicates,"unresolved":unresolved,"blockedEntries":blocked}
    return merged,report

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--source",required=True,type=Path);ap.add_argument("--source-commit",required=True);args=ap.parse_args()
    local=json.loads(LOCAL.read_text(encoding="utf-8"));previous=json.loads(IMPORTED.read_text(encoding="utf-8"))
    if not isinstance(local,list) or not isinstance(previous,list):raise SystemExit("Catalog registries must be arrays.")
    merged,report=build(args.source.resolve(),args.source_commit,local,previous)
    IMPORTED.write_text(json.dumps(merged,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    STATE.parent.mkdir(parents=True,exist_ok=True)
    state={"schemaVersion":1,"repository":REPO,"branch":"main","commit":args.source_commit,
           "importer_sha256":hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
           "catalogCount":len(merged),"newGames":report["newGames"],"duplicatesSkipped":report["duplicatesSkipped"],
           "unresolvedTitles":report["unresolvedTitles"],"blocked":report["blocked"],
           "missingRequiredAssetPackages":report["missingRequiredAssetPackages"],
           "optionalAssetWarnings":report["optionalAssetWarnings"],"updatedAt":report["generatedAt"]}
    STATE.write_text(json.dumps(state,indent=2)+"\n",encoding="utf-8")
    REPORT.parent.mkdir(parents=True,exist_ok=True)
    REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({k:report[k] for k in ("sourceFolders","newGames","duplicatesSkipped","unresolvedTitles","blocked","missingRequiredAssetPackages","optionalAssetWarnings")},indent=2))

if __name__=="__main__":main()
