-- Schema for Cloudflare D1 (SQLite) - Portal Auth & Mysave Token Store

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mysave_tokens (
  phone TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  agent_id TEXT DEFAULT NULL,
  updated_at INTEGER NOT NULL
);
