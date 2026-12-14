/**
 * @module 책임: 공고 상세 route에서 조회(공고·사업장·내 결과·기관 장부·값 칸·명단·열린 공고 줄)를 주입받아 실행하고, 상태 하나(개찰 전·명단 대기·
 * 명단·유찰)와 그 상태의 판 표시 모델로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 판 하나를 위한 조회가 실패하면 그 판만 비운다 — 지난
 * 낙찰을 못 읽었다고 값 칸까지 실패로 만들지 않는다. 공고 자체와 내 결과를 못 읽으면 화면이 할 말이 없어 던진다(error 경계).
 */
import type {
  AuctionRosterV1Response,
  AuctionV1Response,
  OpenAuction
} from '@eatbid/contracts/api/v1/auctions';
import type {
  AuctionLedgerRowWire,
  MyAuctionBidValuesV1Response
} from '@eatbid/contracts/api/v1/me';

import type {
  BusinessAuctionLedgerRead,
  MyAuctionOutcomeRead,
  MyBusinessesRead
} from '@/api/account/server';
import type { AuctionRead, AuctionRosterRead, OpenAuctionListRead } from '@/api/auctions/server';
import type { OpenAuctionListInput } from '@/api/auctions';
import type { WinnerLineView } from '@/entities/organization-bidders/utils/winners-view';
import { formatCount } from '@/shared/lib/number-format';

import { presentPast, presentWinners } from './_past/utils/present-past';
import type { PastAwardsView } from './_past/utils/past-view';
import { presentFloorSpread } from './_post/utils/present-floor-spread';
import { presentMyResults, presentWaitingResults } from './_post/utils/present-my-results';
import { presentRoster } from './_post/utils/present-roster';
import { presentValuePlace } from './_post/utils/present-value-place';
import type { PostBodyView, RosterView } from './_post/utils/post-view';
import { presentValueRail } from './_pre/utils/present-value-rail';
import type { ValueRailView } from './_pre/utils/value-rail-view';
import { auctionOutcome } from './_utils/auction-outcome';
import type { HeadingView, SameDayLine } from './_utils/heading-view';
import { kstClock, kstDate } from './_utils/kst-time';
import { businessRefs, type BusinessRef } from './_utils/my-businesses';
import { presentPostHeading, presentPreHeading } from './_utils/present-heading';
import { areaOf, sameDayFromOpen, sameDayFromPast } from './_utils/present-same-day';

interface Common {
  readonly auctionId: string;
  readonly heading: HeadingView;
  readonly sameDay: readonly SameDayLine[];
  readonly past: PastAwardsView;
}

export type AuctionScreenView =
  | (Common & {
      readonly kind: 'before-open';
      readonly winners: readonly WinnerLineView[];
      readonly rail: ValueRailView;
    })
  | (Common & {
      readonly kind: 'roster-waiting' | 'roster' | 'failed';
      readonly body: PostBodyView;
    });

export type AuctionView = AuctionScreenView | { readonly kind: 'not-found' };

export interface AuctionDependencies {
  readonly auctionId: string;
  readonly now: string;
  readonly parseId: (auctionId: string) => string;
  readonly readAuction: (input: { readonly auctionId: string }) => Promise<AuctionRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readOutcome: (input: { readonly auctionId: string }) => Promise<MyAuctionOutcomeRead>;
  readonly readBidValues: (input: {
    readonly auctionId: string;
  }) => Promise<MyAuctionBidValuesV1Response>;
  readonly readLedger: (input: {
    readonly organizationId: string;
    readonly include: 'winner';
  }) => Promise<BusinessAuctionLedgerRead>;
  readonly readRoster: (input: { readonly auctionId: string }) => Promise<AuctionRosterRead>;
  readonly readOpenAuctions: (input: OpenAuctionListInput) => Promise<OpenAuctionListRead>;
}

/** 판 하나를 위한 조회의 실패는 그 판만 비운다. */
async function settle<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

function ledgerRows(read: BusinessAuctionLedgerRead | null): readonly AuctionLedgerRowWire[] {
  return read?.kind === 'ledger' ? read.response.rows : [];
}

/** 열린 공고 줄은 마감 날 학교 이름으로 찾는다 — 이 공고의 참가제한지역과 같은 날 이 학교 공고가 거기서만 온다. */
async function readOpenRows(
  auction: AuctionV1Response,
  dependencies: AuctionDependencies
): Promise<readonly OpenAuction[]> {
  const deadline = auction.schedule.deadlineAt;
  const organization = auction.organization;
  if (deadline === null || organization === null || organization.name === null) return [];
  const read = await settle(
    dependencies.readOpenAuctions({
      q: organization.name.slice(0, 64),
      closesOn: kstDate(deadline)
    })
  );
  if (read?.kind !== 'page') return [];
  return read.response.auctions.filter(
    (row) => row.organization?.organizationId === organization.organizationId
  );
}

function businessesOf(read: MyBusinessesRead | null): readonly BusinessRef[] {
  return read?.kind === 'businesses' ? businessRefs(read.response) : [];
}

function railOf(
  read: MyBusinessesRead | null,
  values: MyAuctionBidValuesV1Response | null
): ValueRailView {
  if (read === null || read.kind === 'unread') return { kind: 'unread' };
  if (read.kind === 'forbidden') return { kind: 'forbidden' };
  if (values === null)
    return read.response.businesses.length === 0 ? { kind: 'no-business' } : { kind: 'unread' };
  return presentValueRail(businessRefs(read.response), values);
}

