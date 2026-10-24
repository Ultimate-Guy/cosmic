#!/usr/bin/env python3
"""Regression tests for source provenance and rights-status honesty."""
import importlib.util,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("provenance_builder",ROOT/"scripts"/"build-catalog-provenance.py")
MODULE=importlib.util.module_from_spec(SPEC);assert SPEC and SPEC.loader;SPEC.loader.exec_module(MODULE)
def read(path):
    with path.open(encoding="utf-8") as handle:return json.load(handle)
def main():
    local=read(ROOT/"pages"/"lessons"/"games.json"); imported=read(ROOT/"pages"/"lessons"/"ugs-games.json"); index=read(ROOT/"pages"/"lessons"/"games-search-index.json"); data=read(ROOT/"catalog-provenance.json")
    records=data["records"]
    assert data["schemaVersion"]==1 and len(records)==data["catalogCount"]==len(local)+len(imported)
    assert [x["id"] for x in records]==[x["id"] for x in index["games"]]
    assert len({x["id"] for x in records})==len(records)
    assert data["summary"]["rightsUnknown"]==len(records)
    assert all(x["rights"]["status"]=="unknown" and x["rights"]["license"] is None and not x["rights"]["evidence"] for x in records)
    for entry in records:
        src=entry["source"]
        if src["url"] is not None: assert MODULE.safe_url(src["url"])
        assert src["revision_pinned"]==(src["revision_mode"]=="pinned")
    imported_rows=[x for x in records if x["origin"]=="imported-ugs"]
    if imported_rows: assert all(x["source"]["revision_mode"]=="mutable" and not x["source"]["revision_pinned"] for x in imported_rows)
    assert MODULE.revision_mode("a"*40)=="pinned" and MODULE.revision_mode("main")=="mutable" and MODULE.revision_mode(None)=="unknown"
    assert not MODULE.safe_url("javascript:alert(1)") and not MODULE.safe_url("https://user:password@example.com/x")
    assert MODULE.source_for("imported-ugs",{"path":"javascript:alert(1)"})["status"]=="invalid-source"
    print(f"Catalog provenance tests passed: {len(records)} rows; unknown rights and mutable references are explicit.")
if __name__=="__main__": main()
