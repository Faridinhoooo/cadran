import "server-only";
import { DatabaseSync } from "node:sqlite";
import { adminEnabled } from "./admin";

function counters() {
  if (!adminEnabled()) throw new Error("Statistiques locales uniquement");
  const db = new DatabaseSync(".next/pickjust-local.sqlite");
  db.exec("CREATE TABLE IF NOT EXISTS totals (kind TEXT, label TEXT, n INTEGER, PRIMARY KEY(kind,label))");
  return db;
}

export function increment(rows: [string, string, number][]) {
  const db = counters();
  try {
    db.exec("BEGIN");
    const add = db.prepare("INSERT INTO totals VALUES(?,?,?) ON CONFLICT(kind,label) DO UPDATE SET n=n+excluded.n");
    for (const row of rows) add.run(...row);
    db.exec("COMMIT");
  } finally { db.close(); }
}

export function readStats() {
  const db = counters();
  try {
    return db.prepare("SELECT kind,label,n FROM totals ORDER BY n DESC,label").all() as { kind: string; label: string; n: number }[];
  } finally { db.close(); }
}
