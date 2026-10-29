#!/usr/bin/env python3
"""Regression tests for the automated Cosmic Games 2 importer."""
import importlib.util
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
    assert_name('<html><head><title>Google</title><meta property="og:title" content="GN-Math"></head><body><script src="main.js"></script></body></html>',"GN-Math")
    assert_name('<html><head><title>Drive Mad</title><script src="https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle@1/ruffle.min.js"></script></head><body><script src="main.js"></script></body></html>',"Drive Mad")
    assert MODULE.norm("Brawl Stars")==MODULE.norm("Brawlstars")
    assert MODULE.slug_title("motox3m4")=="Moto X3M 4"
    assert MODULE.safe_slug("youtube-playables")=="" and MODULE.safe_slug("google-class")==""
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/Mr-milky-way/this-is-the-only-level-2@abc123/"></head><body><embed src="https://cdn.jsdelivr.net/gh/Mr-milky-way/this-is-the-only-level-2@abc123/level2.swf"></body></html>',"This Is the Only Level 2")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/blazerida/fnaf@main/sl/"></head><body><canvas id="MMFCanvas"></canvas></body></html>',"Five Nights at Freddy's: Sister Location")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/ubg42/CutTheRopeGames@main/og/"></head><body><canvas id="c"></canvas></body></html>',"Cut the Rope")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/UGBONTOP/ugs-soniccd@main/js1/"></head><body><div class="loading-title">Sonic CD (html by crunch arcade)</div><canvas></canvas><script src="index.js"></script></body></html>',"Sonic CD")
    assert MODULE.slug_title("593275_FPAWorld3.swf")=="FPA World 3"
    assert MODULE.slug_title("tombofthemask")=="Tomb of the Mask"
    assert MODULE.slug_title("worldbox")=="WorldBox"
    assert MODULE.generic_title("This file is from 04/20/2024")
    assert MODULE.generic_title("Pick a name")
    assert MODULE.safe_slug("tn6pS9dCf37xAhkJv")=="" and MODULE.safe_slug("B398dl2h74v")==""
    assert MODULE.safe_slug("Lekug.github.io")==""
    assert MODULE.safe_slug("app-new-gm.js")==""
    assert MODULE.generic_title("Game will launch in 5 ...")
    assert_name('<html><head><title>Five Nights at Freddy</title><script>startGame()</script></head><body><canvas></canvas></body></html>',"Five Nights at Freddy's")
    assert_name('<html><head><base href="https://cdn.jsdelivr.net/gh/giorgirick2-gif/game-webports-onawebsite@main/donottakethiscathome/"></head><body><canvas></canvas></body></html>',"Do Not Take This Cat Home")
    pet=parse('<html><head><base href="https://cdn.jsdelivr.net/gh/web-ports/pet-the-cat/"></head><body><canvas></canvas></body></html>')
    assert MODULE.needs_worker_html_mime_proxy("877.html",pet), "Pet The Cat's HTML MIME repair must use the existing Worker CDN proxy"
    ordinary=parse('<html><head><base href="https://cdn.jsdelivr.net/gh/vjspranav/FlashGames@c4afbfe9dd12f23ef93e19d7f3d298105448f349/"></head><body><canvas></canvas></body></html>')
    assert not MODULE.needs_worker_html_mime_proxy("103-fix.html",ordinary), "unrelated game sources must keep their pinned jsDelivr URLs"
    pin="a"*40
    pet_url=MODULE.catalog_url("877.html",pin,pet)
    assert pet_url==f"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/Ultimate-Guy/cosmicgames2@{pin}/877.html", "MIME repair URL must preserve the full source SHA"
    assert MODULE.external_source_exclusion("Stockable/sites/gnmath.svg"), "external portal source must not be published as a standalone game"
    assert MODULE.external_source_exclusion("Stockable/sites/gnmath.svg").startswith("external multi-game portal")
    assert MODULE.external_source_exclusion("Stockable/sites/other.svg") is None, "exclusion must not apply to unrelated sources"
    old_fnaf_aliases=MODULE.aliases_for_row({"name":"FNAF","source_path":"UGS-Files/clFNAF.html"})
    assert MODULE.norm("Five Nights at Freddy's") in old_fnaf_aliases, "short legacy FNAF alias must match canonical title to prevent duplicates"
    assert MODULE.extract_name('<html><body><script src="https://cdn.jsdelivr.net/gh/st39/sdk@main/api.js"></script></body></html>',parse('<html><body><script src="https://cdn.jsdelivr.net/gh/st39/sdk@main/api.js"></script></body></html>'))[0] is None
    broken='<html><body><h1>This minecraft version is broken, use either 1.8 or 1.12 sorry</h1></body></html>'
    assert "broken placeholder" in MODULE.should_skip_runtime(broken,parse(broken))
    memory='<script>const x="StreamingAssets/aa/WebGL.zip"; const n="1986.64"; JSZip.loadAsync(blob); unzipAndStore(blob);</script>'
    assert "memory-risk" in MODULE.should_skip_runtime(memory,parse(memory))
    unknown='<html><body><h1>Welcome</h1><script>doSomething()</script></body></html>'
    assert MODULE.extract_name(unknown,parse(unknown))[0] is None
    one=parse('<base href="https://cdn.jsdelivr.net/gh/user/game@main/">')
    two=parse('<base href="https://cdn.jsdelivr.net/gh/user/game@aabbcc/">')
    assert MODULE.fingerprints(one)==MODULE.fingerprints(two), "dedupe fingerprints should ignore source ref"
    print("Cosmic Games 2 importer naming, CDN extraction, memory guard, and deduplication tests passed.")

if __name__=="__main__": main()
