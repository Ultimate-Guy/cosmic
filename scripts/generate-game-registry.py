#!/usr/bin/env python3
"""Generate Cosmic registries and normalize shared Cosmic Hub script loaders."""
import hashlib
import json
import re
import unicodedata
import urllib.parse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
LESSONS_DIR=ROOT/'pages'/'lessons'; OUTPUT=LESSONS_DIR/'games.json'; UGS_OUTPUT=LESSONS_DIR/'ugs-games.json'; INDEX_OUTPUT=LESSONS_DIR/'games-search-index.json'; STABLE_PATHS_OUTPUT=LESSONS_DIR/'game-stable-launch-paths.json'; LESSONS_PAGE=LESSONS_DIR/'lessons.html'; APPS_PAGE=ROOT/'apps'/'apps.html'
IMAGE_EXTENSIONS={'.gif','.jpeg','.jpg','.png','.svg','.webp'}; EXCLUDED_FOLDERS={'img','apps'}
LESSONS_LOADERS={'cosmic-dev-tools.js':'../../scripts/cosmic-dev-tools.js?build=dev-commands-v4','cosmic-hub.js':'../../scripts/cosmic-hub.js?build=flex-accounts-v8-aran-profile-compaction','cosmic-admin-guard.js':'../../scripts/cosmic-admin-guard.js?v=3','cosmic-launch-fix.js':'../../scripts/cosmic-launch-fix.js?v=3','cosmic-feedback.js':'../../scripts/cosmic-feedback.js?v=3','cosmic-profile-widget.js':'../../scripts/cosmic-profile-widget.js?v=2'}
APPS_LOADERS={'cosmic-dev-tools.js':'../scripts/cosmic-dev-tools.js?build=dev-commands-v4','cosmic-hub.js':'../scripts/cosmic-hub.js?build=flex-accounts-v8-aran-profile-compaction','cosmic-admin-guard.js':'../scripts/cosmic-admin-guard.js?v=3','cosmic-pwa.js':'../scripts/cosmic-pwa.js?v=3','cosmic-feedback.js':'../scripts/cosmic-feedback.js?v=3','cosmic-profile-widget.js':'../scripts/cosmic-profile-widget.js?v=2'}
def display_name(folder_name):
    words=re.sub(r'([a-z])([A-Z])',r'\1 \2',folder_name); words=re.sub(r'[_-]+',' ',words).strip(); words=re.sub(r'\s+',' ',words); return words.title() or 'Untitled Game'
def read_metadata(folder):
    p=next((x for x in folder.iterdir() if x.name.lower()=='game.json'),None)
    if p is None:return {}
    with p.open(encoding='utf-8') as f:m=json.load(f)
    if not isinstance(m,dict):raise ValueError(f'{p} must contain a JSON object')
    return m
def choose_image(folder,metadata):
    configured=metadata.get('image')
    if configured:
        p=folder/configured
        if p.is_file():return p
        raise FileNotFoundError(f'Thumbnail does not exist: {p}')
    images=sorted(p for p in folder.rglob('*') if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS); return images[0] if images else None
def choose_entry(folder,metadata):
    configured=metadata.get('entry')
    if not configured:return None
    p=(folder/configured).resolve()
    if folder.resolve() not in p.parents or not p.is_file():raise FileNotFoundError(f'Entry file does not exist in {folder}: {configured}')
    return urllib.parse.quote(configured.replace('\\','/'),safe='/')
def infer_category(name,metadata):
    explicit=str(metadata.get('category','')).strip()
    if explicit:return explicit
    text=f"{name} {' '.join(map(str,metadata.get('tags',[])))}".lower()
    if re.search(r'ai|chat|assistant|utility|tool|github|calculator|music|youtube',text):return 'Utility'
    if re.search(r'puzz|2048|chess|word|sudoku|mahjong|memory|brain',text):return 'Puzzle'
    if re.search(r'multiplayer|2 player|2-player|among us|basket|soccer|karts|battle|brawl|bros|versus|vs\\.?',text):return 'Multiplayer'
    return 'Arcade'
