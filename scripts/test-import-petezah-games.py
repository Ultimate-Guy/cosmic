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
    (game/"game.swf").write_bytes(payload)
def main():
    sha="a"*40
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp);source=root/"source";source.mkdir()
        write_game(source,"new-puzzle","New Puzzle")
        write_game(source,"existing-copy","Already In Cosmic")
        write_game(source,"payload-one","Payload One",b"same payload"*7000)
        write_game(source,"payload-two","Payload Two",b"same payload"*7000)
        (source/"empty-title").mkdir();(source/"empty-title"/"index.html").write_text("<html><body>loading</body></html>",encoding="utf-8")
        local=[{"name":"Already In Cosmic","path":"pages/lessons/Already In Cosmic/index.html"}]
        previous=[{"name":"Existing Imported","source":"UGS2","source_path":"cosmicgames2/existing.html"}]
        merged,report=MODULE.build(source,sha,local,previous)
        names=[x["name"] for x in merged]
        assert "New Puzzle" in names and "Existing Imported" in names
        assert "Already In Cosmic" not in names
        assert local == [{"name": "Already In Cosmic", "path": "pages/lessons/Already In Cosmic/index.html"}]
        assert sum(x.get("source")=="PeteZahGames" for x in merged)==2
        assert report["duplicatesSkipped"]==2 and report["unresolvedTitles"]==1
        assert all(x["revision"]==sha and "@"+sha+"/" in x["path"] for x in merged if x.get("source")=="PeteZahGames")
        try:MODULE.build(source,"main",local,previous)
        except ValueError:pass
        else:raise AssertionError("mutable source refs must be rejected")
    print("PeteZah importer tests passed: SHA pinning, name/path deduplication, payload fingerprints, unresolved-title reporting, and preservation of local and prior imported catalogs.")
if __name__=="__main__":main()
