#!/usr/bin/env python3
"""Embed the canonical Updates archive in the staged Command Center HTML."""
from pathlib import Path
import re
import sys

site = Path(sys.argv[1])
archive = (site / 'pages/lessons/updates.html').read_text(encoding='utf-8')
feeds = re.findall(r'<section\b[^>]*\bid="cosmic-update-feed"[^>]*>(.*?)</section>', archive, re.S)
if len(feeds) != 1 or not re.search(r'<article\b[^>]*\bclass="update"', feeds[0]):
    raise SystemExit('The Updates archive must contain one nonempty cosmic-update-feed section')

index = site / 'index.html'
html = index.read_text(encoding='utf-8')
template = '<template id="cosmic-command-center-updates">'
placeholder = template + '</template>'
if html.count(placeholder) != 1:
    raise SystemExit('Expected one empty Command Center updates template')
index.write_text(html.replace(placeholder, template + feeds[0] + '</template>', 1), encoding='utf-8')