def normalize_loaders(path,loaders):
    if not path.is_file():return
    text=path.read_text(encoding='utf-8'); original=text
    if path==LESSONS_PAGE:
        text=re.sub(r"\s*<script[^>]*src=[\"'][^\"']*game-guard\.js[^\"']*[\"'][^>]*>\s*</script>\s*",'\n',text,flags=re.I)
    for filename,src in loaders.items():
        pattern=rf'<script\b[^>]*\bsrc=["\'][^"\']*{re.escape(filename)}(?:\?[^"\']*)?["\'][^>]*>\s*</script>'
        text=re.sub(pattern,f'<script src="{src}"></script>',text,flags=re.I)
    missing=[]
    for filename,src in loaders.items():
        if not re.search(rf'<script\b[^>]*\bsrc=["\'][^"\']*{re.escape(filename)}(?:\?[^"\']*)?["\']',text,flags=re.I):missing.append(f'<script src="{src}"></script>')
    if missing:
        insertion='\n'+'\n'.join(missing)+'\n'
        matches=list(re.finditer(r'</body>',text,re.I))
        if matches:
            pos=matches[-1].start()
            text=text[:pos]+insertion+text[pos:]
        else:
            text=text+insertion
    if path==LESSONS_PAGE and 'rel="manifest"' not in text:
        manifest='<link rel="manifest" href="../../manifest.json">\n'; text=re.sub(r'</head>',manifest+'</head>',text,count=1,flags=re.I) if re.search(r'</head>',text,re.I) else manifest+text
    if text!=original:path.write_text(text,encoding='utf-8')
def fix_updates_flow():
    if LESSONS_PAGE.is_file():
        text=LESSONS_PAGE.read_text(encoding='utf-8')
        old="""        if(sessionStorage.getItem(unlockKey)==='true'){
            showGames();
            loadRegistry();
            showUpdatesIfChanged();
        }"""; new="""        if(sessionStorage.getItem(unlockKey)==='true'){
            showGames();
            loadRegistry();
        }"""
        if old in text:text=text.replace(old,new,1)
        LESSONS_PAGE.write_text(text,encoding='utf-8')
    normalize_loaders(LESSONS_PAGE,LESSONS_LOADERS); normalize_loaders(APPS_PAGE,APPS_LOADERS)
def clean_game_page(folder):
    index=folder/'index.html'
    if not index.is_file():return
    text=index.read_text(encoding='utf-8')
    cleaned=re.sub(r'\s*<script id="cosmic-settings-engine(?:-loader)?"[^>]*>.*?</script>\s*','\n',text,flags=re.DOTALL)
    cleaned=re.sub(r'\s*<script id="cosmic-game-guard-loader"[^>]*>.*?</script>\s*','\n',cleaned,flags=re.DOTALL)
    cleaned=re.sub(r'\s*<script id="cosmic-game-guard(?:-reinject)?"[^>]*>.*?</script>\s*','\n',cleaned,flags=re.DOTALL)
    cleaned=re.sub(r'\s*<script[^>]*src=["\'][^"\']*cosmic-dev-tools\.js[^"\']*["\'][^>]*>\s*</script>\s*','\n',cleaned,flags=re.DOTALL)
    for loader in ('game-guard.js','cosmic-dev-tools.js','cosmic-wrapper-controls.js','cosmic-global-state.js'):
        cleaned=re.sub(r'\s*<script[^>]*src=["\'][^"\']*'+re.escape(loader)+r'[^"\']*["\'][^>]*>\s*</script>\s*','\n',cleaned,flags=re.DOTALL)
    cleaned=re.sub(r'\s*<script[^>]*id=["\']cosmic-game-runtime-loader["\'][^>]*>.*?</script>\s*','\n',cleaned,flags=re.DOTALL)
    insertion='''\n<script id="cosmic-game-runtime-loader">
(() => {
  const script = document.createElement('script');
  script.src = location.origin + '/scripts/game-guard.js?v=guard';
  script.async = false;
  (document.body || document.documentElement).appendChild(script);
})();
</script>\n'''
    matches=list(re.finditer(r'</body>',cleaned,re.I))
    if matches:
        pos=matches[-1].start()
        cleaned=cleaned[:pos]+insertion+cleaned[pos:]
    else:
        cleaned=cleaned+insertion
    # Game packages sometimes ship their own service-worker registration. Cosmic
    # owns the only service worker now; replace those calls with resolved promises
    # so the game code continues without registering another worker.
    cleaned=cleaned.replace('navigator.serviceWorker.register(', 'Promise.resolve(')
    if cleaned!=text:index.write_text(cleaned,encoding='utf-8')
def registry_path(path):return urllib.parse.quote(path.relative_to(ROOT).as_posix() + '/index.html',safe='/')
def asset_path(path):return urllib.parse.quote(path.relative_to(ROOT).as_posix(),safe='/')
def build_game(folder,metadata):
    image=choose_image(folder,metadata); entry=choose_entry(folder,metadata); name=str(metadata.get('title',display_name(folder.name))); tags=metadata.get('tags',[])
    if not isinstance(tags,list):tags=[tags]
    game={'name':name,'path':registry_path(folder),'category':infer_category(name,metadata),'tags':[str(x) for x in tags],'featured':bool(metadata.get('featured',False))}
    if entry:game['entry']=entry
    if image:game['image']=asset_path(image)
    return game
