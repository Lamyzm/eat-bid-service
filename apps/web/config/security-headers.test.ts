import { describe, expect, test } from 'bun:test';

import { createSecurityHeaders } from './security-headers';

function headerMap(nodeEnv: string | undefined): Map<string, string> {
  return new Map(createSecurityHeaders({ nodeEnv }).map(({ key, value }) => [key, value]));
}

describe('보안 응답 머리', () => {
  test('남의 사이트 iframe에 넣지 못하게 CSP frame-ancestors와 X-Frame-Options를 함께 붙인다', () => {
    const headers = headerMap('production');
    expect(headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(headers.get('X-Frame-Options')).toBe('DENY');
  });

  test('CSP 첫 단계는 inline script를 막는 script-src·default-src를 넣지 않는다', () => {
    // static shell의 명암 inline script와 Next hydration script가 깨지지 않아야 한다(ADR 0028).
    const policy = headerMap('production').get('Content-Security-Policy') ?? '';
    expect(policy).not.toContain('script-src');
    expect(policy).not.toContain('default-src');
  });

  test('형식 추측·주소 새기·쓰지 않는 권한을 막는다', () => {
    const headers = headerMap('production');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.get('Permissions-Policy')).toContain('camera=()');
  });

  test('HSTS는 운영 빌드에서만 붙이고 하위 도메인까지 묶지 않는다', () => {
    expect(headerMap('production').get('Strict-Transport-Security')).toBe('max-age=31536000');
    expect(headerMap('development').has('Strict-Transport-Security')).toBe(false);
  });
});
