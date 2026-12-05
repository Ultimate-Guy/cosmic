#!/usr/bin/env python3
"""Regression checks for URL resolution in local game-file validation."""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory

path = Path(__file__).resolve().parent / 'validate-games.py'
spec = importlib.util.spec_from_file_location('validate_games', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def checks(game_file, html):
    parser = module.PageParser()
    parser.feed(html)
    issues = []
    module.check_local_resources('Test', game_file, parser, issues)
    return issues

with TemporaryDirectory(dir=module.ROOT) as tmp:
    folder = Path(tmp)
    game = folder / 'index.html'
    game.write_text('')
    (folder / 'assets').mkdir()
    (folder / 'assets' / 'present.js').write_text('// test')
    assert not checks(game, '<base href="assets/"><script src="present.js"></script>')
    assert any(i['level'] == 'error' for i in checks(game, '<base href="assets/"><script src="missing.js"></script>'))
    assert not checks(game, '<base href="https://example.test/assets/"><script src="missing.js"></script>')
    ref = '<base href="/ugs-cdn/gh/owner/repo@' + 'a' * 40 + '/game/"><script src="game.js"></script>'
    issues = checks(game, ref)
    assert len(issues) == 1 and issues[0]['level'] == 'info' and 'requires live verification' in issues[0]['message']
    # Do not turn unrelated root paths into unchecked proxy resources.
    issues = checks(game, '<base href="/ugs-cdn/gh/owner/repo@main/"><script src="missing.js"></script>')
    assert any(i['level'] == 'error' for i in issues)
    issues = checks(game, ref + '<script src="/missing-root.js"></script>')
    assert any(i['level'] == 'error' and 'missing-root.js' in i['message'] for i in issues)
print('Game validation base URL resolution tests passed.')
