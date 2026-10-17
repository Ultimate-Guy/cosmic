#!/usr/bin/env python3
import hashlib,json,sys
from pathlib import Path
root=Path(sys.argv[1] if len(sys.argv)>1 else '.')
paths=['index.html','pages/lessons/lessons.html','pages/lessons/game-shell.html','pages/lessons/2048/index.html','pages/lessons/3D Pinball Space Cadet/index.html','pages/lessons/A Small World Cup/index.html','pages/lessons/Among Us/index.html','pages/lessons/A Dance of Fire and Ice/index.html','pages/lessons/10 Minutes Till Dawn/index.html','pages/lessons/1v1.lol/index.html','pages/lessons/Crazy Cars/index.html','scripts/cosmic-platform.js','scripts/cosmic-cloud-profile.js','worker.js']
assets=[]
for rel in paths:
 p=root/rel
 if not p.is_file():raise SystemExit('Required integrity asset missing: '+rel)
 b=p.read_bytes();assets.append({'path':rel,'size':len(b),'sha256':hashlib.sha256(b).hexdigest(),'contentType':'text/html' if rel.endswith('.html') else ('application/javascript' if rel.endswith('.js') else 'text/plain')})
(root/'asset-integrity-manifest.json').write_text(json.dumps({'version':1,'algorithm':'sha256','scope':'representative-critical-assets','assets':assets},indent=2)+'\n')
for a in assets:
 if hashlib.sha256((root/a['path']).read_bytes()).hexdigest()!=a['sha256']:raise SystemExit('Integrity mismatch: '+a['path'])
print('Asset integrity manifest generated and verified: '+str(len(assets))+' critical assets.')