def normalize_search_text(value):
    text=unicodedata.normalize('NFKD',str(value or ''))
    text=''.join(char for char in text if not unicodedata.combining(char)).lower()
    return re.sub(r'\s+',' ',re.sub(r'[^\w]+',' ',text,flags=re.UNICODE)).strip()
def pinned_source_info(game):
    """Extract a fully pinned upstream source from an imported launch URL."""
    source=str(game.get('source') or '').strip().casefold()
    if source not in {'ugs2','petezahgames','gn-math','rivals','antimatterdimensions'}:
        return None
    raw=str(game.get('path') or '').strip().replace('\\','/')
    match=re.search(r'(?:^|/)gh/([^/]+)/([^/@]+)@([a-f0-9]{40})/(.+)$',raw,re.I)
    if not match:
        return None
    owner,repository,revision,entry_path=match.groups()
    if not re.fullmatch(r'[A-Za-z0-9_.-]{1,39}',owner) or not re.fullmatch(r'[A-Za-z0-9_.-]{1,100}',repository):
        return None
    parts=entry_path.split('/')
    if not entry_path or any(part in {'','.','..'} for part in parts):
        return None
    entry_path='/'.join(urllib.parse.unquote(part) for part in entry_path.split('/'))
    return {
        'owner':owner,
        'repository':repository,
        'revision':revision.lower(),
        'entryPath':entry_path,
        'repoKey':(owner+'/'+repository).casefold()
    }

def stable_game_name_key(source,name):
    return str(source or '').casefold()+'|'+re.sub(r'[^a-z0-9]+','',normalize_search_text(name))

def source_path_key(source,source_path):
    return str(source or '').casefold()+'|'+str(source_path or '').replace('\\','/').strip('/')

def build_search_index(local_games,ugs_games,stable_manifest=None):
    manifest=stable_manifest if isinstance(stable_manifest,dict) else {}
    paths=manifest.setdefault('paths',{})
    by_name=manifest.setdefault('byName',{})
    by_source_path=manifest.setdefault('bySourcePath',{})
    repositories=manifest.setdefault('repositories',{})
    file_aliases=manifest.setdefault('fileAliases',[])
    if not isinstance(paths,dict): paths={}
    if not isinstance(by_name,dict): by_name={}
    if not isinstance(by_source_path,dict): by_source_path={}
    if not isinstance(repositories,dict): repositories={}
    if not isinstance(file_aliases,list): file_aliases=[]
    previous_path_to_id={str(value):str(key) for key,value in paths.items() if isinstance(value,str)}
    records=[]; identity_counts={}; used_stable_ids=set()
    seen_file_aliases={(str(x.get('repoKey','')).casefold(),str(x.get('fromEntry',''))):x for x in file_aliases if isinstance(x,dict)}
    for kind,source_games in (('local',local_games),('ugs',ugs_games)):
        for game in source_games:
            path=str(game.get('path') or '')
            if not path.strip():
                raise ValueError(f'{kind} game has no launch path: {game.get("name")!r}')
            given_id=str(game.get('id') or '').strip()
            source=str(game.get('source') or '').strip().lower()
            source_path=str(game.get('source_path') or '').strip()
            if given_id:
                identity=f'{kind}:id:{given_id}'
            elif kind=='ugs' and source_path:
                identity=f'upstream:{source}:{source_path}'
            else:
                identity=f'{kind}:path:{path.split("?",1)[0]}'
            occurrence=identity_counts.get(identity,0)+1
            identity_counts[identity]=occurrence
            unique_identity=identity if occurrence==1 else f'{identity}#duplicate:{occurrence}'
            stable_id='g_'+hashlib.sha256(unique_identity.encode('utf-8')).hexdigest()[:20]

            pinned=pinned_source_info(game) if kind=='ugs' else None
            stable_path=path
            if pinned:
                # Reuse the previous ID/path by name when an upstream file is renamed.
                alias_path=by_name.get(stable_game_name_key(source,game.get('name')))
                if not alias_path:
                    alias_path=by_source_path.get(source_path_key(source,source_path))
                alias_id=previous_path_to_id.get(str(alias_path or ''))
                if alias_id and alias_id not in used_stable_ids:
                    stable_id=alias_id

                # The first URL remains the browser-visible URL forever. The Worker
                # rewrites its embedded revision to the current repository revision.
                stable_path=str(paths.get(stable_id) or alias_path or path)
                paths.setdefault(stable_id,stable_path)
                by_name[stable_game_name_key(source,game.get('name'))]=stable_path
                by_source_path[source_path_key(source,source_path)]=stable_path
                repositories[pinned['repoKey']]={
                    'owner':pinned['owner'],
                    'repository':pinned['repository'],
                    'revision':pinned['revision']
                }

                stable_info=pinned_source_info({'source':source,'path':stable_path})
                if stable_info and stable_info['repoKey']==pinned['repoKey'] and stable_info['entryPath']!=pinned['entryPath']:
                    alias_key=(pinned['repoKey'],stable_info['entryPath'])
                    alias={
                        'repoKey':pinned['repoKey'],
                        'fromEntry':stable_info['entryPath'],
                        'toEntry':pinned['entryPath'],
                        'fromDirectory':stable_info['entryPath'].rsplit('/',1)[0] if '/' in stable_info['entryPath'] else '',
                        'toDirectory':pinned['entryPath'].rsplit('/',1)[0] if '/' in pinned['entryPath'] else ''
                    }
                    prior_alias=seen_file_aliases.get(alias_key)
                    if prior_alias:
                        prior_alias.update(alias)
                    else:
                        file_aliases.append(alias)
                        seen_file_aliases[alias_key]=alias

            if stable_id in used_stable_ids:
                raise ValueError(f'duplicate stable game identity {stable_id} for {game.get("name")!r}')
            used_stable_ids.add(stable_id)
            raw_tags=game.get('tags',[])
            if not isinstance(raw_tags,list): raw_tags=[raw_tags]
            tags=[str(tag) for tag in raw_tags if tag is not None]
            name=str(game.get('name') or 'Untitled Game')
            category=str(game.get('category') or 'Unknown')
            record={
                'id':stable_id,
                'name':name,
                'category':category,
                'tags':tags,
                'featured':bool(game.get('featured',False)),
                'path':stable_path,
                'searchText':normalize_search_text(' '.join([name,category,*tags]))
            }
            for field in ('entry','image'):
                if game.get(field) not in (None,''):
                    record[field]=str(game[field])
            records.append(record)
    manifest['schemaVersion']=2
    manifest['paths']=paths
    manifest['byName']=by_name
    manifest['bySourcePath']=by_source_path
    manifest['repositories']=repositories
    manifest['fileAliases']=file_aliases
    return {'schemaVersion':1,'localCount':len(local_games),'importedCount':len(ugs_games),'games':records}

