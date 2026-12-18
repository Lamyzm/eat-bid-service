/**
 * @module 책임: 넣을 공고(W2)가 읽는 넷 — 사업장 지역 기준 목록(`areaBasis=business`, 조건·`ids`·`business-cells`), 조건 건수, 바뀐 줄,
 * 수집 표지 — 을 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 표본은 표시 시험과 같은 `work-board.ts`다. 조건 거르기는 서버 술어를 흉내 낸 최소한이다 — 사업장은 그 사업장 칸이 지역 밖이 아닌 공고,
 * 지역은 표본의 공고별 지역, 품목은 품목 글 안의 낱말로 고른다. 바뀐 줄은 기본으로 비어 있고, 들어옴을 보는 시험은 브라우저 요청을
 * `page.route`로 바꿔 build를 올린다.
 */
import { valueModelsFor } from './value-models-fixture';
import { intakeStatusV1ResponseSchema, intakeV1Operations } from '@eatbid/contracts/api/v1/intake';
import {
  myBidBoardArrivalsV1Operations,
  myBidBoardArrivalsV1ResponseSchema,
  myBidBoardFacetsV1Operations,
  myBidBoardFacetsV1ResponseSchema,
  myBidBoardV1Operations,
  myBidBoardV1ResponseSchema,
  type BidBoardRowWire
} from '@eatbid/contracts/api/v1/me';

import {
  ARRIVING_ROWS,
  WORK_AS_OF,
  WORK_FACETS,
  WORK_ROWS,
  WORK_ROW_AREAS,
  workBoardResponse
} from '../../src/app/(workspace)/work/__fixtures__/work-board';
import {
  REAL_ROWS,
  REAL_ROWS_UNSET,
  REAL_ROW_AREAS,
  realBusinessAreas,
  realFacets
} from '../../src/app/(workspace)/work/__fixtures__/work-board-real';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

export const WORK_BUILD_ID = WORK_FACETS.openAuctionBuildId;

/**
 * 시안과 나란히 찍는 화면 대조 표본을 고른다(#1106). `real`은 사업장 12곳이 모두 지역을 정한 계정, `real-unset`은 두 곳이 지역 미정인
 * 계정이다. 기본은 꺼짐이라 다른 시험의 표본은 그대로다.
 */
const SAMPLE = process.env.EATBID_FIXTURE_WORK_SAMPLE;
export const REAL_SAMPLE = SAMPLE === 'real' || SAMPLE === 'real-unset';
const REAL_UNSET = SAMPLE === 'real-unset';
const ROW_AREAS: Readonly<Record<string, string>> = REAL_SAMPLE ? REAL_ROW_AREAS : WORK_ROW_AREAS;

function keeps(row: BidBoardRowWire, search: URLSearchParams): boolean {
  const businesses = search.getAll('businessId');
  if (
    businesses.length > 0 &&
    !(row.businessCells ?? []).some(
      (entry) =>
        businesses.includes(entry.registeredBusinessId) && entry.cell.state !== 'out-of-area'
    )
  )
    return false;
  const areas = search.getAll('eligibilityAreaId');
  if (areas.length > 0 && !areas.includes(ROW_AREAS[row.auctionId] ?? '')) return false;
  const items = search.getAll('items');
  return items.length === 0 || items.some((item) => (row.itemLabel ?? '').includes(item));
}

/**
 * 넓은 창 줄기(#971)를 눈으로 보려면 하루 131건 같은 긴 목록이 필요하다. `EATBID_FIXTURE_LONG_BOARD=N`이면 표본 줄을 N벌로 늘린다
 * (공고 번호만 바꿔 같은 마감 묶음에 쌓인다). 기본은 꺼짐이라 다른 시험의 표본은 그대로다.
 */
function longPool(rows: readonly BidBoardRowWire[]): readonly BidBoardRowWire[] {
  const copies = Number.parseInt(process.env.EATBID_FIXTURE_LONG_BOARD ?? '', 10);
  if (!(copies > 1)) return rows;
  return Array.from({ length: copies }, (_unused, copy) =>
    rows.map((row) =>
      copy === 0
        ? row
        : { ...row, auctionId: String(BigInt(row.auctionId) * BigInt(100) + BigInt(copy)) }
    )
  ).flat();
}

