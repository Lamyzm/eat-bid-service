/**
 * @module 책임: Web 응답 전체에 붙는 보안 응답 머리 목록을 정한다(#486). 화면을 남의 사이트 iframe에 넣는 클릭 가로채기, 내용 형식
 * 추측, 주소 새기, 쓰지 않는 브라우저 권한을 막는다.
 *
 * CSP는 단계로 간다. 지금은 inline script와 부딪치지 않는 지시어(`frame-ancestors`·`base-uri`·`object-src`)만 강제한다.
 * `script-src`를 좁히려면 nonce가 필요한데, nonce는 요청마다 달라 root layout과 shell을 동적으로 만들고 ADR 0028의 static
 * shell을 깬다. 명암 inline script는 hash로 허용할 수 있지만 Next가 넣는 hydration inline script까지 hash로 묶는 길은 아직
 * 재지 않았다 — 그 측정과 `script-src` 단계는 #486 댓글에 남긴 다음 단계다.
 */

export interface SecurityHeader {
  readonly key: string;
  readonly value: string;
}

/** 주소를 아는 사람이 로그인 없이 여는 화면(`/r/<값>`)에만 덧붙인다. 공통 값은 다른 사이트에 도메인까지 넘기는데 여기서는 그것도 넘기지 않는다. */
export const RECORD_LINK_HEADERS: readonly SecurityHeader[] = [
  { key: 'Referrer-Policy', value: 'no-referrer' }
];

export interface SecurityHeaderOptions {
  readonly nodeEnv: string | undefined;
}

const CONTENT_SECURITY_POLICY = [
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'"
].join('; ');

export function createSecurityHeaders(options: SecurityHeaderOptions): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
    // frame-ancestors를 모르는 옛 브라우저를 위한 같은 뜻의 머리다.
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // 결제 창(포트원)을 붙일 때 payment를 막지 않도록 목록에 넣지 않는다.
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()'
    }
  ];
  // HSTS는 운영 https에서만 뜻이 있다. 하위 도메인(내부 ingress 등)이 전부 https인지 확인하기 전까지 includeSubDomains와
  // preload는 붙이지 않는다 — 한 번 붙이면 브라우저가 1년 동안 되돌리지 못한다.
  if (options.nodeEnv === 'production') {
    headers.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000' });
  }
  return headers;
}
