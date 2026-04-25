-- Optional unique login handle (case-insensitive). Auth still uses email;
-- app resolves username → email server-side for signInWithPassword.
alter table profiles add column if not exists login_username text;

create unique index if not exists profiles_login_username_lower_uidx
  on profiles (lower(login_username))
  where login_username is not null and btrim(login_username) <> '';
