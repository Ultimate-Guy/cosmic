import json
import sqlite3
import sys

spec = json.load(sys.stdin)
db = sqlite3.connect(':memory:')
for table, keys in spec['tables'].items():
    fields = ', '.join('"' + key + '" TEXT NOT NULL' for key in keys)
    primary = ', '.join('"' + key + '"' for key in keys)
    db.execute('CREATE TABLE "' + table + '" (' + fields + ', sample TEXT, PRIMARY KEY(' + primary + '))')
for query, args in spec['statements']:
    db.execute(query, args)
db.commit()
for table, keys in spec['tables'].items():
    cols = ','.join('"' + key + '"' for key in keys)
    vals = [key + '-value' for key in keys]
    db.execute('INSERT INTO "' + table + '" (' + cols + ', sample) VALUES (' + ','.join('?' for _ in keys) + ", 'x')", vals)
    db.execute('UPDATE "' + table + '" SET sample=?', ('y',))
    db.execute('DELETE FROM "' + table + '"')
rows = db.execute('SELECT table_name,record_key FROM cosmic_cloud_backup_outbox ORDER BY seq').fetchall()
assert len(rows) == 3 * len(spec['tables'])
for table, key in rows:
    assert len(json.loads(key)) == len(spec['tables'][table])
db.commit()
before = len(rows)
db.execute('BEGIN')
db.execute("INSERT INTO profiles(username,sample) VALUES('rolled-back','x')")
db.rollback()
assert db.execute('SELECT COUNT(*) FROM cosmic_cloud_backup_outbox').fetchone()[0] == before
# Changing a primary key produces a tombstone for the old key and an update for the new.
db.execute("INSERT INTO profiles(username,sample) VALUES('old','x')")
db.execute("UPDATE profiles SET username='new' WHERE username='old'")
keys = [json.loads(row[0])[0] for row in db.execute("SELECT record_key FROM cosmic_cloud_backup_outbox WHERE table_name='profiles' ORDER BY seq").fetchall()[-3:]]
assert keys.count('old') == 2 and keys.count('new') == 1
print('Cloud backup SQLite trigger tests passed')
