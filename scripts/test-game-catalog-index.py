#!/usr/bin/env python3
"""Regression tests for Cosmic's compact, stable all-games search index."""
import importlib.util
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT=Path(__file__).resolve().parents[1]
GENERATOR=ROOT/'scripts'/'generate-game-registry.py'
spec=importlib.util.spec_from_file_location('cosmic_game_registry_generator',GENERATOR)
generator=importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(generator)

def load_array(path):
    with path.open(encoding='utf-8') as fh:
        value=json.load(fh)
    assert isinstance(value,list), f'{path} must contain an array'
    return value

def main():
    local=load_array(ROOT/'pages'/'lessons'/'games.json')
    imported=load_array(ROOT/'pages'/'lessons'/'ugs-games.json')
    basket_entries=[game for game in local if game.get('name')=='Basket Random']
    assert len(basket_entries)==1, 'Basket Random must remain a single local catalog entry'
    basket_page=ROOT/'pages'/'lessons'/'Basket Random'/'index.html'
    assert basket_page.is_file(), 'Basket Random must retain its local Cosmic game-shell entry'
    basket_html=basket_page.read_text(encoding='utf-8')
    basket_source='https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/Ultimate-Guy/Games-lib@1534c55d4771fa93742120c8c0ef29d2ee48f089/basket-random/index.html'
    assert basket_source in basket_html, 'Basket Random must load from the pinned Games-lib Worker proxy'
    assert 'window.location.replace(' in basket_html, 'Basket Random must replace its wrapper with the real game document'
    assert '<iframe' not in basket_html and 'cdn.jsdelivr.net/gh/' not in basket_html, 'Basket Random must not nest an iframe or display a raw CDN response'
    rivals=[game for game in imported if str(game.get('source') or '').casefold()=='rivals']
    assert len(rivals)==1, 'Rivals must be a single imported catalog entry'
    assert not (ROOT/'pages'/'lessons'/'Rivals').exists(), 'Rivals must not keep a local iframe wrapper'
    rivals_path=str(rivals[0].get('path') or '')
    assert re.search(r'/ugs-cdn/gh/Ultimate-Guy/rivals@[a-f0-9]{40}/Rivals/index\.html$',rivals_path), 'Rivals must load from the Rivals/ folder through the pinned Worker proxy'
    assert rivals[0].get('source_path')=='Rivals/index.html', 'Rivals must record the Rivals/ entry'
    rivals_info=generator.pinned_source_info(rivals[0])
    assert rivals_info and rivals_info['repoKey']=='ultimate-guy/rivals' and rivals_info['entryPath']=='Rivals/index.html', 'Rivals must use the stable pinned-source launch mechanism'
    stable=json.loads((ROOT/'pages'/'lessons'/'game-stable-launch-paths.json').read_text(encoding='utf-8'))
    repo=stable.get('repositories',{}).get('ultimate-guy/rivals',{})
    assert repo.get('revision')==rivals[0].get('revision'), 'the manifest must pin the same Rivals revision as the catalog row'
    assert any(alias.get('fromEntry')=='site/index.html' and alias.get('toEntry')=='Rivals/index.html' for alias in stable.get('fileAliases',[])), 'legacy site/ launch URLs must alias to Rivals/'
    legacy=[value for value in stable.get('paths',{}).values() if str(value).endswith('/site/index.html')]
    assert legacy, 'the first browser-visible launch URL must stay frozen at site/index.html'
    antimatter_local=[game for game in local if str(game.get('name') or '').casefold()=='antimatter dimensions']
    antimatter_imported=[game for game in imported if str(game.get('name') or '').casefold()=='antimatter dimensions']
    assert len(antimatter_local)==0 and not (ROOT/'pages'/'lessons'/'Antimatter Dimensions').exists(), 'legacy local Antimatter Dimensions wrapper must be removed'
    assert len(antimatter_imported)==1, 'Antimatter Dimensions must be a single imported catalog entry'
    assert re.search(r'/ugs-cdn/gh/Ultimate-Guy/AntimatterDimensions@[a-f0-9]{40}/index\.html$',str(antimatter_imported[0].get('path') or '')), 'Antimatter Dimensions must load through the pinned Worker proxy'
    krillion_html=(ROOT/'pages'/'lessons'/'Krillion'/'index.html').read_text(encoding='utf-8')
    assert 'Cosmic Krillion' in krillion_html and 'sammypars.github.io' not in krillion_html, 'Krillion must run Cosmic\'s owned local build instead of iframing sammypars.github.io'
    assert (ROOT/'pages'/'lessons'/'Krillion'/'js'/'bank.js').is_file(), 'Krillion local game assets must exist under pages/lessons/Krillion/'
    worker_html=(ROOT/'worker.js').read_text(encoding='utf-8')
    assert "effectiveParts.slice(3).join('/') === 'basket-random/index.html'" in worker_html, 'The Worker must recognize only the Basket Random entry for its legacy script cleanup'
    assert 'sitelock\\.js' in worker_html, 'The Worker must remove the missing site-lock script reference from this game export'

    apps=load_array(ROOT/'apps'/'apps.json')
    app_names=[str(app.get('name','')).strip().casefold() for app in apps]
    assert all(app_names), 'apps/apps.json contains an item without a name'
    assert len(app_names)==len(set(app_names)), 'apps/apps.json contains duplicate names'
    index_path=ROOT/'pages'/'lessons'/'games-search-index.json'
    assert index_path.is_file(), 'generator must emit games-search-index.json'
    with index_path.open(encoding='utf-8') as fh:
        index=json.load(fh)
    assert index.get('schemaVersion')==1, 'unsupported catalog index schema'
    assert index.get('localCount')==len(local), 'local registry count changed'
    assert index.get('importedCount')==len(imported), 'imported registry count changed'
    games=index.get('games')
    assert isinstance(games,list), 'index games must be an array'
    assert len(games)==len(local)+len(imported), 'the compact index must preserve the full catalog'
    dice=generator.load_dicestack_games()
    assert len(dice)==18 and {row['path'] for row in dice} <= {row['path'] for row in local}
    assert {row['path'] for row in dice} <= {row['path'] for row in games}, 'all DiceStack links must be searchable'
    no_krillion = [row for row in games if row['name']=='NoKrillion']
    assert len(no_krillion)==1 and no_krillion[0]['path']=='pages/lessons/NoKrillion/index.html'
    assert 'noillirk' in no_krillion[0]['searchText'] and 'reverse krillion' in no_krillion[0]['searchText']
    gd=next(row for row in games if row['name']=='Real Geometry Dash')
    assert gd['path']=='https://gd-webport.pages.dev/' and 'geometry dash webport' in gd['searchText']
    assert next(row for row in dice if row['name']=='Real Geometry Dash')['source']=='Geometry Dash Webport'
    assert all(row['source']=='DiceStack' for row in dice if row['name']!='Real Geometry Dash')
    ids=[game.get('id') for game in games]
    assert all(isinstance(value,str) and re.fullmatch(r'g_[a-f0-9]{20}',value) for value in ids), 'every game must have a stable-format ID'
    assert len(set(ids))==len(ids), 'game IDs must be unique'
    stable_path_file=ROOT/'pages'/'lessons'/'game-stable-launch-paths.json'
    with stable_path_file.open(encoding='utf-8') as fh:
        stable_manifest=json.load(fh)
    assert stable_manifest.get('schemaVersion')==2, 'stable game source manifest must use schema v2'
    assert isinstance(stable_manifest.get('repositories'),dict), 'stable source revisions must be recorded by repository'
    for source,indexed in zip(local+imported,games):
        expected_path=stable_manifest.get('paths',{}).get(indexed['id'],source.get('path'))
        assert indexed['path']==expected_path, f'launch path changed for {source.get("name")}'
        assert indexed['name']==str(source.get('name') or 'Untitled Game')
        assert indexed['category']==str(source.get('category') or 'Unknown')
        expected_tags=source.get('tags',[])
        if not isinstance(expected_tags,list): expected_tags=[expected_tags]
        expected_tags=[str(tag) for tag in expected_tags if tag is not None]
        assert indexed['tags']==expected_tags, f'tags changed for {source.get("name")}'
        assert indexed['featured']==bool(source.get('featured',False))
        expected_search=generator.normalize_search_text(' '.join([indexed['name'],indexed['category'],*expected_tags]))
        assert indexed['searchText']==expected_search, f'search fields mismatch for {source.get("name")}'
        assert expected_search, f'game has no searchable text: {source.get("path")}'
        for field in ('entry','image'):
            if source.get(field) not in (None,''):
                assert indexed.get(field)==str(source[field]), f'{field} launch/display reference changed for {source.get("name")}'
    # Keep the original playable Silksong folder and its original first-run caching behavior.
    silksong_folder=ROOT/'pages'/'lessons'/'Hollow Knight Silksong(takes 5 mins to load first time but works)'
    silksong_page=silksong_folder/'index.html'
    assert silksong_page.is_file(), 'the original playable Silksong index.html must remain present'
    expected_silksong_path='pages/lessons/Hollow Knight Silksong(takes 5 mins to load first time but works)/index.html'
    def normalized_path(value):
        return unquote(str(value or '').strip().replace(chr(92),'/')).casefold()
    silksong=[game for game in local if normalized_path(game.get('path'))==normalized_path(expected_silksong_path)]
    assert len(silksong)==1, 'the original Silksong folder must appear exactly once in the local games catalog'
    silksong_html=silksong_page.read_text(encoding='utf-8').casefold()
    for required in ('jszip.loadasync','mergefiles(','getparts("streamingassets/aa/webgl.zip", 1, 100)','cache_complete','createunityinstance','@master/'):
        assert required in silksong_html, f'the original Silksong loader is missing {required!r}'
    for anti_marker in ('cosmicgamesaccessgrantedv1','hollowknightsilksong.com','temporarily disabled for memory safety','zip.splitdatareader'):
        assert anti_marker not in silksong_html, f'Silksong was changed by the former anti-Silksong setup: {anti_marker}'
    # IDs are derived from stable upstream paths, not mutable source revisions.
    first={'name':'Sample','path':'https://games.example/a.html','source':'UGS','source_path':'UGS-Files/a.html','revision':'a'}
    second={**first,'revision':'b'}
    one=generator.build_search_index([], [first])['games'][0]['id']
    two=generator.build_search_index([], [second])['games'][0]['id']
    assert one==two, 'upstream source revision changes must not replace a game identity'
    duplicate=generator.build_search_index([], [first,second])['games']
    assert len({item['id'] for item in duplicate})==2, 'duplicate source rows must not create duplicate IDs'

    # Revision updates must keep the original browser-visible URL and ID while
    # moving the Worker source map to the latest immutable repository commit.
    sha_a='a'*40; sha_b='b'*40
    worker_path=lambda sha,file:f'https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/Ultimate-Guy/cosmicgames2@{sha}/{file}'
    stable_manifest={'schemaVersion':1,'paths':{},'byName':{},'bySourcePath':{},'repositories':{},'fileAliases':[]}
    imported_a={'name':'Save Test Game','source':'UGS2','source_path':'cosmicgames2/old-entry.html','revision':sha_a,'path':worker_path(sha_a,'old-entry.html')}
    first_index=generator.build_search_index([], [imported_a], stable_manifest)['games'][0]
    first_id=first_index['id']; first_path=first_index['path']
    imported_b={**imported_a,'revision':sha_b,'path':worker_path(sha_b,'old-entry.html')}
    second_index=generator.build_search_index([], [imported_b], stable_manifest)['games'][0]
    assert second_index['id']==first_id, 'repository revisions must not change the stable game ID'
    assert second_index['path']==first_path, 'repository revisions must not change the browser-visible save URL'
    assert stable_manifest['repositories']['ultimate-guy/cosmicgames2']['revision']==sha_b, 'Worker source manifest must advance to the latest repo revision'

    # A filename change with the same displayed game name preserves its original
    # launch URL and records an entry-file alias to the new upstream path.
    imported_renamed={**imported_b,'source_path':'cosmicgames2/new-entry.html','path':worker_path(sha_b,'new-entry.html')}
    renamed_index=generator.build_search_index([], [imported_renamed], stable_manifest)['games'][0]
    assert renamed_index['id']==first_id and renamed_index['path']==first_path, 'upstream file renames must not change the stable game URL'
    assert any(alias['fromEntry']=='old-entry.html' and alias['toEntry']=='new-entry.html' for alias in stable_manifest['fileAliases']), 'renamed source files must receive a Worker path alias'

    combined_bytes=(ROOT/'pages'/'lessons'/'games.json').stat().st_size+(ROOT/'pages'/'lessons'/'ugs-games.json').stat().st_size
    index_bytes=index_path.stat().st_size
    assert index_bytes<combined_bytes, f'compact index ({index_bytes} bytes) should be smaller than both pretty-printed registries ({combined_bytes} bytes)'
    print(f'Game catalog index tests passed: {len(local)} local + {len(imported)} imported = {len(games)} unique, searchable IDs; {index_bytes:,} bytes vs {combined_bytes:,} registry bytes.')

if __name__=='__main__':
    main()
