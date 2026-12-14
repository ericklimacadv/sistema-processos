-- Browser trust grants are opaque, hashed, finite and bound to one account.
CREATE TABLE trusted_devices(
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 agent_hash TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX trusted_devices_user ON trusted_devices(user_id,expires_at);
CREATE TRIGGER revoke_trust_on_account_change
AFTER UPDATE OF active,password_hash,salt,totp_secret,global_admin,financial_access,email,must_change_password,recovery_hashes ON users
WHEN OLD.active IS NOT NEW.active OR OLD.password_hash IS NOT NEW.password_hash
 OR OLD.salt IS NOT NEW.salt OR OLD.totp_secret IS NOT NEW.totp_secret
 OR OLD.global_admin IS NOT NEW.global_admin OR OLD.financial_access IS NOT NEW.financial_access
 OR OLD.email IS NOT NEW.email OR OLD.must_change_password IS NOT NEW.must_change_password
 OR OLD.recovery_hashes IS NOT NEW.recovery_hashes
BEGIN
 DELETE FROM trusted_devices WHERE user_id=NEW.id;
END;
CREATE TRIGGER revoke_trust_on_membership_delete
AFTER DELETE ON memberships
BEGIN
 DELETE FROM trusted_devices WHERE user_id=OLD.user_id;
END;
CREATE TRIGGER revoke_trust_on_membership_role
AFTER UPDATE OF role ON memberships WHEN OLD.role IS NOT NEW.role
BEGIN
 DELETE FROM trusted_devices WHERE user_id=OLD.user_id;
END;
