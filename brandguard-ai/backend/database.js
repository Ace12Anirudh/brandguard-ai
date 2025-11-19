import sqlite3 from "sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, "db.sqlite");

sqlite3.verbose();
export const db = new sqlite3.Database(dbPath);

// Initialize tables
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS audits (
      id TEXT PRIMARY KEY,
      url TEXT,
      status TEXT,
      score INTEGER,
      results TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

export function insertAudit({ id, url, status }) {
  return new Promise((resolve, reject) => {
    const stmt = db.prepare(
      "INSERT INTO audits (id, url, status) VALUES (?, ?, ?)"
    );
    stmt.run(id, url, status, function (err) {
      if (err) return reject(err);
      resolve();
    });
  });
}

export function getAudit(id) {
  return new Promise((resolve, reject) => {
    db.get("SELECT * FROM audits WHERE id = ?", [id], (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

export function updateAuditResults({ id, status, score, results }) {
  return new Promise((resolve, reject) => {
    const stmt = db.prepare(
      "UPDATE audits SET status = ?, score = ?, results = ? WHERE id = ?"
    );
    stmt.run(status, score, JSON.stringify(results), id, function (err) {
      if (err) return reject(err);
      resolve();
    });
  });
}


