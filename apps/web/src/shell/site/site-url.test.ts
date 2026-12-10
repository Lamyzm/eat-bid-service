import { describe, expect, it } from 'bun:test';

import { SITE_URL } from './site-url';

describe('사이트 공개 주소', () => {
  it('운영 도메인의 https 주소이고 경로가 없다', () => {
    expect(SITE_URL.protocol).toBe('https:');
    expect(SITE_URL.host).toBe('eatbid.net');
    expect(SITE_URL.pathname).toBe('/');
  });
});
