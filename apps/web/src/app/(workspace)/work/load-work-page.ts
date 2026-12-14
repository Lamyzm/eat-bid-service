/**
 * @module 책임: 넣을 공고 화면의 첫 읽기(조건 목록·조건 건수·등록 사업장, 둘러보기는 업체 한 장)를 주입받아 실행하고 권한 없음·조회 실패·
 * 사업장 없음·사업장 지역 모름(전부·일부)·둘러볼 업체 없음·목록을 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는 이유는
 * 권한·지역·장애마다 사용자가 할 일이 달라서다 — error 경계로 빠지면 그 차이를 말할 수 없다. 목록 갈래는 읽은 응답을 그대로 실어 화면이 같은
 * query key로 브라우저 캐시에 넘긴다(`HydrationBoundary`) — 그 뒤 조건 바꿈·바뀐 줄은 브라우저가 읽는다.
 */
import type {
  BidBoardBusinessAreaWire,
  BidBoardRowWire,
  MyBidBoardV1Response,
  MyBusinessesV1Response,
  MyBidBoardFacetsV1Response
} from '@eatbid/contracts/api/v1/me';

import type {
  MyBidBoardRead,
  WorkBoardConditions,
  WorkBoardRead,
  WorkFacetsRead
} from '@/api/account';
import type { MyBusinessesRead } from '@/api/account/server';
import {
  browseTargetOf,
  firmName,
  presentBrowseLine,
  type BrowseLine
} from '@/capabilities/operator-firm-browse';

import { isListedWorkBoard } from './_utils/listed-work-board';
import { presentWorkBusinesses } from './_utils/present-work-businesses';

/** 목록 갈래가 브라우저 캐시로 넘길 첫 읽기다. 못 읽은 것은 null이고 브라우저가 다시 읽는다. */
export interface WorkFirstReads {
  readonly board: MyBidBoardV1Response;
  readonly facets: MyBidBoardFacetsV1Response | null;
  readonly businesses: MyBusinessesV1Response | null;
}

export type WorkView =
  | {
      readonly kind: 'ready';
      readonly reads: WorkFirstReads;
      /**
       * 목록이 그려졌는데 넣을 지역을 모르는 사업장의 이름이다(`business.checking-some`). 그 사업장 몫이 목록에 빠졌다는 사실을 목록 위에
       * 말한다.
       */
      readonly checkingSome: readonly string[];
    }
  | {
      readonly kind: 'browse';
      readonly rows: readonly BidBoardRowWire[];
      readonly asOf: string;
      readonly firmName: string;
      readonly line: BrowseLine;
    }
  | { readonly kind: 'no-business' }
  // 모든 사업장의 넣을 지역을 아직 모른다. 운영자가 지역을 정한다 — 투찰 기록이 없는 처음 들어오는 업체도 받는다(#502 결정 4).
  | { readonly kind: 'business-checking' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'firm-not-found' }
  | { readonly kind: 'failed' };

export interface WorkPageDependencies {
  /** 주소의 `firm` 그대로다. 운영자가 업체 하나를 둘러볼 때만 있다(#251). */
  readonly firm: string | null;
  readonly conditions: WorkBoardConditions;
  readonly readBoard: (conditions: WorkBoardConditions) => Promise<WorkBoardRead>;
  readonly readFacets: (conditions: WorkBoardConditions) => Promise<WorkFacetsRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readBrowse: (firm: string) => Promise<MyBidBoardRead>;
}

/**
 * 지역을 아는 사업장이 하나라도 있으면 그 지역 목록을 그대로 그리고, 모르는 사업장의 이름을 따로 낸다 — 그 몫을 추측해 다른 지역으로
 * 넓히지 않는다(AGENTS 3). 이름은 아래 값 칸과 같은 이름이다.
 */
function uncheckedNames(
  areas: readonly BidBoardBusinessAreaWire[],
  businesses: MyBusinessesV1Response | null
): readonly string[] {
  return presentWorkBusinesses(businesses?.businesses ?? null, areas)
    .filter((business) => !business.receiving)
    .map((business) => business.name);
}

async function loadOwn(dependencies: WorkPageDependencies): Promise<WorkView> {
  const businesses = dependencies
    .readBusinesses()
    .catch((): MyBusinessesRead => ({ kind: 'unread' }));
  // 숫자를 못 읽어도 목록은 그린다. 판은 브라우저가 다시 읽는다.
  const facets = dependencies.readFacets(dependencies.conditions).catch(() => null);
  const read = await dependencies.readBoard(dependencies.conditions);
  if (read.kind === 'forbidden') return { kind: 'forbidden' };
  const response = read.response;
  // 사업장 지역으로 고른 응답은 늘 목록 갈래이고 `businessAreas`를 싣는다. 없으면 서버가 관심 지역으로 고른 것이라 실패로 닫는다.
  if (!isListedWorkBoard(response) || response.businessAreas === undefined)
    return { kind: 'failed' };
  const listed = await businesses;
  if (listed.kind === 'businesses' && listed.response.businesses.length === 0)
    return { kind: 'no-business' };
  const areas = response.businessAreas;
  if (areas.length === 0) return { kind: 'no-business' };
  // 모든 사업장의 지역을 모르면 목록이 빈 까닭은 공고가 없어서가 아니라 넣을 지역을 몰라서다. 빈 목록으로 그리면 "공고 없음"으로 읽힌다.
  if (areas.every((business) => business.source === 'unset')) return { kind: 'business-checking' };
  const facetsRead = await facets;
  const businessesResponse = listed.kind === 'businesses' ? listed.response : null;
  return {
    kind: 'ready',
    reads: {
      board: response,
      facets: facetsRead?.kind === 'facets' ? facetsRead.response : null,
      businesses: businessesResponse
    },
    checkingSome: uncheckedNames(areas, businessesResponse)
  };
}

/**
 * 둘러보기는 등록 사업장을 읽지 않는다. 고른 업체가 혼자 넣는다고 본 응답이라 그 업체 하나가 곧 사업장이다. 응답에 `browse`가 없으면 서버가
 * `firm`을 읽지 않은 것이라 내 업체 값을 그 업체 값처럼 보이지 않게 실패로 닫는다.
 */
async function loadBrowse(firmId: string, dependencies: WorkPageDependencies): Promise<WorkView> {
  const read = await dependencies.readBrowse(firmId);
  if (read.kind !== 'board') return { kind: read.kind };
  const response = read.response;
  if (!isListedWorkBoard(response) || response.browse === undefined) return { kind: 'failed' };
  return {
    kind: 'browse',
    rows: response.rows,
    asOf: response.asOf,
    firmName: firmName(response.browse.firm),
    line: presentBrowseLine(response.browse)
  };
}

export async function loadWorkPage(dependencies: WorkPageDependencies): Promise<WorkView> {
  const target = browseTargetOf(dependencies.firm);
  if (target.kind === 'invalid') return { kind: 'firm-not-found' };
  try {
    if (target.kind === 'firm') return await loadBrowse(target.firmId, dependencies);
    return await loadOwn(dependencies);
  } catch {
    return { kind: 'failed' };
  }
}
