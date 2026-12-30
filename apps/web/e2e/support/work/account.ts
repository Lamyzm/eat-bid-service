/**
 * 넣을 공고 시험의 계정이다. 쿠키 값 `fixture-work-<사업장 수>[-<장면>]`이 사업장 수와 장면을 고른다. 사업장 이름과 번호는 홈 시험의 지어낸 것을 함께 쓴다.
 */
import { homeBusinesses } from '../home/account';
import { SESSION_COOKIE_NAME } from '../session-fixture';

export const WORK_SESSION_COOKIE_PREFIX = 'fixture-work-';

/**
 * - `zero` 넣은 적 없음, `nopass` 이용권 없음, `late` 수집 늦음, `empty` 마감 전 공고 0건
 * - `down` 목록을 못 읽음, `novalue` 값만 못 읽음, `norecent` 최근 넣은 지역과 품목만 못 읽음, `nocount` 건수만 못 읽음, `slow` 읽기마다 늦음
 * - `split` 사업장끼리 값을 나눔. 뒤에 `-<시험 이름>`을 붙인다(`split-values.ts`)
 * - `solo` 고른 방식이 늘 K2, `varied` 같은 달에도 사업장마다 고른 방식이 다름(#1406)
 */
export const WORK_SCENES = [
  'usual',
  'zero',
  'nopass',
  'late',
  'empty',
  'down',
  'novalue',
  'norecent',
  'nocount',
  'slow',
  'solo',
  'varied',
  'split'
] as const;
export type WorkScene = (typeof WORK_SCENES)[number];

export interface WorkAccount {
  readonly count: number;
  readonly scene: WorkScene;
}

export function workAccountOf(request: Request): WorkAccount | undefined {
  const found = new RegExp(
    `${SESSION_COOKIE_NAME}=${WORK_SESSION_COOKIE_PREFIX}(\\d+)(?:-([a-z]+))?`
  ).exec(request.headers.get('cookie') ?? '');
  if (found === null) return undefined;
  return {
    count: Number(found[1]),
    scene: WORK_SCENES.find((scene) => scene === found[2]) ?? 'usual'
  };
}

export const workBusinesses = ({ count, scene }: WorkAccount) =>
  homeBusinesses(count, scene === 'zero' ? 'zero' : 'usual');
