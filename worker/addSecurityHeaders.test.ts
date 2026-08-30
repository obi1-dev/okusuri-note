import { describe, expect, it } from 'vitest';
import { addSecurityHeaders } from './addSecurityHeaders';

describe('addSecurityHeaders', () => {
  it('adds security headers while preserving the original body and status', async () => {
    const original = new Response('<html></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });

    const result = addSecurityHeaders(original);

    expect(result.status).toBe(200);
    expect(result.headers.get('Content-Type')).toBe('text/html');
    expect(result.headers.get('X-Frame-Options')).toBe('DENY');
    expect(result.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(result.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    await expect(result.text()).resolves.toBe('<html></html>');
  });
});
