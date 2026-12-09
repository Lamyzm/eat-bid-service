/**
 * @module 책임: 넣을 공고 화면의 두 조회(공고 한 장·등록 사업장)를 주입받아 실행하고 권한 없음·조회 실패·사업장 없음·사업장 지역
 * 모름·둘러볼 업체 없음·목록을 화면 상태 하나로 모은다. 운영자가 업체 하나를 둘러보면 그 업체를 사업장 하나로 놓고 그린다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 테스트가 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는
 * 이유는 권한·지역·장애마다 사용자가 할 일이 달라서다 — error 경계로 빠지면 그 차이를 말할 수 없다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import type { MyBidBoardRead } from '@/api/account';
import type { MyBusinessesRead } from '@/api/account/server';
import {
  presentWorkBoard,
  type BoardResponse,
  type BusinessInput,
  type WorkBoard
} from './_bid-values/utils/work-board';
import { browseTargetOf } from './_firm-browse/utils/firm-search';
import { firmName, presentBrowseLine, type BrowseLine } from './_firm-browse/utils/firm-text';

export type WorkView =
  | WorkBoard
  | { readonly kind: 'no-business' }
  // 사업장마다 넣을 지역을 아직 모른다. 등록한 번호가 eaT 명단에 한 번도 없으면 번호부터 의심하고, 있으면 운영자가 지역을 정한다.
  | { readonly kind: 'firm-unobserved' }
  | { readonly kind: 'business-checking' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'firm-not-found' }
  | { readonly kind: 'failed' };

export interface WorkPageView {
  readonly screen: WorkView;
  /** 둘러보는 업체 한 줄이다. 둘러보지 않거나 그 업체를 읽지 못했으면 null이다. */
  readonly browse: BrowseLine | null;
}

/**
 * 사업장 목록을 못 읽으면 이름 대신 순번으로 부른다. 값의 순위는 공고 응답이 이미 정했으므로 이름 때문에 값을 감추지 않는다.
 * 몇 곳인지는 공고 응답이 센 연결 사업장 수를 쓴다.
 */
function fallbackBusinesses(count: number): readonly BusinessInput[] {
  return Array.from({ length: Math.max(1, count) }, () => ({ supplierLabel: null }));
}

async function loadOwn(dependencies: {
  readonly readBoard: (firm: string | null) => Promise<MyBidBoardRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
}): Promise<WorkView> {
  const businesses = dependencies
    .readBusinesses()
    .catch((): MyBusinessesRead => ({ kind: 'unread' }));
  const read = await dependencies.readBoard(null);
  if (read.kind !== 'board') return { kind: read.kind === 'forbidden' ? 'forbidden' : 'failed' };
  // 사업장 지역으로 고른 응답은 늘 목록 갈래이고 `businessAreas`를 싣는다. 둘 중 하나라도 없으면 서버가 관심 지역으로 고른 것이라
  // 그 목록을 내 사업장의 공고처럼 보이지 않게 실패로 닫는다.
  const response = read.response;
  if (!('marketPick' in response) || response.businessAreas === undefined)
    return { kind: 'failed' };
  const listed = await businesses;
  if (listed.kind === 'businesses' && listed.response.businesses.length === 0)
    return { kind: 'no-business' };
  if (response.businessAreas.length === 0) return { kind: 'no-business' };
  const unset = areaUnsetView(response, listed);
  if (unset !== null) return unset;
  const inputs =
    listed.kind === 'businesses'
      ? listed.response.businesses
      : fallbackBusinesses(response.marketPick.linkedBusinesses);
  return presentWorkBoard(response, inputs);
}

/**
 * 모든 사업장의 지역이 `unset`이면 목록이 빈 까닭은 공고가 없어서가 아니라 넣을 지역을 몰라서다. 빈 목록으로 그리면 "공고 없음"으로
 * 읽힌다. 지역을 하나라도 아는 사업장이 있으면 그 지역 목록을 그대로 그린다 — 모르는 사업장 몫을 추측해 넓히지 않는다(AGENTS 3).
 */
function areaUnsetView(
  response: BoardResponse,
  listed: MyBusinessesRead
): Extract<WorkView, { kind: 'firm-unobserved' | 'business-checking' }> | null {
  if (!(response.businessAreas ?? []).every((business) => business.source === 'unset')) return null;
  return listed.kind === 'businesses' && allUnobserved(listed.response)
    ? { kind: 'firm-unobserved' }
    : { kind: 'business-checking' };
}

function allUnobserved(response: MyBusinessesV1Response): boolean {
  return response.businesses.every((business) => business.supplier.kind === 'unobserved');
}

/**
 * 둘러보기는 등록 사업장을 읽지 않는다. 고른 업체가 혼자 넣는다고 본 응답이라 그 업체 하나가 곧 사업장 목록이다. 응답에 `browse`가
 * 없으면 서버가 `firm`을 읽지 않은 것이라 내 업체 값을 그 업체 값처럼 보이지 않게 실패로 닫는다.
 */
async function loadBrowse(
  firmId: string,
  readBoard: (firm: string | null) => Promise<MyBidBoardRead>
): Promise<WorkPageView> {
  const read = await readBoard(firmId);
  if (read.kind !== 'board') return { screen: { kind: read.kind }, browse: null };
  if (!('browse' in read.response) || read.response.browse === undefined)
    return { screen: { kind: 'failed' }, browse: null };
  const browse = read.response.browse;
  return {
    screen: presentWorkBoard(read.response, [{ supplierLabel: firmName(browse.firm) }]),
    browse: presentBrowseLine(browse)
  };
}

export async function loadWorkPage(dependencies: {
  /** 주소의 `firm` 그대로다. 운영자가 업체 하나를 둘러볼 때만 있다(#251). */
  readonly firm: string | null;
  readonly readBoard: (firm: string | null) => Promise<MyBidBoardRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
}): Promise<WorkPageView> {
  const target = browseTargetOf(dependencies.firm);
  if (target.kind === 'invalid') return { screen: { kind: 'firm-not-found' }, browse: null };
  try {
    if (target.kind === 'firm') return await loadBrowse(target.firmId, dependencies.readBoard);
    return { screen: await loadOwn(dependencies), browse: null };
  } catch {
    return { screen: { kind: 'failed' }, browse: null };
  }
}
