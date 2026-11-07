#!/usr/bin/env python3
"""Regression tests for the automated Cosmic Games 2 importer."""
import importlib.util
import tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("cosmicgames2_importer",ROOT/"scripts"/"import-cosmicgames2.py")
MODULE=importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)

def parse(markup):
    parser=MODULE.PageParser()
    parser.feed(markup)
    parser.close()
    return parser

def assert_name(markup,expected):
    name,source=MODULE.extract_name(markup,parse(markup))
    assert name==expected, f"expected {expected!r}, got {name!r} using {source}"

def main():
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/bubbls/youtube-playables@main/bowmasters/"></head><body><script src="game.js"></script></body></html>',"Bowmasters")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/Replku/Ovo@2b17271c24535b96a49c4d1b9f64cd998aa2d060/"></head><body><canvas></canvas></body></html>',"OvO")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/taskmaster773/google-class/temple-run-2/"></head><body><script src="bundle.js"></script></body></html>',"Temple Run 2")
    assert_name('<html><body><h1 class="title">2048</h1><script>startGame()</script></body></html>',"2048")
    assert_name('<html><body><h1>Crazy Cars</h1><h1>Play now</h1><h1>Popular games</h1><canvas></canvas></body></html>',"Crazy Cars")
    sandboxels='<html><head><title>Sandboxels — Introduction &amp; Controls</title><script type="application/ld+json">{"@context":"https://schema.org","@type":["VideoGame","MobileApplication","WebApplication"],"name":"Sandboxels"}</script></head><body><h2>Sandboxels Introduction Controls</h2><canvas></canvas></body></html>'
    assert_name(sandboxels,"Sandboxels")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/ArkShocer/sm64@main/"></head><body><h1>Keyboard Controls</h1><canvas id="canvas"></canvas></body></html>',"Super Mario 64")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/bubblfan/vex/4/"></head><body><div id="content"></div><script>var gameName = "vex-4.min.js";</script></body></html>',"Vex 4")
    sdk='<html><body><canvas></canvas><script src="https://cdn.jsdelivr.net/gh/freebuisness/assets@main/307/poki-sdk.js"></script></body></html>'
    assert MODULE.extract_name(sdk,parse(sdk))[0] is None, "SDK filenames must not be imported as game names"
    assert MODULE.generic_title("DON’T YOU LECTURE ME WITH YOUR THIRTY DOLLAR WEBSITE Sounds Loading Actions Stop Play Clear Sequence"), "long UI headings must not become catalog names"
    assert_name('<html><head><title>Google</title><meta property="og:title" content="GN-Math"></head><body><script src="main.js"></script></body></html>',"GN-Math")
    assert_name('<html><head><title>Drive Mad</title><script src="https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle@1/ruffle.min.js"></script></head><body><script src="main.js"></script></body></html>',"Drive Mad")
    assert MODULE.norm("Brawl Stars")==MODULE.norm("Brawlstars")
    assert MODULE.slug_title("motox3m4")=="Moto X3M 4"
    assert MODULE.safe_slug("youtube-playables")=="" and MODULE.safe_slug("google-class")==""
    assert MODULE.excluded_catalog_runtime("866.html"), "restricted legacy source must not be imported"
    assert not MODULE.excluded_catalog_runtime("ordinary-game.html"), "unrelated imported sources remain eligible"
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/Mr-milky-way/this-is-the-only-level-2@abc123/"></head><body><embed src="https://cdn.jsdelivr.net/gh/Mr-milky-way/this-is-the-only-level-2@abc123/level2.swf"></body></html>',"This Is the Only Level 2")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/blazerida/fnaf@main/sl/"></head><body><canvas id="MMFCanvas"></canvas></body></html>',"Five Nights at Freddy's: Sister Location")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/ubg42/CutTheRopeGames@main/og/"></head><body><canvas id="c"></canvas></body></html>',"Cut the Rope")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/UGBONTOP/ugs-soniccd@main/js1/"></head><body><div class="loading-title">Sonic CD (html by crunch arcade)</div><canvas></canvas><script src="index.js"></script></body></html>',"Sonic CD")
    assert MODULE.slug_title("593275_FPAWorld3.swf")=="FPA World 3"
    assert MODULE.slug_title("tombofthemask")=="Tomb of the Mask"
    assert MODULE.slug_title("worldbox")=="WorldBox"
    # Shared title normalization must handle both imported sources and keep known branding.
    title_cases = {
        "MX OffRoad Mountain Bike": "MX Offroad Mountain Bike",
        "play black Jack": "Play Blackjack",
        "TheManFromTheWindow": "The Man from the Window",
        "OshiOshiPunch": "Oshi Oshi Punch",
        "RoomSort": "Room Sort",
        "LOBOTOMY CORPORATION": "Lobotomy Corporation",
        "DON'T YOU LECTURE ME": "Don't You Lecture Me",
        "Highway Racer 2 REMASTERED": "Highway Racer 2 Remastered",
        "Sonic.EXE (ORIGINAL)": "Sonic.EXE (Original)",
        "JavascriptPS1": "JavaScript PS1",
        "Scary Shawarma Kiosk: the ANOMALY": "Scary Shawarma Kiosk: The Anomaly",
        "Five Nights at Freddy's: Into The Pit": "Five Nights at Freddy's: Into the Pit",
        "WorldBox": "WorldBox",
        "MiSide": "MiSide",
        "OneShot": "OneShot",
        "OneShot: World Machine Edition": "OneShot: World Machine Edition",
        "Time Shooter SWAT": "Time Shooter SWAT",
        "Sonic CD": "Sonic CD",
        "CG FC 25": "CG FC 25",
        "The Legend of Zelda Ocarina of Time": "The Legend of Zelda: Ocarina of Time",
        "Dan The Man": "Dan the Man",
        "Pokémon HeartGold": "Pokémon HeartGold",
        "R.E.P.O": "R.E.P.O.",
    }
    for raw_title, formatted_title in title_cases.items():
        actual = MODULE.format_display_title(raw_title)
        assert actual == formatted_title, f"title normalization for {raw_title!r}: expected {formatted_title!r}, got {actual!r}"

    legacy_row, legacy_changed = MODULE.normalize_imported_entry({"name":"ROCKETGOAL","source":"UGS","source_path":"UGS-Files/rocketgoal.html"})
    assert legacy_changed and legacy_row["name"]=="Rocket Goal", "retained legacy UGS entries must receive the shared formatter"
    legacy_row, legacy_changed = MODULE.normalize_imported_entry({"name":"FNAF WORLD","source":"UGS"})
    assert legacy_changed and legacy_row["name"]=="FNaF World", "legacy acronym/branding variants must use canonical names"
    legacy_row, legacy_changed = MODULE.normalize_imported_entry({"name":"WorldBox","source":"UGS"})
    assert not legacy_changed and legacy_row["name"]=="WorldBox", "already canonical stylized names must remain unchanged"
    assert MODULE.generic_title("This file is from 04/20/2024")
    assert MODULE.generic_title("Pick a name")
    assert MODULE.safe_slug("tn6pS9dCf37xAhkJv")=="" and MODULE.safe_slug("B398dl2h74v")==""
    assert MODULE.safe_slug("Lekug.github.io")==""
    assert MODULE.safe_slug("app-new-gm.js")==""
    assert MODULE.generic_title("Game will launch in 5 ...")
    assert_name('<html><head><title>Five Nights at Freddy</title><script>startGame()</script></head><body><canvas></canvas></body></html>',"Five Nights at Freddy's")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/giorgirick2-gif/game-webports-onawebsite@main/donottakethiscathome/"></head><body><canvas></canvas></body></html>',"Do Not Take This Cat Home")
    pet=parse('<html><head><base href="https://cdn.jsdelivr.net/gh/web-ports/pet-the-cat/"></head><body><canvas></canvas></body></html>')
    ordinary=parse('<html><head><base href="https://cdn.jsdelivr.net/gh/vjspranav/FlashGames@c4afbfe9dd12f23ef93e19d7f3d298105448f349/"></head><body><canvas></canvas></body></html>')
    pin="a"*40
    pet_url=MODULE.catalog_url("877.html",pin,pet)
    assert pet_url==f"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/Ultimate-Guy/cosmicgames2@{pin}/877.html", "the known Pet The Cat MIME exception must use the Worker proxy"
    other_url=MODULE.catalog_url("103-fix.html",pin,ordinary,"vjspranav/FlashGames")
    assert other_url==f"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/vjspranav/FlashGames@{pin}/103-fix.html", "all imported HTML documents must receive a browser-safe text/html response"
    html_a_url=MODULE.catalog_url("615.html-a",pin,repository="freebuisness/html")
    assert html_a_url==f"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/freebuisness/html@{pin}/615.html-a", "the GN-Math .html-a MIME exception must use the Worker proxy"
    assert MODULE.gnmath_html_filename({"url":"{HTML_URL}/615.html-a"})=="615.html-a", "GN-Math's .html-a source filename must be preserved"
    assert MODULE.gnmath_html_filename({"url":"https://discord.gg/example"}) is None, "promotional external URLs must not become game entries"
    assert MODULE.gnmath_html_filename({"url":"{HTML_URL}/../private.html"}) is None, "path traversal must not become a game entry"
    zone={"id":0,"name":"Bowmasters","url":"{HTML_URL}/0-fix2.html","special":["port"]}
    entry=MODULE.gnmath_catalog_entry(zone,pin,pin)
    assert entry and entry["name"]=="Bowmasters" and entry["gnmath_id"]==0, "GN-Math zone metadata must become an individual game entry"
    assert entry["path"]==f"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/freebuisness/html@{pin}/0-fix2.html", "GN-Math HTML must receive text/html from the proxy"
    assert entry["tags"]==["GN-Math","port"], "GN-Math special tags must be preserved"
    formatted_zone=MODULE.gnmath_catalog_entry({"id":352,"name":"DON'T YOU LECTURE ME","url":"{HTML_URL}/352-fix.html"},pin,pin)
    assert formatted_zone and formatted_zone["name"]=="Don't You Lecture Me", "GN-Math metadata must use the shared title formatter"
    formatted_zone=MODULE.gnmath_catalog_entry({"id":702,"name":"JavascriptPS1","url":"{HTML_URL}/702-fix.html"},pin,pin)
    assert formatted_zone and formatted_zone["name"]=="JavaScript PS1", "GN-Math CamelCase names must receive correct spacing"
    assert MODULE.gnmath_catalog_entry({"id":-1,"name":"Promo","url":"{HTML_URL}/dc.html"},pin,pin) is None, "negative promo IDs must not be imported as games"
    worker=(ROOT/"worker.js").read_text(encoding="utf-8")
    assert "\\.html?(?:-[a-z0-9]+)?$/i" in worker, "Worker must return text/html for GN-Math's .html-a extension"
    rewrite_start=worker.index("function rewriteUgsTextAsset")
    rewrite_end=worker.index("function encodeUgsPathPart",rewrite_start)
    rewrite_body=worker[rewrite_start:rewrite_end]
    assert "jsdelivr.net" not in rewrite_body.split("return text.replace(",1)[0], "nested jsDelivr assets must not be proxied back through the Worker"
    assert "https://cdn.jsdelivr.net/gh/Ultimate-Guy/cosmicgames@" in rewrite_body, "binary/media assets from Cosmic Games must use the direct pinned CDN"
    assert "origin + '/ugs-repo/'" in rewrite_body, "text assets that need URL rewriting must remain on the Worker"
    assert r"raw\.githubusercontent\.com\/Ultimate-Guy\/cosmicgames" in rewrite_body, "the own-repository URL recognizer must remain pinned"
    old_fnaf_aliases=MODULE.aliases_for_row({"name":"FNAF","source_path":"UGS-Files/clFNAF.html"})
    assert MODULE.norm("Five Nights at Freddy's") in old_fnaf_aliases, "short legacy FNAF alias must match canonical title to prevent duplicates"
    assert MODULE.extract_name('<html><body><script src="https://cdn.jsdelivr.net/gh/st39/sdk@main/api.js"></script></body></html>',parse('<html><body><script src="https://cdn.jsdelivr.net/gh/st39/sdk@main/api.js"></script></body></html>'))[0] is None
    broken='<html><body><h1>This minecraft version is broken, use either 1.8 or 1.12 sorry</h1></body></html>'
    assert "broken placeholder" in MODULE.should_skip_runtime(broken,parse(broken))
    memory='<html><head><base href="https://cdn.jsdelivr.net/gh/web-ports/hollow-knight-silksong@master/"></head><body><canvas id="unity-canvas"></canvas><script>const x="StreamingAssets/aa/WebGL.zip"; const n="1986.64"; JSZip.loadAsync(blob); unzipAndStore(blob); createUnityInstance(canvas,config);</script></body></html>'
    assert MODULE.should_skip_runtime(memory,parse(memory)) is None, "the original one-time Silksong archive/caching loader must not be blocked"
    unknown='<html><body><h1>Welcome</h1><script>doSomething()</script></body></html>'
    assert MODULE.extract_name(unknown,parse(unknown))[0] is None
    one=parse('<base href="https://cdn.jsdelivr.net/gh/user/game@main/">')
    two=parse('<base href="https://cdn.jsdelivr.net/gh/user/game@aabbcc/">')
    assert MODULE.fingerprints(one)==MODULE.fingerprints(two), "dedupe fingerprints should ignore source ref"
    silksong_base="https://cdn.jsdelivr.net/gh/web-ports/hollow-knight-silksong@master/"
    with tempfile.TemporaryDirectory(prefix="cosmic-local-source-test-") as temp:
        root=Path(temp)
        local_path=Path("pages/lessons/Hollow Knight Silksong/index.html")
        destination=root/local_path
        destination.parent.mkdir(parents=True)
        destination.write_text('<html><head><base href="'+silksong_base+'"></head><body><canvas id="unity-canvas"></canvas></body></html>',encoding="utf-8")
        local_fps=MODULE.local_html_fingerprints([{"name":"Hollow Knight Silksong","path":local_path.as_posix()}],root)
        upstream=parse('<html><head><base href="'+silksong_base+'"></head><body><canvas id="unity-canvas"></canvas></body></html>')
        assert set(MODULE.fingerprints(upstream)) & set(local_fps), "an imported copy must match an existing local game's pinned source identity"
    print("Cosmic Games 2 and GN-Math importer title formatting, legacy-name normalization, Worker MIME, Silksong caching compatibility, and deduplication tests passed.")

if __name__=="__main__": main()
