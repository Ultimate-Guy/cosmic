#!/usr/bin/env python3
"""Build catalog provenance without guessing license or source facts."""
import json, os, re
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

ROOT=Path(__file__).resolve().parents[1]
REGISTRIES=[("local",ROOT/"pages"/"lessons"/"games.json"),("imported-ugs",ROOT/"pages"/"lessons"/"ugs-games.json")]
INDEX=ROOT/"pages"/"lessons"/"games-search-index.json"
OUTPUT=ROOT/"catalog-provenance.json"
REPOSITORY="Ultimate-Guy/cosmic"
COMMIT=os.environ.get("COSMIC_CATALOG_SOURCE_COMMIT") or os.environ.get("GITHUB_SHA") or ""
if not re.fullmatch(r"[0-9a-f]{40}",COMMIT,re.I): COMMIT=""
def read(path):
    with path.open(encoding="utf-8") as handle: return json.load(handle)
def safe_url(value):
    if not isinstance(value,str) or not value.strip(): return False
    try:
        p=urlsplit(value)
        return p.scheme in ("http","https") and bool(p.hostname) and p.username is None and p.password is None and not any(ord(ch)<32 for ch in value)
    except ValueError: return False
def revision_mode(value):
    if isinstance(value,str) and re.fullmatch(r"[0-9a-f]{40}",value,re.I): return "pinned"
    if isinstance(value,str) and value.strip() and value not in ("unknown","unspecified"): return "mutable"
    return "unknown"
def source_for(kind,entry):
    raw=str(entry.get("path") or "").strip()
    empty={"repository":None,"repository_url":None,"url":None,"reference":None,"revision":None,"revision_mode":"unknown","revision_pinned":False,"path":raw}
    if not raw: return {"status":"missing-source",**empty}
    # Imported PeteZah HTML is served through Cosmic's pinned CDN proxy. Recover
    # the immutable source identity from that runtime route for provenance.
    proxy=re.fullmatch(r"/?ugs-cdn/gh/([^/]+)/([^/]+)@([a-f0-9]{40})/(.+)",raw,re.I)
    if proxy:
        owner,repo,ref,source_path=proxy.groups()
        source_path=unquote(source_path)
        parts=source_path.replace("\\","/").split("/")
        if not source_path or any(part in ("",".","..") for part in parts):
            return {"status":"invalid-source",**empty}
        url=f"https://cdn.jsdelivr.net/gh/{owner}/{repo}@{ref}/{quote(source_path,safe='/')}"
        if owner.casefold()=="ultimate-guy" and repo.casefold() in {"rivals","antimatterdimensions"}:
            # Rivals and AntimatterDimensions are served directly from their
            # pinned GitHub trees rather than jsDelivr. Record the GitHub source.
            url=f"https://github.com/{owner}/{repo}/blob/{ref}/{quote(source_path,safe='/')}"
        return {"status":"recorded","repository":owner+"/"+repo,"repository_url":"https://github.com/"+owner+"/"+repo,"url":url,"reference":ref,"revision":ref,"revision_mode":"pinned","revision_pinned":True,"path":source_path}
    if raw.startswith(("http://","https://")):
        if not safe_url(raw): return {"status":"invalid-source",**empty}
        rivals=re.fullmatch(r"https?://[^/]+/ugs-cdn/gh/([^/]+)/([^/@]+)@([a-f0-9]{40})/(.+)",raw,re.I)
        if rivals and rivals.group(1).casefold()=="ultimate-guy" and rivals.group(2).casefold() in {"rivals","antimatterdimensions"}:
            owner,repo,ref,source_path=rivals.groups()
            url=f"https://github.com/{owner}/{repo}/blob/{ref}/{quote(source_path,safe='/')}"
            return {"status":"recorded","repository":owner+"/"+repo,"repository_url":"https://github.com/"+owner+"/"+repo,"url":url,"reference":ref,"revision":ref,"revision_mode":"pinned","revision_pinned":True,"path":source_path}
        p=urlsplit(raw); match=re.match(r"^/gh/([^/]+)/([^/@]+)@([^/]+)/(.+)$",p.path)
        if p.hostname and p.hostname.lower()=="cdn.jsdelivr.net" and match:
            owner,repo,ref,path=match.groups(); mode=revision_mode(ref); pinned=mode=="pinned"
            return {"status":"recorded","repository":owner+"/"+repo,"repository_url":"https://github.com/"+owner+"/"+repo,"url":raw,"reference":ref,"revision":ref if pinned else None,"revision_mode":mode,"revision_pinned":pinned,"path":path}
        return {"status":"recorded","repository":None,"repository_url":None,"url":raw,"reference":None,"revision":None,"revision_mode":"unknown","revision_pinned":False,"path":p.path}
    if re.match(r"^[a-z][a-z0-9+.-]*:",raw,re.I):
        return {"status":"invalid-source",**empty}
    parts=raw.replace("\\","/").split("/")
    if raw.startswith("/") or any(part in ("",".","..") for part in parts):
        return {"status":"invalid-source","repository":REPOSITORY if kind=="local" else None,**empty}
    if kind!="local": return {"status":"unknown-source",**empty}
    ref=COMMIT or "master"; mode="pinned" if COMMIT else "unknown"; item_type="blob" if Path(raw).suffix else "tree"
    url="https://github.com/"+REPOSITORY+"/"+item_type+"/"+ref+"/"+quote(raw,safe="/")
    return {"status":"recorded","repository":REPOSITORY,"repository_url":"https://github.com/"+REPOSITORY,"url":url,"reference":ref,"revision":COMMIT or None,"revision_mode":mode,"revision_pinned":bool(COMMIT),"path":raw}
def build(index,local,imported):
    games=index.get("games")
    if not isinstance(games,list) or len(games)!=len(local)+len(imported): raise ValueError("The compact index must cover both registries exactly")
    records=[]; offset=0
    for kind,entries in (("local",local),("imported-ugs",imported)):
        registry="pages/lessons/games.json" if kind=="local" else "pages/lessons/ugs-games.json"
        for entry,game in zip(entries,games[offset:offset+len(entries)]):
            records.append({"id":game.get("id"),"name":str(entry.get("name") or "Untitled Game"),"origin":kind,"registry":registry,"source":source_for(kind,entry),"rights":{"status":"unknown","license":None,"evidence":[],"notes":"No verified license evidence is recorded. Public availability does not establish permission."},"catalog_evidence":[{"source":registry,"method":"copied-from-current-registry","status":"source-declared"}]})
        offset+=len(entries)
    return {"schemaVersion":1,"catalogCount":len(records),"sourceCommit":COMMIT or None,"rightsPolicy":"Unknown rights remain unknown unless reviewable license evidence is added.","records":records,"summary":{"total":len(records),"local":len(local),"imported":len(imported),"rightsUnknown":sum(x["rights"]["status"]=="unknown" for x in records),"invalidSources":sum(x["source"]["status"]=="invalid-source" for x in records),"pinnedSources":sum(x["source"]["revision_pinned"] for x in records),"mutableSources":sum(x["source"]["revision_mode"]=="mutable" for x in records)}}
def main():
    local,imported=read(REGISTRIES[0][1]),read(REGISTRIES[1][1]); index=read(INDEX)
    if not isinstance(local,list) or not isinstance(imported,list): raise SystemExit("Game registries must be arrays")
    data=build(index,local,imported)
    OUTPUT.write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(f"Catalog provenance ledger generated: {data['catalogCount']} records; rights remain unknown without evidence.")
if __name__=="__main__": main()
