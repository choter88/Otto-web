BEGIN;
ALTER TABLE portal_users
  ADD COLUMN IF NOT EXISTS first_name varchar(100),
  ADD COLUMN IF NOT EXISTS last_name varchar(100);
COMMIT;
