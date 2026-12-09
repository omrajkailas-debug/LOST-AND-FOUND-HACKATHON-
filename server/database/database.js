import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, 'detective.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, college_id TEXT, department TEXT, phone TEXT,
 role TEXT NOT NULL DEFAULT 'Student', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS lost_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, item_name TEXT NOT NULL,
 category TEXT NOT NULL, description TEXT, image_path TEXT, date_lost TEXT, time_lost TEXT,
 location TEXT, color TEXT, brand TEXT, characteristics TEXT, notes TEXT,
 status TEXT DEFAULT 'Searching', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS found_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, item_name TEXT NOT NULL,
 category TEXT NOT NULL, description TEXT, image_path TEXT, date_found TEXT, time_found TEXT,
 location TEXT, color TEXT, brand TEXT, characteristics TEXT, notes TEXT,
 item_status TEXT DEFAULT 'In custody', status TEXT DEFAULT 'Available', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS image_analysis (
 id INTEGER PRIMARY KEY AUTOINCREMENT, report_type TEXT NOT NULL, report_id INTEGER NOT NULL,
 object_name TEXT, category TEXT, primary_color TEXT, secondary_color TEXT,
 visible_features TEXT, description TEXT, confidence REAL DEFAULT 0, raw_json TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ai_matches (
 id INTEGER PRIMARY KEY AUTOINCREMENT, lost_id INTEGER NOT NULL, found_id INTEGER NOT NULL,
 overall_score REAL NOT NULL, visual_score REAL, description_score REAL, location_score REAL,
 time_score REAL, attribute_score REAL, explanation TEXT, matching_features TEXT,
 conflicting_features TEXT, status TEXT DEFAULT 'Potential', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(lost_id) REFERENCES lost_items(id) ON DELETE CASCADE,
 FOREIGN KEY(found_id) REFERENCES found_items(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS verification_questions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL, question TEXT NOT NULL,
 private_answer TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(match_id) REFERENCES ai_matches(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS verification_answers (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL, question_id INTEGER NOT NULL,
 answer TEXT NOT NULL, similarity REAL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(match_id) REFERENCES ai_matches(id) ON DELETE CASCADE,
 FOREIGN KEY(question_id) REFERENCES verification_questions(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS notifications (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, title TEXT NOT NULL,
 message TEXT NOT NULL, type TEXT DEFAULT 'Match', related_match_id INTEGER,
 is_read INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS recovery_records (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL, claimant_id INTEGER NOT NULL,
 reference_number TEXT UNIQUE NOT NULL, collection_instructions TEXT,
 admin_id INTEGER, status TEXT DEFAULT 'Approved', recovered_at TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(match_id) REFERENCES ai_matches(id), FOREIGN KEY(claimant_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS agent_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER, report_type TEXT, report_id INTEGER,
 agent_name TEXT NOT NULL, status TEXT NOT NULL, input_summary TEXT, output_summary TEXT,
 progress INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_lost_category ON lost_items(category);
CREATE INDEX IF NOT EXISTS idx_found_category ON found_items(category);
CREATE INDEX IF NOT EXISTS idx_matches_score ON ai_matches(overall_score);
`);

