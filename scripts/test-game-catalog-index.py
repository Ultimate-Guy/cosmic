#!/usr/bin/env python3
"""Regression tests for Cosmic's compact, stable all-games search index."""
import importlib.util
import json
import re
import sys
from pathlib import Path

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
    ids=[game.get('id') for game in games]
    assert all(isinstance(value,str) and re.fullmatch(r'g_[a-f0-9]{20}',value) for value in ids), 'every game must have a stable-format ID'
    assert len(set(ids))==len(ids), 'game IDs must be unique'
    for source,indexed in zip(local+imported,games):
        assert indexed['path']==source.get('path'), f'launch path changed for {source.get("name")}'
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
    # The old third-party multi-GB runtime is no longer embedded. The folder now
    # provides a safe, searchable entry to the official Silksong information page.
    silksong_folder=ROOT/'pages'/'lessons'/'Hollow Knight Silksong(takes 5 mins to load first time but works)'
    silksong_meta=json.loads((silksong_folder/'game.json').read_text(encoding='utf-8'))
    silksong=[game for game in local if str(game.get('name','')).casefold()=='hollow knight: silksong (official page)']
    assert len(silksong)==1, 'Silksong must appear exactly once in the local searchable catalog'
    assert silksong[0]['path'].casefold().startswith('pages/lessons/hollow%20knight%20silksong%28takes%205%20mins%20to%20load%20first%20time%20but%20works%29/index.html'), 'Silksong must point to the preserved folder'
    assert silksong_meta.get('title')=='Hollow Knight: Silksong (Official Page)' and silksong_meta.get('category')=='Adventure', 'Silksong metadata must identify the official-page entry'
    assert any(str(game.get('name','')).casefold()=='hollow knight working' for game in local), 'the separate Hollow Knight Working game must remain available'
    silksong_html=(silksong_folder/'index.html').read_text(encoding='utf-8').casefold()
    assert 'cosmicgamesaccessgrantedv1' in silksong_html and 'cosmicpendingcommandcenterlaunchv1' in silksong_html, 'direct Silksong links must return through the Entry flow'
    assert 'https://hollowknightsilksong.com/' in silksong_html and 'open official silksong site' in silksong_html, 'Silksong must direct users to the official game site'
    for dangerous_marker in ('jszip.loadasync','1986.64','streamingassets/aa/webgl.zip','createunityinstance','hollow-knight-silksong@'):
        assert dangerous_marker not in silksong_html, f'Silksong page must not execute the old third-party runtime: {dangerous_marker}'
    # IDs are derived from stable upstream paths, not mutable source revisions.
    first={'name':'Sample','path':'https://games.example/a.html','source':'UGS','source_path':'UGS-Files/a.html','revision':'a'}
    second={**first,'revision':'b'}
    one=generator.build_search_index([], [first])['games'][0]['id']
    two=generator.build_search_index([], [second])['games'][0]['id']
    assert one==two, 'upstream source revision changes must not replace a game identity'
    duplicate=generator.build_search_index([], [first,second])['games']
    assert len({item['id'] for item in duplicate})==2, 'duplicate source rows must not create duplicate IDs'
    combined_bytes=(ROOT/'pages'/'lessons'/'games.json').stat().st_size+(ROOT/'pages'/'lessons'/'ugs-games.json').stat().st_size
    index_bytes=index_path.stat().st_size
    assert index_bytes<combined_bytes, f'compact index ({index_bytes} bytes) should be smaller than both pretty-printed registries ({combined_bytes} bytes)'
    print(f'Game catalog index tests passed: {len(local)} local + {len(imported)} imported = {len(games)} unique, searchable IDs; {index_bytes:,} bytes vs {combined_bytes:,} registry bytes.')

if __name__=='__main__':
    main()
