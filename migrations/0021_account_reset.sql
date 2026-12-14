ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN (0,1));
-- Audited administrative recovery, limited to non-global-admin accounts.
CREATE TABLE account_recovery_audit(
 id INTEGER PRIMARY KEY AUTOINCREMENT,actor_id TEXT NOT NULL REFERENCES users(id),
 target_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL
);
CREATE TABLE account_reset_requests(
 id TEXT PRIMARY KEY,actor_id TEXT NOT NULL REFERENCES users(id),target_id TEXT NOT NULL REFERENCES users(id),
 password_hash TEXT NOT NULL,salt TEXT NOT NULL,created_at INTEGER NOT NULL
);
CREATE TRIGGER apply_account_reset AFTER INSERT ON account_reset_requests
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.actor_id AND active=1 AND global_admin=1 AND totp_secret IS NOT NULL)
 OR NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.target_id AND global_admin=0 AND active=1)
 THEN RAISE(ABORT,'reset not authorized') END;
 UPDATE users SET must_change_password=1,password_hash=NEW.password_hash,salt=NEW.salt,totp_secret=NULL,totp_pending=NULL,totp_pending_until=NULL,totp_last=-1,recovery_hashes='[]' WHERE id=NEW.target_id;
 DELETE FROM sessions WHERE user_id=NEW.target_id;
 INSERT INTO account_recovery_audit(actor_id,target_id,created_at) VALUES(NEW.actor_id,NEW.target_id,NEW.created_at);
 INSERT INTO account_audit(user_id,event,created_at) VALUES(NEW.target_id,'admin_reset',NEW.created_at),(NEW.actor_id,'admin_reset_performed',NEW.created_at);
 DELETE FROM account_reset_requests WHERE id=NEW.id;
END;
