"""Fingerprint deployed local game folders, including asset-only releases."""
import hashlib
import json
from pathlib import Path
import sys

site = Path(sys.argv[1])
revisions = {}
for folder in sorted((site / 'pages/lessons').iterdir()):
    if not folder.is_dir() or not any(folder.rglob('*.html')):
        continue
    digest = hashlib.sha256()
    for file in sorted(folder.rglob('*')):
        if file.is_file():
            digest.update(file.relative_to(folder).as_posix().encode() + b'\0')
            with file.open('rb') as stream:
                digest.update(hashlib.file_digest(stream, 'sha256').digest())
    revisions[folder.name] = digest.hexdigest()
(site / 'offline-pack-revisions.json').write_text(json.dumps(revisions, separators=(',', ':')) + '\n')
