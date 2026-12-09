-- Soul Nine members app. Money is integer cents. Times are UTC ISO strings.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'member',
  email_verified_at TEXT,
  christian_consent_at TEXT,
  deletion_requested_at TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  last_sign_in_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  admin_verified_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  price_zar_cents INTEGER NOT NULL DEFAULT 0,
  usd_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'hidden',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_items (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  item_type TEXT NOT NULL,
  item_id TEXT,
  link_url TEXT,
  link_label TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  cover_file_id TEXT,
  landing_url TEXT,
  consent TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  UNIQUE (course_id, slug)
);

CREATE TABLE IF NOT EXISTS blocks (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'private',
  ready INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entitlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  source TEXT NOT NULL,
  purchase_id TEXT,
  granted_by TEXT,
  note TEXT,
  granted_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  attempts_allowed INTEGER NOT NULL DEFAULT 2,
  first_completed_at TEXT,
  retake_available_at TEXT
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  email TEXT NOT NULL,
  product_id TEXT NOT NULL,
  paystack_reference TEXT UNIQUE,
  list_price_zar_cents INTEGER NOT NULL,
  discount_zar_cents INTEGER NOT NULL DEFAULT 0,
  amount_zar_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'ZAR',
  status TEXT NOT NULL,
  code_ids TEXT NOT NULL DEFAULT '[]',
  discount_detail TEXT NOT NULL DEFAULT '[]',
  problem TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL,
  raw_verify TEXT
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  reference TEXT,
  received_at TEXT NOT NULL,
  processed_at TEXT,
  raw TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS test_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  entitlement_id TEXT NOT NULL,
  attempt_no INTEGER NOT NULL,
  kind TEXT NOT NULL,
  test_version TEXT NOT NULL,
  status TEXT NOT NULL,
  answers TEXT NOT NULL DEFAULT '{}',
  tiebreak_answers TEXT NOT NULL DEFAULT '[]',
  started_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE (entitlement_id, attempt_no)
);

CREATE TABLE IF NOT EXISTS test_results (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  core_type INTEGER NOT NULL,
  wing INTEGER NOT NULL,
  scores TEXT NOT NULL,
  clarity TEXT NOT NULL,
  tiebreak TEXT NOT NULL DEFAULT '[]',
  test_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS free_quiz_claims (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  code TEXT NOT NULL,
  claimed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  completed_at TEXT,
  video_seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  admin_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  value_percent INTEGER,
  value_zar_cents INTEGER,
  product_id TEXT,
  max_uses INTEGER,
  uses_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  buyer_user_id TEXT,
  slot_no INTEGER,
  issued_to_email_id TEXT,
  reward_rule_id TEXT,
  created_by TEXT,
  notes TEXT,
  batch_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS redemptions (
  id TEXT PRIMARY KEY,
  code_id TEXT NOT NULL,
  purchase_id TEXT,
  user_id TEXT,
  discount_zar_cents INTEGER NOT NULL,
  redeemed_at TEXT NOT NULL,
  UNIQUE (purchase_id, code_id)
);

CREATE TABLE IF NOT EXISTS reward_rules (
  id TEXT PRIMARY KEY,
  reward_key TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  discount_value INTEGER NOT NULL,
  gift_slots INTEGER NOT NULL DEFAULT 5,
  validity_days INTEGER NOT NULL DEFAULT 30,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS email_contacts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  source TEXT NOT NULL,
  purpose_note TEXT NOT NULL,
  news_opt_in INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_log (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  provider_id TEXT,
  error TEXT
);

CREATE TABLE IF NOT EXISTS download_tokens (
  token_hash TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_purchases_email ON purchases(email);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(status);
CREATE INDEX IF NOT EXISTS idx_entitlements_user ON entitlements(user_id);
CREATE INDEX IF NOT EXISTS idx_codes_buyer ON codes(buyer_user_id, slot_no);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON test_attempts(user_id, status);
CREATE INDEX IF NOT EXISTS idx_results_user ON test_results(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_blocks_lesson ON blocks(lesson_id, position);
CREATE INDEX IF NOT EXISTS idx_lessons_course ON lessons(course_id, position);
