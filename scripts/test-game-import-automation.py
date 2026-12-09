#!/usr/bin/env python3
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
c2=(ROOT/'.github/workflows/sync-games.yml').read_text().split('  sync-cosmicgames2:\n',1)[1].split('  sync-petezah:\n',1)[0]
pete=(ROOT/'.github/workflows/sync-games.yml').read_text().split('  sync-petezah:\n',1)[1].split('  sync-rivals:\n',1)[0]
importer=(ROOT/'scripts/import-cosmicgames2.py').read_text()
assert "github.event.schedule == '13 4 * * *'" in c2
assert "github.event.schedule == '31 4 * * *'" in pete
assert "inputs.task == 'sync-cosmicgames2'" in c2 and "inputs.task == 'sync-petezah'" in pete
for source in ('Ultimate-Guy/cosmicgames2','Ultimate-Guy/cosmicgames','Stockable/sites','gn-math/assets','freebuisness/html'):
    assert source in c2, source
assert 'Ultimate-Guy/Games-lib' in pete
assert 'source.rglob("*")' in importer
print('Automatic game source polling and recursive import verified.')
