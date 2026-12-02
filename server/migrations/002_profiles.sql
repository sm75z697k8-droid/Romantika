CREATE TABLE IF NOT EXISTS profiles (
 user_id TEXT PRIMARY KEY NOT NULL REFERENCES auth_allowed_users(subject),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 60),
 locale TEXT NOT NULL CHECK(locale IN ('en','ms')),
 onboarding_step INTEGER NOT NULL DEFAULT 1 CHECK(onboarding_step BETWEEN 1 AND 3),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
