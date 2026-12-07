#!/usr/bin/env python3
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
c2=(ROOT/'.github/workflows/sync-cosmicgames2.yml').read_text()
pete=(ROOT/'.github/workflows/sync-petezah-games.yml').read_text()
importer=(ROOT/'scripts/import-cosmicgames2.py').read_text()
assert '    - cron: "13 */6 * * *"' in c2
assert '    - cron: "31 */6 * * *"' in pete
assert 'workflow_dispatch:' in c2 and 'workflow_dispatch:' in pete
for source in ('Ultimate-Guy/cosmicgames2','Ultimate-Guy/cosmicgames','Stockable/sites','gn-math/assets','freebuisness/html'):
    assert source in c2, source
assert 'Ultimate-Guy/Games-lib' in pete
assert 'source.rglob("*")' in importer
print('Automatic game source polling and recursive import verified.')
