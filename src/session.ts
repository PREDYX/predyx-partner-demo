import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * A signed cookie holding the logged-in demo user. Stand-in for the partner's own login: Predyx
 * never sees the partner's users log in, it only gets the `externalUserId` the partner chose.
 */
export class Sessions {
  private readonly secret: string;
  private readonly secure: boolean;

  constructor(secret: string, secure: boolean) {
    this.secret = secret;
    this.secure = secure;
  }

  cookie(userId: string): string {
    const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    const value = `${encodeURIComponent(userId)}.${exp}`;
    return `demo_session=${value}.${this.sign(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}${this.secure ? '; Secure' : ''}`;
  }

  clear(): string {
    return `demo_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${this.secure ? '; Secure' : ''}`;
  }

  userId(cookieHeader: string | undefined): string | null {
    const raw = /(?:^|;\s*)demo_session=([^;]+)/.exec(cookieHeader ?? '')?.[1];
    if (!raw) return null;
    const parts = raw.split('.');
    if (parts.length !== 3) return null;
    const [id, exp, sig] = parts as [string, string, string];
    const expected = this.sign(`${id}.${exp}`);
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    if (Number(exp) < Date.now() / 1000) return null;
    return decodeURIComponent(id);
  }

  private sign(value: string): string {
    return createHmac('sha256', this.secret).update(value).digest('base64url');
  }
}
