import { EventEmitter } from 'node:events';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

/**
 * Test mode only: local stand-ins for Predyx's two real-time streams, so the real client code runs
 * against a real socket.io server (the UI kit's price feed in the browser, the SDK's
 * openEventStream on the server):
 *
 *   /v1/stream/        public price stream, namespace /partner, publishable key in the query;
 *                      `subscribe` / `unsubscribe` per market, events `price`, `trade`, `book`.
 *   /v1/events/stream/ partner event stream, namespace /partner-events; `ready`, then `event`.
 *
 * The market simulator (src/sim.ts) feeds both through `bus`. In live mode none of this runs:
 * the browser connects to stream.predyx.com and the server to the bridge.
 */
export type StreamBus = EventEmitter<{
  public: [event: 'price' | 'trade' | 'book', payload: Record<string, unknown>];
  partner: [event: Record<string, unknown>];
}>;

export const createStreamBus = (): StreamBus => new EventEmitter() as StreamBus;

export interface StandIns {
  close(): void;
}

export function startStreamStandIns(http: HttpServer, o: { bus: StreamBus; publishableKey: string; hasMarket: (id: string) => boolean; pricesFor: (id: string) => unknown }): StandIns {
  // ---------------------------------------------------------------- public price stream
  const pub = new Server(http, { path: '/v1/stream/', transports: ['websocket'], serveClient: false, destroyUpgrade: false });
  const partner = pub.of('/partner');
  partner.use((socket, next) => (socket.handshake.query.key === o.publishableKey ? next() : next(new Error('invalid_key'))));
  partner.on('connection', (socket) => {
    const subs = new Set<string>();
    socket.on('subscribe', (msg: { marketId?: unknown }, ack?: (r: unknown) => void) => {
      const id = typeof msg?.marketId === 'string' ? msg.marketId : '';
      if (!/^[0-9a-f-]{36}$/i.test(id)) return ack?.({ ok: false, error: 'invalid_market_id' });
      if (!o.hasMarket(id)) return ack?.({ ok: false, error: 'not_found' });
      if (subs.size >= 50 && !subs.has(id)) return ack?.({ ok: false, error: 'too_many_subscriptions' });
      subs.add(id);
      void socket.join(id);
      ack?.({ ok: true, prices: o.pricesFor(id) });
    });
    socket.on('unsubscribe', (msg: { marketId?: unknown }, ack?: (r: unknown) => void) => {
      const id = String(msg?.marketId ?? '');
      subs.delete(id);
      void socket.leave(id);
      ack?.({ ok: true });
    });
  });
  const onPublic = (event: 'price' | 'trade' | 'book', payload: Record<string, unknown>) => partner.to(String(payload.marketId)).emit(event, payload);
  o.bus.on('public', onPublic);

  // ---------------------------------------------------------------- partner event stream
  // Signature headers are not checked here (test mode); the real stream checks them.
  const ev = new Server(http, { path: '/v1/events/stream/', transports: ['websocket'], serveClient: false, destroyUpgrade: false });
  const events = ev.of('/partner-events');
  events.on('connection', (socket) => socket.emit('ready'));
  const onPartner = (e: Record<string, unknown>) => events.emit('event', e);
  o.bus.on('partner', onPartner);

  return {
    close() {
      o.bus.off('public', onPublic);
      o.bus.off('partner', onPartner);
      void pub.close();
      void ev.close();
    },
  };
}
