import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The demo's own data, as a real partner would keep it in its database: its users (the
 * `externalUserId` it gives Predyx), the cursor of the last event handled, and the ids of
 * events already handled (webhooks and the event feed may both deliver the same event).
 * A JSON file is enough for a demo; writes go to a temp file and are renamed into place.
 */
export interface DemoUser {
  externalUserId: string;
  displayName: string;
  createdAt: string;
}

export interface HandledEvent {
  eventId: string;
  cursor: string;
  type: string;
  occurredAt: string;
  via: 'feed' | 'webhook' | 'stream';
  data: unknown;
}

interface Data {
  users: Record<string, DemoUser>;
  eventCursor: string;
  events: HandledEvent[];
  webhookRefused: number;
}

const MAX_EVENTS = 500;

export class DemoStore {
  private data: Data;
  private readonly file: string | null;
  private readonly seen = new Set<string>();

  /** `dir` null keeps everything in memory (tests, e2e). */
  constructor(dir: string | null) {
    this.file = dir ? join(dir, 'demo-data.json') : null;
    if (dir) mkdirSync(dir, { recursive: true });
    this.data = this.file && existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as Data) : { users: {}, eventCursor: '0', events: [], webhookRefused: 0 };
    for (const e of this.data.events) this.seen.add(e.eventId);
  }

  users(): DemoUser[] {
    return Object.values(this.data.users).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  user(id: string): DemoUser | null {
    return this.data.users[id] ?? null;
  }

  addUser(u: DemoUser): void {
    this.data.users[u.externalUserId] = u;
    this.save();
  }

  get eventCursor(): string {
    return this.data.eventCursor;
  }

  /** Records an event once; returns false when it was already handled (by id). */
  handle(e: HandledEvent): boolean {
    if (this.seen.has(e.eventId)) return false;
    this.seen.add(e.eventId);
    this.data.events.unshift(e);
    if (this.data.events.length > MAX_EVENTS) this.data.events.length = MAX_EVENTS;
    if (BigInt(e.cursor || '0') > BigInt(this.data.eventCursor || '0')) this.data.eventCursor = e.cursor;
    this.save();
    return true;
  }

  events(limit = 100): HandledEvent[] {
    return this.data.events.slice(0, limit);
  }

  refusedWebhook(): void {
    this.data.webhookRefused++;
    this.save();
  }

  get webhookRefused(): number {
    return this.data.webhookRefused;
  }

  private save(): void {
    if (!this.file) return;
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 1));
    renameSync(tmp, this.file);
  }
}
