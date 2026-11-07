#!/usr/bin/env python3
"""Regression tests for the pinned PeteZah Games importer."""
import importlib.util, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("petezah_importer",ROOT/"scripts"/"import-petezah-games.py")
MODULE=importlib.util.module_from_spec(SPEC);assert SPEC and SPEC.loader;SPEC.loader.exec_module(MODULE)
def write_game(root,folder,title,payload=b"unique game payload"*6000):
    game=root/folder;game.mkdir(parents=True)
    (game/"index.html").write_text(f"<!doctype html><title>{title}</title><body><canvas id='game'></canvas><script src='game.js'></script></body>",encoding="utf-8")
    (game/"game.js").write_text("window.cosmicTestGameLoaded=true;",encoding="utf-8")
    (game/"game.swf").write_bytes(payload)
def main():
    sha="a"*40
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp);source=root/"source";source.mkdir()
        write_game(source,"new-puzzle","New Puzzle")
        write_game(source,"existing-copy","Already In Cosmic")
        write_game(source,"payload-one","Payload One",b"same payload"*7000)
        write_game(source,"payload-two","Payload Two",b"same payload"*7000)
        # Root-relative assets resolve against cdn.jsdelivr.net itself, not the
        # pinned package path. They must never be published as playable entries.
        (source/"root-loader.js").write_text("window.rootLoader=true;",encoding="utf-8")
        root_relative=source/"root-relative";root_relative.mkdir()
        (root_relative/"index.html").write_text("<title>Root Relative Puzzle</title><script src='/root-loader.js'></script><canvas></canvas>",encoding="utf-8")
        missing=source/"missing-loader";missing.mkdir()
        (missing/"index.html").write_text("<title>Missing Loader Puzzle</title><script src='missing.js'></script><canvas></canvas>",encoding="utf-8")
        optional=source/"optional-art";optional.mkdir()
        (optional/"index.html").write_text("<title>Optional Art Puzzle</title><script src='game.js'></script><img src='missing-cover.png'><canvas></canvas>",encoding="utf-8")
        (optional/"game.js").write_text("window.cosmicTestGameLoaded=true;",encoding="utf-8")
        dynamic=source/"unity-payload";dynamic.mkdir()
        (dynamic/"index.html").write_text("<title>Unity Puzzle</title><script>UnityLoader.instantiate('gameContainer','Build/game.json');</script><canvas></canvas>",encoding="utf-8")
        (source/"game").mkdir();(source/"game"/"index.html").write_text("<html><body>loading</body></html>",encoding="utf-8")
        local=[{"name":"Already In Cosmic","path":"pages/lessons/Already In Cosmic/index.html"}]
        previous=[{"name":"Existing Imported","source":"UGS2","source_path":"cosmicgames2/existing.html"}]
        merged,report=MODULE.build(source,sha,local,previous)
        names=[x["name"] for x in merged]
        assert "New Puzzle" in names and "Existing Imported" in names
        assert "Already In Cosmic" not in names
        assert local == [{"name": "Already In Cosmic", "path": "pages/lessons/Already In Cosmic/index.html"}]
        assert sum(x.get("source")=="PeteZahGames" for x in merged)==3
        assert report["duplicatesSkipped"]==2 and report["unresolvedTitles"]==1
        imported={x["name"]:x for x in merged if x.get("source")=="PeteZahGames"}
        assert imported["New Puzzle"]["path"]==f"/ugs-cdn/gh/{MODULE.REPO}@{sha}/new-puzzle/index.html"
        assert MODULE.game_entry_url("folder with spaces/index.html",sha)==f"/ugs-cdn/gh/{MODULE.REPO}@{sha}/folder%20with%20spaces/index.html"
        assert "Optional Art Puzzle" in imported and imported["Optional Art Puzzle"]["asset_warnings"]==["optional-art/missing-cover.png"]
        assert "Root Relative Puzzle" not in names and "Missing Loader Puzzle" not in names and "Unity Puzzle" not in names
        assert report["missingRequiredAssetPackages"]==3
        assert all(x["dependency_validation"]=="static-entry-assets-pass" for x in imported.values())
        assert all(x["revision"]==sha and "@"+sha+"/" in x["path"] for x in merged if x.get("source")=="PeteZahGames")
        missing_refs,optional_refs=MODULE.audit_entry_dependencies(source,source/"root-relative","<script src='/root-loader.js'></script>")
        assert missing_refs==["root-relative:/root-loader.js"] and optional_refs==[]
        try:MODULE.build(source,"main",local,previous)
        except ValueError:pass
        else:raise AssertionError("mutable source refs must be rejected")
    worker=(ROOT/"worker.js").read_text(encoding="utf-8")
    assert "if (url.pathname.startsWith('/ugs-cdn/'))" in worker, "pinned CDN proxy route must be available to imported entries"
    assert "function looksLikeHtmlDocument(content)" in worker and "looksLikeHtmlDocument(htmlBody)" in worker, "the proxy must reject non-HTML bodies for HTML entry URLs"
    assert "headers.set('Content-Type', 'text/html; charset=UTF-8')" in worker, "the proxy must return HTML with a browser-usable MIME type"
    print("PeteZah importer tests passed: immutable Worker-proxied entry URLs, SHA pinning, asset checks, source filtering, deduplication, and preservation of local and prior catalogs.")
if __name__=="__main__":main()
