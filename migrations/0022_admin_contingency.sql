-- Infrastructure-only recovery; never exposed through an HTTP route.
CREATE TABLE admin_contingency_audit(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 target_id TEXT NOT NULL REFERENCES users(id),
 incident TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL
);
CREATE TABLE admin_contingency_requests(
 target_id TEXT NOT NULL REFERENCES users(id),
 incident TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 salt TEXT NOT NULL
);
CREATE TRIGGER apply_admin_contingency AFTER INSERT ON admin_contingency_requests
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.target_id AND global_admin=1 AND active=1)
 OR length(NEW.incident)<8 OR length(NEW.password_hash)<>67 OR substr(NEW.password_hash,1,3)<>'v2:'
 OR length(NEW.salt)<>32 THEN RAISE(ABORT,'invalid contingency request') END;
 INSERT INTO admin_contingency_audit(target_id,incident,created_at)
 VALUES(NEW.target_id,NEW.incident,unixepoch()*1000);
 UPDATE users SET must_change_password=1,password_hash=NEW.password_hash,salt=NEW.salt,
 totp_secret=NULL,totp_pending=NULL,totp_pending_until=NULL,totp_last=-1,recovery_hashes='[]' WHERE id=NEW.target_id;
 DELETE FROM sessions WHERE user_id=NEW.target_id;
 INSERT INTO account_audit(user_id,event,created_at) VALUES(NEW.target_id,'admin_contingency',unixepoch()*1000);
 DELETE FROM admin_contingency_requests WHERE rowid=NEW.rowid;
END;