/**
 * 심화 분석 지역 판(#928)은 사업장 1곳·3곳 계정으로도 지역의 열린 공고를 읽는다. 표본의 값 칸은 사업장 10곳 계정(101~110) 것이라, 다른
 * 계정이 지역을 걸어 읽으면 칸의 사업장 id를 그 계정의 사업장(20부터)으로 앞에서부터 바꿔 끼운다. 넣을 공고(사업장 10곳)와 지역을 걸지
 * 않은 읽기는 그대로다.
 */
function accountCells(row: BidBoardRowWire, request: Request): BidBoardRowWire['businessCells'] {
  const owner = new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}(\\d+)`).exec(
    request.headers.get('cookie') ?? ''
  );
  const count = owner === null ? 10 : Number(owner[1]);
  if (count >= 10 || row.businessCells === undefined) return row.businessCells;
  return row.businessCells
    .slice(0, Math.min(count, 5))
    .map((entry, index) => ({ ...entry, registeredBusinessId: String(20 + index) }));
}

function board(search: URLSearchParams, request: Request): Response {
  const ids = search.getAll('ids');
  const pool =
    ids.length > 0
      ? [...WORK_ROWS, ...ARRIVING_ROWS].filter((row) => ids.includes(row.auctionId))
      : REAL_SAMPLE
        ? REAL_UNSET
          ? REAL_ROWS_UNSET
          : REAL_ROWS
        : longPool(WORK_ROWS);
  const cells = search.getAll('include').includes('business-cells');
  const models = search.getAll('include').includes('value-models');
  const rows = pool
    .map((row) =>
      search.has('eligibilityAreaId') ? { ...row, businessCells: accountCells(row, request) } : row
    )
    .filter((row) => keeps(row, search))
    .map(({ businessCells, ...row }) => ({
      ...(cells ? { ...row, businessCells } : row),
      ...(models ? { valueModels: valueModelsFor(businessCells ?? []) } : {})
    }));
  const response = workBoardResponse(rows);
  return Response.json(
    myBidBoardV1ResponseSchema.parse(
      REAL_SAMPLE ? { ...response, businessAreas: [...realBusinessAreas(REAL_UNSET)] } : response
    )
  );
}

export function workBoardFixtureResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const { pathname, searchParams } = url;
  if (pathname === intakeV1Operations.getIntakeStatus.openApiPath) {
    const lane = { state: 'fresh', lastPublishedAt: WORK_AS_OF, runningSince: null } as const;
    return Response.json(
      intakeStatusV1ResponseSchema.parse({
        notices: lane,
        results: lane,
        visible: { openAuctionBuildId: WORK_BUILD_ID, roundSummaryBuildId: null },
        asOf: WORK_AS_OF
      })
    );
  }
  if (pathname === myBidBoardFacetsV1Operations.getMyBidBoardFacets.openApiPath)
    return Response.json(
      myBidBoardFacetsV1ResponseSchema.parse(REAL_SAMPLE ? realFacets(REAL_UNSET) : WORK_FACETS)
    );
  if (pathname === myBidBoardArrivalsV1Operations.listMyBidBoardArrivals.openApiPath)
    return Response.json(
      myBidBoardArrivalsV1ResponseSchema.parse({
        kind: 'rows',
        ids: [],
        throughBuildId: searchParams.get('sinceBuildId') ?? WORK_BUILD_ID,
        asOf: WORK_AS_OF
      })
    );
  // 둘러보기(`firm`)와 관심 지역 기준 읽기는 옛 응답기가 답한다.
  if (
    pathname === myBidBoardV1Operations.getMyBidBoard.openApiPath &&
    searchParams.get('areaBasis') === 'business' &&
    !searchParams.has('firm')
  )
    return board(searchParams, request);
  return undefined;
}
