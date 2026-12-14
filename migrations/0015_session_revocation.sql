-- Invalidate sessions atomically with changes to account credentials or permissions.
CREATE TRIGGER revoke_sessions_on_account_change
AFTER UPDATE OF active,password_hash,salt,totp_secret,global_admin,financial_access,email ON users
WHEN OLD.active IS NOT NEW.active OR OLD.password_hash IS NOT NEW.password_hash
 OR OLD.salt IS NOT NEW.salt OR OLD.totp_secret IS NOT NEW.totp_secret
 OR OLD.global_admin IS NOT NEW.global_admin OR OLD.financial_access IS NOT NEW.financial_access
 OR OLD.email IS NOT NEW.email
BEGIN
 DELETE FROM sessions WHERE user_id=NEW.id;
END;
CREATE TRIGGER revoke_sessions_before_membership_delete
BEFORE DELETE ON memberships
BEGIN
 DELETE FROM sessions WHERE user_id=OLD.user_id AND office_id=OLD.office_id;
END;
CREATE TRIGGER revoke_sessions_on_membership_role
AFTER UPDATE OF role ON memberships WHEN OLD.role IS NOT NEW.role
BEGIN
 DELETE FROM sessions WHERE user_id=OLD.user_id AND office_id=OLD.office_id;
END;
