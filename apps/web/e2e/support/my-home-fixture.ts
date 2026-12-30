/**
 * @module 책임: 새 홈(`/home`, #1179)이 읽는 다섯 조회와 새 결과 확인 저장을 재현하는 브라우저 검증 전용 fixture 응답기다. 쿠키
 * `fixture-home-<사업장 수>-<장면>` 계정에만 답한다. 제품 코드는 import하지 않는다.
 */
import {
  VALUE_METHODS,
  myAuctionLedgerV1Operations,
  myResultPeriodsV1Operations,
  myResultSeenCursorV1Operations,
  myValueMethodWinsV1Operations,
  myWinnerRankingV1Operations
} from '@eatbid/contracts/api/v1/me';
import { myHomeV2Operations } from '@eatbid/contracts/api/v2/me';

import { homeAccountOf, homeBusinesses, type HomeAccount } from './home/account';
import {
  dayResponse,
  homeResponse,
  methodsResponse,
  monthResponse,
  rankingResponse
} from './home/responses';
import {
  HOME_NOW,
  HOME_SCENES,
  HOME_TODAY,
  homeSource,
  linkedBusinesses,
  type SourceAuction
} from './home/source';
import { homeNoticeResponse } from './home/notice-responses';
import type { NameOf } from './home/tally';
import {
  COLLECTED_THROUGH,
  USUAL_THROUGH,
  nationalSceneOf,
  type NationalScene
} from './national/scene';

/** 어제 오후 3시(KST)에 마지막으로 확인한 사람이다. 어제 늦은 결과와 오늘 결과가 새 결과로 남는다. */
export const LAST_SEEN = '2026-12-22T06:00:00Z';
/** `away` 계정이 마지막으로 확인한 시각이다. 11월 26일 오후 3시(KST)라 그날 늦은 결과부터 11월 말까지가 새 결과다. */
export const AWAY_SEEN = '2026-11-26T06:00:00Z';
const SLOW_MILLISECONDS = 1_800;

const sources = new Map<string, readonly SourceAuction[]>();
const seen = new Map<string, string>();

export function resetHomeSeen(): void {
  seen.clear();
}

/** 내 칸도 전국 칸과 같은 수집분을 읽는다. 개찰이 없는 날에는 오늘 공고가 없고, 수집이 멈춘 뒤에 나온 결과는 아직 읽지 못했다. */
function collectedIn(
  scene: NationalScene,
  auctions: readonly SourceAuction[]
): readonly SourceAuction[] {
  if (scene === 'holiday' || scene === 'blank')
    return auctions.filter(({ day }) => day !== HOME_TODAY);
  const through = COLLECTED_THROUGH[scene];
  if (through === undefined) return auctions;
  return auctions.map((auction) =>
    auction.publishedAt === null || auction.publishedAt <= through
      ? auction
      : { ...auction, stage: 'roster-pending', publishedAt: null }
  );
}

/** 화면 숫자를 원천에서 다시 세는 시험도 같은 줄을 읽는다. */
export function homeAccountSource(account: HomeAccount) {
  const linked = linkedBusinesses(homeBusinesses(account.count).businesses);
  const scene = HOME_SCENES.find((each) => each === account.scene) ?? 'usual';
  const national = nationalSceneOf(account);
  const key = `${account.count}-${scene}-${national}`;
  const auctions = sources.get(key) ?? collectedIn(national, homeSource(linked, scene));
  sources.set(key, auctions);
  return { linked, auctions };
}

function firstSeen(scene: HomeAccount['scene']): string {
  if (scene === 'quiet') return HOME_NOW;
  return scene === 'away' ? AWAY_SEEN : LAST_SEEN;
}

function nameOfAccount(account: HomeAccount, auctions: readonly SourceAuction[]): NameOf {
  const names = new Map(
    auctions.map((auction) => [auction.rival.supplierPartyId, auction.rival.name] as const)
  );
  const mine = new Map(
    homeBusinesses(account.count).businesses.flatMap((business) =>
      business.supplier.kind === 'linked'
        ? [[business.supplier.supplierPartyId, business] as const]
        : []
    )
  );
  return (supplierPartyId) => {
    const business = mine.get(supplierPartyId);
    return business === undefined
      ? { name: names.get(supplierPartyId) ?? '이름 없는 업체', businessId: null }
      : { name: business.supplierLabel ?? '내 사업장', businessId: business.businessId };
  };
}

const unavailable = () =>
  Response.json(
    {
      type: 'https://eatbid.dev/problems/dependency-unavailable',
      title: '의존성을 사용할 수 없음',
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
      requestId: 'fixture-home-503'
    },
    { status: 503 }
  );

const forbidden = () =>
  Response.json(
    {
      type: 'https://eatbid.dev/problems/forbidden',
      title: '접근할 수 없음',
      status: 403,
      code: 'FORBIDDEN',
      requestId: 'fixture-home-403'
    },
    { status: 403 }
  );

