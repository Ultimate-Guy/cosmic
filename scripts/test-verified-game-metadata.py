#!/usr/bin/env python3
"""Regression tests for evidence-first game metadata."""
import importlib.util,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("metadata_builder",ROOT/"scripts"/"build-verified-game-metadata.py")
MODULE=importlib.util.module_from_spec(SPEC);assert SPEC and SPEC.loader;SPEC.loader.exec_module(MODULE)
def read(path):
    with path.open(encoding="utf-8") as handle:return json.load(handle)
def main():
    index=read(ROOT/"pages"/"lessons"/"games-search-index.json");local=read(ROOT/"pages"/"lessons"/"games.json");imported=read(ROOT/"pages"/"lessons"/"ugs-games.json");data=read(ROOT/"verified-game-metadata.json")
    assert data["schemaVersion"]==1 and data["batchSize"]==100==len(data["records"])
    assert not data["selection"]["ranked_by_frequency"] and not data["selection"]["play_frequency_available"]
    assert [x["id"] for x in data["records"]]==[x["id"] for x in index["games"][:100]]
    source=[("pages/lessons/games.json",x) for x in local]+[("pages/lessons/ugs-games.json",x) for x in imported]
    for i,row in enumerate(data["records"]):
        path,src=source[i]
        assert row["catalog_fields"]["name"]["value"]==str(src.get("name") or "Untitled Game")
        assert row["catalog_fields"]["name"]["evidence"][0]["source"]==path
        assert row["frequency_rank"] is None and row["overall_verification_status"]=="unverified" and row["confidence"]==0
        for field in MODULE.FIELDS:
            value=row["metadata"][field]
            assert value["value"] is None and value["verification_status"]=="unknown" and value["confidence"]==0 and value["evidence"]==[]
    print("Verified metadata tests passed for 100 records; no details were guessed.")
if __name__=="__main__":main()
