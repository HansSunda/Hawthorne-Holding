-- Phase 2: User-scoped UI language and display preferences
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'id')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
