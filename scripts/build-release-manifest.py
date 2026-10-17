#!/usr/bin/env python3
import json,os,subprocess,hashlib
from pathlib import Path
commit=os.environ.get('GITHUB_SHA','').strip()
if not commit:
 try:commit=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
 except Exception:commit='local-uncommitted'
paths=['index.html','pages/lessons/lessons.html','pages/lessons/game-shell.html','chat.html','cosmic-studio.html','scripts/cosmic-platform.js','scripts/cosmic-cloud-profile.js','worker.js','pages/lessons/games.json','pages/lessons/ugs-games.json']
assets=[]
for rel in paths:
 p=Path(rel)
 if not p.is_file():raise SystemExit('Release input missing: '+rel)
 b=p.read_bytes();assets.append({'path':rel,'size':len(b),'sha256':hashlib.sha256(b).hexdigest()})
Path('release-manifest.json').write_text(json.dumps({'schemaVersion':1,'commit':commit,'candidateOnly':True,'automaticPromotion':False,'rollbackPolicy':'Keep last successful deployment available; promotion and rollback remain manual until preview and rollback are separately proven.','assets':assets},indent=2)+'\n')
print('Candidate release manifest generated for '+commit+'; production traffic was not switched.')