def load_dicestack_games():
    """Read maintained launch links; upstream game code never enters our bundle."""
    source=LESSONS_DIR/'dicestack-games.json'
    games=json.loads(source.read_text(encoding='utf-8'))
    paths=set()
    for game in games:
        path=urllib.parse.urlsplit(game['path'])
        source_host = path.netloc=='dicestack88.github.io' or game['path']=='https://gd-webport.pages.dev/'
        if (path.scheme!='https' or not source_host or
                not re.fullmatch(r'/[a-zA-Z0-9_./-]*',path.path) or
                any(part in {'.','..'} for part in path.path.split('/')) or
                path.query or path.fragment or game['path'] in paths):
            raise ValueError(f'Invalid or duplicate DiceStack launch URL: {game["path"]}')
        paths.add(game['path'])
    return games

def main():
    fix_updates_flow(); games=[]
    if LESSONS_DIR.is_dir():
        for folder in sorted(p for p in LESSONS_DIR.iterdir() if p.is_dir()):
            if folder.name.lower() in EXCLUDED_FOLDERS: continue
            metadata=read_metadata(folder); games.append(build_game(folder,metadata))
    games.extend(load_dicestack_games())
    if not UGS_OUTPUT.is_file():
        raise FileNotFoundError(f'Required imported game registry is missing: {UGS_OUTPUT}')
    with UGS_OUTPUT.open(encoding='utf-8') as fh:
        ugs_games=json.load(fh)
    if not isinstance(ugs_games,list):
        raise ValueError(f'{UGS_OUTPUT} must contain a JSON array')
    OUTPUT.parent.mkdir(parents=True,exist_ok=True)
    OUTPUT.write_text(json.dumps(games,indent=2)+'\n',encoding='utf-8')
    stable_manifest={}
    if STABLE_PATHS_OUTPUT.is_file():
        try:
            loaded=json.loads(STABLE_PATHS_OUTPUT.read_text(encoding='utf-8'))
            if isinstance(loaded,dict) and loaded.get('schemaVersion') in (1,2): stable_manifest=loaded
        except (OSError,ValueError):
            stable_manifest={}
    index=build_search_index(games,ugs_games,stable_manifest)
    INDEX_OUTPUT.write_text(json.dumps(index,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    STABLE_PATHS_OUTPUT.write_text(json.dumps(stable_manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(f"Generated {len(games)} local + {len(ugs_games)} imported game entries ({len(index['games'])} total); search index {INDEX_OUTPUT.stat().st_size:,} bytes; stable imported paths {len(stable_manifest.get('paths',{}))}.")
if __name__=='__main__':main()
