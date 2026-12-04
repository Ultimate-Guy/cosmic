import json
import sqlite3
import sys

statements = json.load(sys.stdin)
db = sqlite3.connect(':memory:')
db.executescript('''
CREATE TABLE cosmic_mail_accounts (address TEXT PRIMARY KEY, mailbox_secret_hash TEXT, display_name TEXT, owner_username TEXT, created_at INTEGER, last_seen_at INTEGER);
CREATE TABLE cosmic_mail_messages (id TEXT PRIMARY KEY, owner_address TEXT, text_body TEXT, is_read INTEGER);
''')
for query, args in statements:
    db.execute(query, args)
db.commit()

def outbox():
    return db.execute('SELECT kind,record_key FROM cosmic_mail_backup_outbox ORDER BY seq').fetchall()

db.execute("INSERT INTO cosmic_mail_accounts VALUES ('a@example.com','hash','Alice','',1,1)")
assert outbox() == [('account','a@example.com')]
db.execute("UPDATE cosmic_mail_accounts SET last_seen_at=2 WHERE address='a@example.com'")
assert len(outbox()) == 1, 'last-seen updates should not create backup traffic'
db.execute("UPDATE cosmic_mail_accounts SET display_name='A' WHERE address='a@example.com'")
db.execute("INSERT INTO cosmic_mail_messages VALUES ('m1','a@example.com','hello',0)")
db.execute("UPDATE cosmic_mail_messages SET is_read=1 WHERE id='m1'")
db.execute("DELETE FROM cosmic_mail_messages WHERE id='m1'")
assert outbox() == [('account','a@example.com'),('account','a@example.com'),('message','m1'),('message','m1'),('message','m1')]
db.commit()
db.execute('BEGIN')
db.execute("DELETE FROM cosmic_mail_accounts WHERE address='a@example.com'")
assert len(outbox()) == 6
db.rollback()
assert len(outbox()) == 5, 'rolled-back mail mutations must not leave outbox entries'
assert db.execute('SELECT COUNT(*) FROM cosmic_mail_accounts').fetchone()[0] == 1
print('SQLite Mail outbox triggers passed')
