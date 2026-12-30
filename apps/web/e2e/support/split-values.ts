/**
 * @module 책임: 한 계정의 사업장끼리 값을 나누는 계정(ADR 0142)을 재현한다. 세션 쿠키가 `-split-<시험 이름>`으로 끝나는 계정은 공고 상세를 연 공고만 값을 받고, 나머지는
 * `not-opened`다. 연 공고는 쿠키마다 따로 적어 시험끼리 섞이지 않게 한다. 제품 코드는 import하지 않는다.
 */
import { SESSION_COOKIE_NAME } from './session-fixture';

const SPLIT = new RegExp(`${SESSION_COOKIE_NAME}=([^;]+-split-[^;]+)`);
const DETAIL = /\/me\/auctions\/(\d+)\/outcome$/;

const opened = new Map<string, Set<string>>();

const accountOf = (request: Request): string | undefined =>
  SPLIT.exec(request.headers.get('cookie') ?? '')?.[1];

/** 사업장끼리 값을 나누는 계정인가다. 지난 공고의 추천도 나눈 값이다. */
export function splitsValues(request: Request): boolean {
  return accountOf(request) !== undefined;
}

/** 공고 상세가 내 값을 읽으면 그 공고를 열었다고 적는다. */
export function noteOpenedAuction(request: Request): void {
  const account = accountOf(request);
  const id = DETAIL.exec(new URL(request.url).pathname)?.[1];
  if (account === undefined || id === undefined) return;
  const seen = opened.get(account) ?? new Set();
  opened.set(account, seen.add(id));
}

/** 값을 나누는 계정이 아직 열지 않은 공고다. */
export function waitsForOpening(request: Request, auctionId: string): boolean {
  const account = accountOf(request);
  return account !== undefined && opened.get(account)?.has(auctionId) !== true;
}
