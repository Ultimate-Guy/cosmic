#!/usr/bin/env python3
"""Pinned, deduplicated import of PeteZah Games into Cosmic's existing imported registry."""
from __future__ import annotations
import argparse, hashlib, html, json, re, unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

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
BLOCK=re.compile(r"\b(adult|porn|hentai|sex game|casino|gambling|roulette)\b|buckshot[- ]?roulette",re.I)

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
        if k in known or folder_key in known:
            duplicates.append({"file":rel,"name":name,"reason":"normalized title/source alias already represented in Cosmic"});continue
        if k in seen_names or folder_key in seen_names:
            duplicates.append({"file":rel,"name":name,"reason":"duplicate title inside Games-lib: "+seen_names.get(k,seen_names.get(folder_key,""))});continue
        total,largest,fingerprint=payload(folder)
        if total>250*1024*1024 or largest>100*1024*1024:
            blocked.append({"file":rel,"name":name,"bytes":total,"largestPayloadBytes":largest,"reason":"oversized package; manual review required"});continue
        if fingerprint and fingerprint in seen_payload:
            duplicates.append({"file":rel,"name":name,"reason":"identical game payload to "+seen_payload[fingerprint]});continue
        row={"name":name,"path":source_url(rel,sha),"category":category(name),"tags":["PeteZahGames"],
             "featured":False,"source":"PeteZahGames","source_path":rel,"revision":sha,
             "name_evidence":evidence,"source_bytes":total,"payload_fingerprint":fingerprint or ""}
        image=image_url(folder,sha)
        if image:row["image"]=image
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
            "games":[{"name":x["name"],"source_path":x["source_path"],"revision":x["revision"],"name_evidence":x["name_evidence"]} for x in added],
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
           "unresolvedTitles":report["unresolvedTitles"],"blocked":report["blocked"],"updatedAt":report["generatedAt"]}
    STATE.write_text(json.dumps(state,indent=2)+"\n",encoding="utf-8")
    REPORT.parent.mkdir(parents=True,exist_ok=True)
    REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps({k:report[k] for k in ("sourceFolders","newGames","duplicatesSkipped","unresolvedTitles","blocked")},indent=2))

if __name__=="__main__":main()
