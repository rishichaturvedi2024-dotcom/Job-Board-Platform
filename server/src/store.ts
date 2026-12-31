import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const STATUSES = ['applied', 'reviewed', 'shortlisted', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

export type NewApplication = { jobId: string; name: string; email: string; resume: string; coverLetter: string };

/**
 * Applications and saved jobs. Every query is limited to one owner, so a visitor
 * can never read or change another visitor's data.
 */
export class Store {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS applications (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, jobId TEXT NOT NULL, applicantName TEXT NOT NULL,
        applicantEmail TEXT NOT NULL, resume TEXT NOT NULL, coverLetter TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'applied', submittedAt TEXT NOT NULL,
        UNIQUE (owner, jobId, applicantEmail)
      );
      CREATE TABLE IF NOT EXISTS savedJobs (
        owner TEXT NOT NULL, jobId TEXT NOT NULL, savedAt TEXT NOT NULL, PRIMARY KEY (owner, jobId)
      );
    `);
  }

  /** Returns the new id, or null if this person already applied for the job. */
  apply(owner: string, a: NewApplication): string | null {
    const id = randomUUID();
    const { changes } = this.db
      .prepare('INSERT OR IGNORE INTO applications VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, owner, a.jobId, a.name, a.email, a.resume, a.coverLetter, 'applied', new Date().toISOString());
    return changes ? id : null;
  }

  applications(owner: string) {
    return this.db
      .prepare(
        'SELECT id, jobId, applicantName, applicantEmail, resume, coverLetter, status, submittedAt FROM applications WHERE owner = ? ORDER BY submittedAt',
      )
      .all(owner);
  }

  setStatus(owner: string, id: string, status: Status): boolean {
    return this.db.prepare('UPDATE applications SET status = ? WHERE owner = ? AND id = ?').run(status, owner, id).changes === 1;
  }

  withdraw(owner: string, id: string): boolean {
    return this.db.prepare('DELETE FROM applications WHERE owner = ? AND id = ?').run(owner, id).changes === 1;
  }

  save(owner: string, jobId: string): void {
    this.db.prepare('INSERT OR IGNORE INTO savedJobs VALUES (?, ?, ?)').run(owner, jobId, new Date().toISOString());
  }

  saved(owner: string) {
    return this.db.prepare('SELECT jobId, savedAt FROM savedJobs WHERE owner = ? ORDER BY savedAt').all(owner);
  }

  unsave(owner: string, jobId: string): void {
    this.db.prepare('DELETE FROM savedJobs WHERE owner = ? AND jobId = ?').run(owner, jobId);
  }
}
