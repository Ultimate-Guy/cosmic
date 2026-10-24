#!/usr/bin/env python3
"""Create a metadata bootstrap batch; do not fabricate unverified details."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
INDEX=ROOT/"pages"/"lessons"/"games-search-index.json"
LOCAL=ROOT/"pages"/"lessons"/"games.json"
IMPORTED=ROOT/"pages"/"lessons"/"ugs-games.json"
OUTPUT=ROOT/"verified-game-metadata.json"
FIELDS=("description","genre","controls","platform_support")
def read(path):
    with path.open(encoding="utf-8") as handle:return json.load(handle)
def unknown():return {"value":None,"verification_status":"unknown","confidence":0,"evidence":[]}
def build(index,local,imported,limit=100):
    games=index.get("games")
    if not isinstance(games,list) or len(games)!=len(local)+len(imported):raise ValueError("The compact index must cover both registries exactly")
    sources=[]
    for path,rows in (("pages/lessons/games.json",local),("pages/lessons/ugs-games.json",imported)):
        sources.extend((path,row) for row in rows)
    out=[]
    for pos,game in enumerate(games[:limit],1):
        path,src=sources[pos-1]
        out.append({"id":game.get("id"),"selection_order":pos,"frequency_rank":None,"catalog_fields":{"name":{"value":str(src.get("name") or "Untitled Game"),"verification_status":"catalog-declared","evidence":[{"source":path,"method":"copied-from-registry"}]},"category":{"value":str(src.get("category") or "Unknown"),"verification_status":"catalog-declared","evidence":[{"source":path,"method":"copied-from-registry"}]},"launch_reference":{"value":game.get("path"),"verification_status":"catalog-declared","evidence":[{"source":path,"method":"copied-from-compact-index"}]}},"metadata":{field:unknown() for field in FIELDS},"overall_verification_status":"unverified","confidence":0})
    return {"schemaVersion":1,"batchSize":len(out),"selection":{"basis":"unranked-catalog-order","ranked_by_frequency":False,"play_frequency_available":False,"note":"Aggregate play counts are not available as auditable data in this repository. This is a 100-entry metadata bootstrap, not a popularity ranking."},"unknownPolicy":"Unknown values stay null with zero confidence until supporting evidence is reviewed.","records":out}
def main():
    index,local,imported=read(INDEX),read(LOCAL),read(IMPORTED)
    if len(index.get("games",[]))<100:raise SystemExit("At least 100 catalog records are required")
    data=build(index,local,imported,100)
    OUTPUT.write_text(json.dumps(data,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print("Verified game metadata bootstrap generated for 100 catalog records; unknown facts remain unknown.")
if __name__=="__main__":main()
