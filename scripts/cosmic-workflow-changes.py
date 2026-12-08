#!/usr/bin/env python3
"""Route a push's changed paths to the merged workflow's optional writer jobs.

Input is a NUL-delimited git diff on stdin. Paths are compared exactly so file
names with spaces/newlines or unrelated workflow edits do not start extra syncs.
"""
import sys

WATCH = {
    'cosmicgames2': {'scripts/import-cosmicgames2.py', 'scripts/test-import-cosmicgames2.py'},
    'petezah': {'scripts/import-petezah-games.py', 'scripts/test-import-petezah-games.py'},
    'rivals': {'scripts/import-rivals.py'},
    'moderator': {'scripts/moderator-blocklist.json'},
}

def route(data):
    changed = {p.decode('utf-8', 'surrogateescape') for p in data.split(b'\0') if p}
    return {name: bool(changed & paths) for name, paths in WATCH.items()}

if __name__ == '__main__':
    for name, enabled in route(sys.stdin.buffer.read()).items():
        print(f'{name}={str(enabled).lower()}')