async function loadBeforeOpen(
  auction: AuctionV1Response,
  dependencies: AuctionDependencies,
  reads: {
    readonly businesses: MyBusinessesRead | null;
    readonly ledger: readonly AuctionLedgerRowWire[];
  }
): Promise<AuctionScreenView> {
  const [openRows, values] = await Promise.all([
    readOpenRows(auction, dependencies),
    settle(dependencies.readBidValues({ auctionId: auction.identity.auctionId }))
  ]);
  const mine = openRows.find((row) => row.auctionAttemptId === auction.identity.auctionId) ?? null;
  const businesses = businessesOf(reads.businesses);
  const past = presentPast({
    auction,
    ledgerRows: reads.ledger,
    businesses,
    asOf: dependencies.now,
    area: areaOf(mine),
    includeThis: false
  });
  return {
    kind: 'before-open',
    auctionId: auction.identity.auctionId,
    heading: presentPreHeading({ auction, open: mine, now: dependencies.now }),
    sameDay: sameDayFromOpen(openRows, auction.identity.auctionId),
    past,
    winners: presentWinners(past.rows),
    rail: railOf(reads.businesses, values)
  };
}

function observedRoster(read: AuctionRosterRead | null): AuctionRosterV1Response | null {
  return read?.kind === 'roster' ? read.response : null;
}

export async function loadAuction(dependencies: AuctionDependencies): Promise<AuctionView> {
  let auctionId: string;
  try {
    auctionId = dependencies.parseId(dependencies.auctionId);
  } catch {
    return { kind: 'not-found' };
  }
  const read = await dependencies.readAuction({ auctionId });
  if (read.kind === 'not-found') return { kind: 'not-found' };
  const auction = read.response;
  const [businesses, outcomeRead, ledgerRead] = await Promise.all([
    settle(dependencies.readBusinesses()),
    dependencies.readOutcome({ auctionId }),
    auction.organization === null
      ? Promise.resolve(null)
      : settle(
          dependencies.readLedger({
            organizationId: auction.organization.organizationId,
            include: 'winner'
          })
        )
  ]);
  if (outcomeRead.kind === 'not-found') return { kind: 'not-found' };
  const outcome = outcomeRead.response;
  const ledger = ledgerRows(ledgerRead);
  if (outcome.state === 'not-opened')
    return loadBeforeOpen(auction, dependencies, { businesses, ledger });

  const refs = businessesOf(businesses);
  const past = presentPast({
    auction,
    ledgerRows: ledger,
    businesses: refs,
    asOf: dependencies.now,
    area: null,
    includeThis: true
  });
  const sameDay = sameDayFromPast(past, ledger, outcome.openedAt);
  if (outcome.state === 'roster-pending') {
    return {
      kind: 'roster-waiting',
      auctionId,
      heading: presentPostHeading({
        auction,
        openedAt: outcome.openedAt,
        winnerName: null,
        winning: null,
        floor: null,
        roster: null
      }),
      sameDay,
      past,
      body: {
        kind: 'roster-waiting',
        expectedText: `${kstClock(outcome.rosterExpectedAt)}쯤 명단이 나와요`,
        mine: presentWaitingResults(refs, outcome.businessIds)
      }
    };
  }

  const roster = observedRoster(await settle(dependencies.readRoster({ auctionId })));
  const thisRow = ledger.find((row) => row.auctionId === auctionId) ?? null;
  const entries =
    auctionOutcome({ auction, ledger: thisRow, roster, now: dependencies.now }).entries ?? [];
  const floor = outcome.floor?.rate.value ?? null;
  const winning =
    outcome.outcome.state === 'awarded' ? (outcome.outcome.winning?.rate.value ?? null) : null;
  const rosterView: RosterView | null =
    entries.length === 0
      ? null
      : presentRoster({
          entries,
          businesses: refs,
          baseAmount: auction.pricing.baseAmount.amount,
          floor,
          winning
        });
  const winnerName = rosterView?.above.find((row) => row.resultText === '낙찰')?.name ?? null;
  const mine = presentMyResults(refs, outcome);
  const heading = presentPostHeading({
    auction,
    openedAt: outcome.openedAt,
    winnerName,
    winning,
    floor,
    roster: rosterView
  });
  if (outcome.outcome.state !== 'awarded') {
    return {
      kind: 'failed',
      auctionId,
      heading,
      sameDay,
      past,
      body: {
        kind: 'failed',
        title:
          outcome.outcome.state === 'failed' ? '유찰된 공고예요' : '결과를 아직 가리지 못했어요',
        detail: rosterView === null ? null : `참여 ${formatCount(entries.length, '곳')}`,
        roster: rosterView,
        mine
      }
    };
  }
  return {
    kind: 'roster',
    auctionId,
    heading,
    sameDay,
    past,
    body: {
      kind: 'roster',
      place: presentValuePlace({ businesses: refs, outcome, entries }),
      spread:
        floor === null || entries.length === 0
          ? null
          : presentFloorSpread({ entries, floor, businesses: refs }),
      roster: rosterView,
      mine
    }
  };
}
