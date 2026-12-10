/** @module 책임: server API origin의 허용 형식과 environment fallback 경계를 검증한다. */
/**
 * 로컬 개발에서만 허용하는 Nest 기본 origin. 운영은 명시적 `API_URL`을 강제한다.
 *
 * 바깥 주소는 `shared/lib/external-urls.ts`가 소유하지만 이 값만 여기 둔다. 이 파일은 `config/api-rewrites.ts`를 거쳐
 * `next.config.ts`가 읽는데, Next의 설정 변환은 그 import 그래프의 `@/` 별칭을 잘못 풀어 설정 읽기가 죽는다(#616 CI). 그래서
 * 이 파일은 별칭 import를 두지 않고, `external-url-literal` 검사는 이 파일을 두 번째 주인으로 둔다.
 */
export const DEVELOPMENT_API_ORIGIN = 'http://localhost:4400';

// API origin은 absolute origin만 허용해 path 중복, credential 노출과 임의 protocol을 차단한다.
export function parseApiOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('API_URL은 유효한 absolute URL이어야 합니다.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('API_URL protocol은 http 또는 https여야 합니다.');
  }
  if (url.username || url.password) throw new Error('API_URL에 credential을 포함할 수 없습니다.');
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('API_URL은 path, query, hash가 없는 origin이어야 합니다.');
  }
  return url.origin;
}

export interface ServerApiEnvironment {
  readonly API_URL?: string;
  readonly NODE_ENV?: string;
}

// 운영에서는 명시적 origin을 강제하고, 로컬 개발에서만 고정된 Nest 기본값을 허용한다.
export function readServerApiOrigin(environment: ServerApiEnvironment): string {
  const value =
    environment.API_URL ??
    (environment.NODE_ENV === 'development' ? DEVELOPMENT_API_ORIGIN : undefined);
  if (!value) throw new Error('API_URL이 설정되지 않았습니다.');
  return parseApiOrigin(value);
}
