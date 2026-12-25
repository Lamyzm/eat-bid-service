/**
 * 내 계정 시험의 계정이다. 쿠키 값 `fixture-account-<사업장 수>[-<장면>[-<꼬리>]]`이 사업장 수와 장면을 고른다. 등록·빼기·번호 저장이 계정마다 남으므로,
 * 쓰는 시험은 꼬리로 자기 계정을 따로 쓴다. 사업장 이름과 번호는 홈 시험의 지어낸 것을 함께 쓴다.
 */
import { SESSION_COOKIE_NAME } from '../session-fixture';

export const ACCOUNT_SESSION_COOKIE_PREFIX = 'fixture-account-';

/**
 * - `usual` 이용권 있음·모두 연결, `new` 이용권도 연결도 없음, `nopass` 이용권만 없음, `off` 연결만 없음, `part` 첫 사업장만 연결
 * - `ending` 이용권이 곧 끝남, `ended` 끝남, `bare` 문의 전화를 넣지 않은 운영 설정, `bank` 입금 계좌를 넣은 운영 설정
 * - `unreachable` 이용권이 없고 운영 설정에 입금 계좌만 있어 고객이 전화할 번호가 없음
 * - `down` 칸의 읽기가 모두 끊김, `slow` 읽기마다 늦음
 */
export const ACCOUNT_SCENES = [
  'usual',
  'new',
  'nopass',
  'off',
  'part',
  'ending',
  'ended',
  'bare',
  'bank',
  'unreachable',
  'down',
  'slow'
] as const;
export type AccountScene = (typeof ACCOUNT_SCENES)[number];

export interface FixtureAccount {
  /** 바뀐 것을 나누는 열쇠다. */
  readonly key: string;
  readonly count: number;
  readonly scene: AccountScene;
}

export function fixtureAccountOf(request: Request): FixtureAccount | undefined {
  const found = new RegExp(
    `${SESSION_COOKIE_NAME}=(${ACCOUNT_SESSION_COOKIE_PREFIX}(\\d+)(?:-([a-z]+))?[a-z0-9-]*)`
  ).exec(request.headers.get('cookie') ?? '');
  if (found === null) return undefined;
  return {
    key: found[1]!,
    count: Number(found[2]),
    scene: ACCOUNT_SCENES.find((scene) => scene === found[3]) ?? 'usual'
  };
}
