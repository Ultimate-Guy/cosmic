#!/usr/bin/env python3
import json,sys
from pathlib import Path
root=Path(sys.argv[1] if len(sys.argv)>1 else "_site")
# Fail closed if local database or Wrangler secrets ever reach a build bundle.
# Report paths only, never secret contents.
secret_files=sorted(p.relative_to(root).as_posix() for p in root.rglob("*")
                    if p.is_file() and (p.name.startswith(".env") or p.name.startswith(".dev.vars")))
if secret_files:
    raise SystemExit("Deployment Shield FAIL: local secret files in deployment bundle: "+", ".join(secret_files[:20]))
required=["index.html","pages/lessons/lessons.html","pages/lessons/game-shell.html","apps/apps.html","youtube/youtube.html","settings/settings.html","scripts/cosmic-runtime.js","scripts/cosmic-spaces.js","scripts/cosmic-cloud-profile.js","scripts/cosmic-foundry.js","scripts/cosmic-compatibility.js","scripts/cosmic-deployment-shield.js","scripts/cosmic-events.js","scripts/cosmic-rooms.js","scripts/cosmic-runtime-manifest.js","scripts/cosmic-platform.js","scripts/cosmic-expanded-community.js","worker.js"]
missing=[p for p in required if not (root/p).is_file()]
if missing: raise SystemExit("Deployment Shield FAIL: missing "+", ".join(missing))
forbidden_artifacts=sorted(
    p.relative_to(root).as_posix()
    for p in root.rglob("*")
    if p.is_file() and ("__pycache__" in p.parts or p.suffix.casefold()==".pyc")
)
if forbidden_artifacts:
    raise SystemExit("Deployment Shield FAIL: build-only Python bytecode found: "+", ".join(forbidden_artifacts[:20]))
def load(p):
    try:
        x=json.loads((root/p).read_text(encoding="utf-8"))
        if not isinstance(x,list): raise ValueError("not an array")
        return x
    except Exception as e: raise SystemExit(f"Deployment Shield FAIL: {p}: {e}")
games=load("pages/lessons/games.json"); ugs=load("pages/lessons/ugs-games.json")
if not games or not ugs: raise SystemExit("Deployment Shield FAIL: empty game catalog")
for i,x in enumerate(games):
    if not isinstance(x,dict) or not x.get("name") or not x.get("path"): raise SystemExit(f"Deployment Shield FAIL: invalid local game entry {i}")
for i,x in enumerate(ugs):
    if not isinstance(x,dict) or not x.get("name") or not x.get("path"): raise SystemExit(f"Deployment Shield FAIL: invalid UGS game entry {i}")

def name_key(value):
    value = str(value or "").casefold()
    value = "".join(ch for ch in value if ch.isalnum())
    return value

local_names = {name_key(x.get("name")) for x in games}
overlaps = sorted({str(x.get("name", "")) for x in ugs if name_key(x.get("name")) in local_names})
if overlaps:
    raise SystemExit("Deployment Shield FAIL: UGS duplicates original Cosmic games: " + ", ".join(overlaps[:20]))
blocked_names = {"games", "npm", "esm", "codeorgugs", "unpkg"}
blocked = sorted({str(x.get("name", "")) for x in ugs if name_key(x.get("name")) in blocked_names})
if blocked:
    raise SystemExit("Deployment Shield FAIL: unwanted UGS catalog entries present: " + ", ".join(blocked))
lessons=(root/"pages/lessons/lessons.html").read_text(encoding="utf-8")
platform=["cosmic-runtime.js","cosmic-spaces.js","cosmic-runtime-manifest.js","cosmic-cloud-profile.js","cosmic-foundry.js","cosmic-compatibility.js","cosmic-deployment-shield.js","cosmic-events.js","cosmic-rooms.js","cosmic-platform.js"]
if "cosmic-games-platform-bundle.js" in lessons:
    bundle_path=root/"scripts/cosmic-games-platform-bundle.js"
    if not bundle_path.is_file(): raise SystemExit("Deployment Shield FAIL: missing Games platform bundle")
    bundle=bundle_path.read_text(encoding="utf-8")
    offset=0
    for name in platform:
        source=(root/"scripts"/name).read_text(encoding="utf-8")
        position=bundle.find(source,offset)
        if position<0: raise SystemExit("Deployment Shield FAIL: Games bundle missing or reordered "+name)
        offset=position+len(source)
else:
    for name in platform:
        if name not in lessons: raise SystemExit("Deployment Shield FAIL: lessons missing "+name)
if "cosmic-expanded-community.js" not in lessons: raise SystemExit("Deployment Shield FAIL: lessons missing cosmic-expanded-community.js")
print(f"Deployment Shield PASS: local={len(games)} UGS={len(ugs)} total={len(games)+len(ugs)}")
