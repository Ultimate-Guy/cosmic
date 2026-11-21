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
    # Imported records may be GitHub-tree URLs, mutable CDN references, or
    # sources whose revision cannot safely be inferred. Validate each record's
    # classification rather than assuming every imported URL is a branch URL.
    for item in imported_rows:
        source=item["source"]
        assert source["revision_pinned"]==(source["revision_mode"]=="pinned")
        if source["revision_mode"]=="pinned":
            assert isinstance(source["revision"],str) and len(source["revision"])==40
        elif source["revision_mode"]=="mutable":
            assert isinstance(source["reference"],str) and source["reference"]
            assert source["revision"] is None
        else:
            assert source["revision"] is None
    assert MODULE.revision_mode("a"*40)=="pinned" and MODULE.revision_mode("main")=="mutable" and MODULE.revision_mode(None)=="unknown"
    proxy=MODULE.source_for("imported-ugs",{"path":"/ugs-cdn/gh/Ultimate-Guy/Games-lib@"+"a"*40+"/new-puzzle/index.html"})
    assert proxy["status"]=="recorded" and proxy["repository"]=="Ultimate-Guy/Games-lib"
    assert proxy["revision"]=="a"*40 and proxy["revision_pinned"] and proxy["revision_mode"]=="pinned"
    assert proxy["url"]=="https://cdn.jsdelivr.net/gh/Ultimate-Guy/Games-lib@"+"a"*40+"/new-puzzle/index.html"
    rivals=MODULE.source_for("imported-ugs",{"path":"/ugs-cdn/gh/Ultimate-Guy/rivals@"+"b"*40+"/Rivals/index.html"})
    assert rivals["status"]=="recorded" and rivals["repository"]=="Ultimate-Guy/rivals"
    assert rivals["revision"]=="b"*40 and rivals["revision_pinned"]
    assert rivals["url"]=="https://github.com/Ultimate-Guy/rivals/blob/"+"b"*40+"/Rivals/index.html", "private Rivals provenance must use the authenticated GitHub source"
    rivals_url=MODULE.source_for("imported-ugs",{"path":"https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/Ultimate-Guy/rivals@"+"b"*40+"/Rivals/index.html"})
    assert rivals_url["repository"]=="Ultimate-Guy/rivals" and rivals_url["revision_pinned"], "the full Worker URL must resolve to the pinned Rivals source"
    assert rivals_url["url"]=="https://github.com/Ultimate-Guy/rivals/blob/"+"b"*40+"/Rivals/index.html"
    assert not MODULE.safe_url("javascript:alert(1)") and not MODULE.safe_url("https://user:password@example.com/x")
    assert MODULE.source_for("imported-ugs",{"path":"javascript:alert(1)"})["status"]=="invalid-source"
    print(f"Catalog provenance tests passed: {len(records)} rows; unknown rights and mutable references are explicit.")
if __name__=="__main__": main()
