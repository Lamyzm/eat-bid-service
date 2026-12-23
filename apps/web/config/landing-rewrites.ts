/**
 * @module 책임: 세션 쿠키가 있는 사람의 `/` 요청을 단추가 `내 홈으로`인 정적 랜딩으로 넘기는 Next rewrite를 만든다(#1269).
 *
 * proxy에서 rewrite하지 않는 이유는 Next가 요청 주소의 `127.0.0.1`을 `localhost`로 바꿔 쓰기 때문이다. 서버를 띄운 주소와 어긋나면 같은 서버로
 * 가는 rewrite를 바깥 주소로 보고 자기 자신을 다시 부르며, 그 요청이 게이트에서 `/`로 돌아와 끝나지 않는다. 설정의 rewrite는 주소를 비교하지 않는다.
 */
import { LANDING_PATH, SIGNED_IN_LANDING_PATH } from '../src/routing/landing';
import { PROVIDER_SESSION_COOKIE_NAMES } from '../src/shell/auth/session-cookie';

export interface LandingRewrite {
  readonly source: string;
  readonly has: { type: 'cookie'; key: string; value: string }[];
  readonly destination: string;
}

/**
 * `value`를 비우면 Next가 쿠키 값을 목적지 query에 붙이고, 화면 전환 응답은 그 query를 머리로 돌려준다. httpOnly 세션 토큰이 브라우저
 * 스크립트에 보이게 되므로 값을 이름으로 잡지 않는 정규식을 늘 준다.
 */
const ANY_VALUE = '.+';

export function createLandingRewrites(): LandingRewrite[] {
  return PROVIDER_SESSION_COOKIE_NAMES.map((key) => ({
    source: LANDING_PATH,
    has: [{ type: 'cookie', key, value: ANY_VALUE }],
    destination: SIGNED_IN_LANDING_PATH
  }));
}
