/**
 * 새 홈 시험의 계정이다. 쿠키 값 `fixture-home-<사업장 수>[-<장면>[-<꼬리>]]`이 사업장 수와 장면을 고른다. 꼬리는 `새 결과`를 확인하는 시험이 서로의
 * 확인 기록을 건드리지 않게 계정을 나누는 이름이다. 이름과 번호는 모두 지어낸 것이다.
 */
import { myBusinessesV1ResponseSchema } from '@eatbid/contracts/api/v1/me';

import { SESSION_COOKIE_NAME } from '../session-fixture';

export const HOME_SESSION_COOKIE_PREFIX = 'fixture-home-';

const BUSINESSES = [
  ['해오름푸드', '9000002009'],
  ['주식회사 들꽃축산', '9000002014'],
  ['농업회사법인 맑은샘식품 주식회사', '9000002028'],
  ['온누리미트', '9000002033'],
  ['(주)다정유통', '9000002047'],
  ['한아름수산', '9000002052'],
  ['별마루농산', '9000002066'],
  ['가람식자재', '9000002071'],
  ['예그린푸드시스템', '9000002085'],
  ['소담축산', '9000002090'],
  ['푸른언덕농산', '9000002106'],
  ['달구름식품', '9000002111'],
  ['나무그늘유통', '9000002125'],
  ['여울목수산', '9000002130']
] as const;

/**
 * - `off` 확장을 연결하지 않음, `tomorrow` 오늘 개찰 없음, `zero` 넣은 적 없음, `quiet` 새 결과 없음
 * - `away` 지난달 26일 뒤로 넣지도 들어와 보지도 않음, `down` 홈 집계만 끊김, `slow` 읽기마다 늦음
 * - `busy` 이번 달 하루 공고가 세 배(10곳이면 하루 90건 안팎), `packed` 여섯 배(하루 120건이 넘는 날이 있음)
 * - `done` 오늘 남은 개찰과 마감이 없음, `nopass` 이용권 없음, `nolist` 마감 전 공고만 못 읽음
 * - `split` 사업장끼리 값을 나눠 공고를 열어야 값이 나옴. 뒤에 `-<시험 이름>`을 붙인다(`split-values.ts`)
 * - `solo` 고른 방식이 늘 K2, `varied` 같은 달에도 사업장마다 고른 방식이 다름. 나머지 계정은 달마다 방식이 바뀌었다(#1406)
 */
export const HOME_ACCOUNT_SCENES = [
  'usual',
  'off',
  'tomorrow',
  'zero',
  'quiet',
  'away',
  'down',
  'slow',
  'busy',
  'packed',
  'done',
  'nopass',
  'nolist',
  'split',
  'solo',
  'varied'
] as const;
export type HomeAccountScene = (typeof HOME_ACCOUNT_SCENES)[number];

export interface HomeAccount {
  /** 확인 기록을 나누는 열쇠다. */
  readonly key: string;
  readonly count: number;
  readonly scene: HomeAccountScene;
}

export function homeAccountOf(request: Request): HomeAccount | undefined {
  const found = new RegExp(
    `${SESSION_COOKIE_NAME}=(${HOME_SESSION_COOKIE_PREFIX}(\\d+)(?:-([a-z]+))?[a-z0-9-]*)`
  ).exec(request.headers.get('cookie') ?? '');
  if (found === null) return undefined;
  return {
    key: found[1]!,
    count: Math.min(Number(found[2]), BUSINESSES.length),
    scene: HOME_ACCOUNT_SCENES.find((scene) => scene === found[3]) ?? 'usual'
  };
}

/** 넣은 적이 없는 계정(`zero`)의 사업장은 eaT 명단에서 아직 찾지 못했다. */
export function homeBusinesses(count: number, scene: HomeAccountScene = 'usual') {
  return myBusinessesV1ResponseSchema.parse({
    businesses: BUSINESSES.slice(0, count).map(([supplierLabel, businessNumber], index) => ({
      businessId: String(301 + index),
      businessNumber,
      registeredAt: '2026-10-02T01:00:00Z',
      supplier:
        scene === 'zero'
          ? { kind: 'unobserved' }
          : { kind: 'linked', supplierPartyId: String(8_301 + index) },
      location: null,
      supplierLabel
    }))
  });
}
