import { openEventStream, verifyWebhook, WebhookVerificationError, type EventStream, type PartnerEvent, type PredyxClient } from '@predyxcom/partner-sdk';
import type { DemoStore, HandledEvent } from './store.ts';

/**
 * How a partner keeps up with what happens on Predyx. Three ways in, one place out:
 *   - the event feed (`/v1/events`, read on from the stored cursor) is the source of truth;
 *   - webhooks push the same events (verified, then handled);
 *   - the live stream (optional) brings them within a second.
 * Each event is handled once, by id, whichever way arrives first.
 */
export class EventSync {
  private readonly client: PredyxClient;
  private readonly store: DemoStore;
  private timer: NodeJS.Timeout | null = null;
  private stream: EventStream | null = null;
  private polling = false;
  lastError: string | null = null;
  private readonly listeners = new Set<(e: PartnerEvent) => void>();

  constructor(client: PredyxClient, store: DemoStore) {
    this.client = client;
    this.store = store;
  }

  /** Called once for every newly handled event (e.g. to pass it on to the browser). */
  onEvent(fn: (e: PartnerEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Reads every event after the stored cursor. Returns how many were new. */
  async poll(): Promise<number> {
    if (this.polling) return 0;
    this.polling = true;
    let n = 0;
    try {
      for await (const e of this.client.events.iterate({ after: this.store.eventCursor })) {
        if (this.record(e, 'feed')) n++;
      }
      this.lastError = null;
    } catch (err) {
      this.lastError = (err as Error).message;
    } finally {
      this.polling = false;
    }
    return n;
  }

  start(pollMs: number): void {
    if (pollMs > 0) this.timer = setInterval(() => void this.poll(), pollMs);
    void this.poll();
  }

  /** Live stream over the bridge (`/v1/events/stream/`); needs socket.io-client. */
  async startLive(keyId: string, privateKey: string, baseUrl: string): Promise<void> {
    const { io } = await import('socket.io-client');
    this.stream = openEventStream({
      client: this.client,
      keyId,
      privateKey,
      baseUrl,
      io: io as never,
      after: this.store.eventCursor,
      onEvent: (e) => void this.record(e, 'stream'),
      onError: (err) => (this.lastError = (err as Error).message),
    });
  }

  /**
   * Webhook receiver body: verify on the raw bytes, then handle. Answer 2xx only after the event
   * is stored, so Predyx retries anything not handled.
   */
  webhook(rawBody: Buffer, signature: string | undefined, publicKeyPem: string): { status: number; body: Record<string, unknown> } {
    let event: PartnerEvent;
    try {
      event = verifyWebhook(rawBody, signature, { publicKey: publicKeyPem });
    } catch (err) {
      if (err instanceof WebhookVerificationError) {
        this.store.refusedWebhook();
        return { status: 400, body: { error: 'invalid_signature' } };
      }
      throw err;
    }
    const isNew = this.record(event, 'webhook');
    return { status: 200, body: { ok: true, duplicate: !isNew } };
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.stream?.close();
  }

  private record(e: PartnerEvent, via: HandledEvent['via']): boolean {
    const isNew = this.store.handle({ eventId: e.eventId, cursor: e.cursor, type: e.type, occurredAt: e.occurredAt, via, data: e.data });
    if (isNew) for (const fn of this.listeners) fn(e);
    return isNew;
  }
}