export async function myHomeResponse(request: Request): Promise<Response | undefined> {
  const account = homeAccountOf(request);
  if (account === undefined) return undefined;
  const { pathname, searchParams } = new URL(request.url);
  const notices = homeNoticeResponse(request, account, homeAccountSource(account));
  if (notices !== undefined) {
    if (account.scene === 'slow') await Bun.sleep(SLOW_MILLISECONDS);
    return notices;
  }
  const operation = [
    myHomeV2Operations.getMyHome,
    myWinnerRankingV1Operations.getMyWinnerRanking,
    myValueMethodWinsV1Operations.getMyValueMethodWins,
    myResultPeriodsV1Operations.getMyResultPeriods,
    myAuctionLedgerV1Operations.getMyAuctionLedger,
    myResultSeenCursorV1Operations.markMyResultsSeen
  ].find((entry) => entry.openApiPath === pathname);
  if (operation === undefined) return undefined;
  if (account.scene === 'slow') await Bun.sleep(SLOW_MILLISECONDS);

  if (operation === myResultSeenCursorV1Operations.markMyResultsSeen) {
    const { seenThrough } = operation.bodySchema.parse(await request.json());
    seen.set(account.key, seenThrough);
    return Response.json({ seenThrough });
  }

  const { auctions } = homeAccountSource(account);
  const input = homeAccountInput(account, searchParams.getAll('businessId'));
  if (input === 'forbidden') return forbidden();

  if (operation === myHomeV2Operations.getMyHome) {
    if (account.scene === 'down') return unavailable();
    const include = searchParams.getAll('include');
    return Response.json(
      homeResponse({
        ...input,
        all: auctions,
        connected: account.scene !== 'off',
        seenThrough: seen.get(account.key) ?? firstSeen(account.scene),
        withRegion: include.includes('region'),
        withClosing: include.includes('closing-today'),
        resultsThrough: include.includes('collected')
          ? (COLLECTED_THROUGH[nationalSceneOf(account)] ?? USUAL_THROUGH)
          : null
      })
    );
  }
  if (operation === myWinnerRankingV1Operations.getMyWinnerRanking)
    return Response.json(
      rankingResponse({
        ...input,
        cumulative: searchParams.getAll('include').includes('cumulative')
      })
    );
  if (operation === myValueMethodWinsV1Operations.getMyValueMethodWins)
    return Response.json(
      methodsResponse({
        ...input,
        method: VALUE_METHODS.find((method) => method === searchParams.get('missedMethod')) ?? null,
        cursor: searchParams.get('cursor'),
        include: searchParams.getAll('include'),
        fromMonth: searchParams.get('fromMonth'),
        throughMonth: searchParams.get('throughMonth')
      })
    );
  if (operation === myResultPeriodsV1Operations.getMyResultPeriods) {
    const month = searchParams.get('daysOfMonth');
    return month === null ? undefined : Response.json(monthResponse({ ...input, month }));
  }
  const day = searchParams.get('day');
  return day === null
    ? undefined
    : Response.json(dayResponse({ ...input, day, cursor: searchParams.get('cursor') }));
}

/** 고른 사업장(없으면 전부)만 남긴 원천이다. 결과 화면의 응답기도 같은 줄을 센다. */
export function homeAccountInput(account: HomeAccount, chosen: readonly string[]) {
  const { linked, auctions } = homeAccountSource(account);
  if (chosen.some((id) => !linked.some((business) => business.businessId === id)))
    return 'forbidden' as const;
  const businesses =
    chosen.length === 0
      ? linked
      : linked.filter((business) => chosen.includes(business.businessId));
  const picked = auctions.flatMap((auction) => {
    const bids = auction.bids.filter((bid) =>
      businesses.some((business) => business.businessId === bid.businessId)
    );
    return bids.length === 0 ? [] : [narrowed(auction, bids)];
  });
  return {
    auctions: picked,
    businesses,
    linked: account.scene !== 'zero',
    nameOf: nameOfAccount(account, auctions)
  };
}

/**
 * 고른 사업장의 투찰만 남긴다. 고르지 않은 내 사업장이 낙찰한 공고는 그 업체를 다른 업체로 옮겨야 낙찰 업체가 바뀌지 않는다.
 */
export function narrowed(auction: SourceAuction, bids: SourceAuction['bids']): SourceAuction {
  const others = auction.bids
    .filter((bid) => !bids.includes(bid) && bid.rate >= auction.floor)
    .toSorted((left, right) => left.rate - right.rate);
  const lowest = others[0];
  if (lowest === undefined || lowest.rate >= auction.rival.rate) return { ...auction, bids };
  return {
    ...auction,
    bids,
    rival: { supplierPartyId: lowest.supplierPartyId, name: '', rate: lowest.rate }
  };
}
