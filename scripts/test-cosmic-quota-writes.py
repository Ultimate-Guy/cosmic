#!/usr/bin/env python3
"""Exercise the actual throttled SQLite UPSERTs used by the account gate."""
import pathlib
import re
import sqlite3

source = pathlib.Path('worker.js').read_text(encoding='utf-8')
db = sqlite3.connect(':memory:')
for table, key in [('cosmic_chat_device_sessions', 'device_key'), ('cosmic_chat_visitor_sessions', 'visitor_key')]:
    db.execute(f'CREATE TABLE {table} (username TEXT, {key} TEXT, last_seen_at INTEGER NOT NULL, PRIMARY KEY(username,{key}))')
    match = re.search(r"'(" + re.escape('INSERT INTO ' + table) + r"\(username," + key + r",last_seen_at\).*?)'", source)
    assert match, f'{table} SQL not found'
    sql = match.group(1)
    assert 'WHERE ' + table + '.last_seen_at <= excluded.last_seen_at - 300000' in sql
    def insert(user, device, at):
        before = db.total_changes
        db.execute(sql, (user, device, at))
        return db.total_changes - before
    assert insert('alice', 'first', 1_000_000) == 1  # first use recorded immediately
    assert insert('alice', 'first', 1_299_999) == 0  # repeated requests do not write
    assert insert('alice', 'second', 1_299_999) == 1  # a new identity is never delayed
    assert insert('bob', 'first', 1_299_999) == 1     # different account is distinct
    assert insert('alice', 'first', 1_300_000) == 1  # activity refreshed after five minutes
    assert db.execute(f'SELECT last_seen_at FROM {table} WHERE username=? AND {key}=?', ('alice', 'first')).fetchone()[0] == 1_300_000
print('Cosmic quota write tests passed: new identities and five-minute activity refresh.')
