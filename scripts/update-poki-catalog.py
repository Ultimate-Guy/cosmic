#!/usr/bin/env python3
"""Refresh the discovery snapshot from Poki's public English game sitemap.

This records page slugs only. It does not copy game files or assert that a
particular game can be proxied or played. Review the resulting diff.
"""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

URL='https://poki.com/en/sitemaps/games.xml'
OUTPUT=Path(__file__).resolve().parents[1]/'pages/lessons/poki-games.json'

def main():
    request=urllib.request.Request(URL,headers={'User-Agent':'Mozilla/5.0 Cosmic catalog update'})
    with urllib.request.urlopen(request,timeout=60) as response:
        xml=response.read(5_000_001)
    if len(xml)>5_000_000:raise ValueError('Sitemap unexpectedly large')
    root=ET.fromstring(xml)
    slugs=[]
    for node in root.iter():
        if not node.tag.endswith('}loc') or not node.text:continue
        url=urlsplit(node.text.strip())
        if url.scheme!='https' or url.netloc!='poki.com' or not url.path.startswith('/en/g/'):continue
        slug=url.path[len('/en/g/'):]
        if re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug) and not url.query and not url.fragment:slugs.append(slug)
    slugs=list(dict.fromkeys(slugs))
    if len(slugs)<100:raise ValueError('Sitemap has too few games; refusing to overwrite the catalog')
    OUTPUT.write_text(json.dumps({'source':URL,'slugs':slugs},separators=(',',':'))+'\n',encoding='utf-8')
    print('Recorded',len(slugs),'Poki game page slugs')
if __name__=='__main__':main()
