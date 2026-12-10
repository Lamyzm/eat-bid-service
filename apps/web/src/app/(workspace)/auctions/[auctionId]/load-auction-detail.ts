/**
 * @module 책임: 공고 상세의 조회(공고·등록 사업장·기관 장부·명단·개찰 전 사업장 값·사업장별 장부·학교·같은 지역 품목 비교 층)를 주입받아 실행하고,
 * 공고 결과 하나에서 머리·사실 판·사업장 값·값이 놓인 자리·근거 줄·명단 표·비슷한 공고 판을 만든다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 공고 조회만 화면의 전제다 — 사업장·장부·명단은
 * 곁가지라 읽지 못하면 그 판만 비우고(`모름`) 공고 사실은 그대로 보인다.
 */
import type { AuctionRosterV1Response, AuctionV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import type {
  BusinessAuctionLedgerRead,
  BusinessBidValueRead,
  MyBusinessesRead
} from '@/api/account/server';
import type {
  AuctionItemCellsRead,
  AuctionRead,
  AuctionRosterRead
} from '@/api/auctions/server';
import { shownRate } from '@/entities/auction-ledger/utils/ledger-result';

import { presentCellsPanel, type CellsPanelView } from './_cells/utils/present-cells';
import {
  presentFacts,
  presentHead,
  type DetailHead,
  type FactsView
} from './_facts/utils/present-facts';
import { presentPlace, type PlaceView } from './_place/utils/present-place';
import { presentRoster, type RosterView } from './_roster/utils/present-roster';
import { auctionOutcome, type Phase } from './_utils/auction-outcome';
import { basisWindow, presentBasis, type BasisView } from './_values/utils/present-basis';
import {
  presentValues,
  type BusinessValueRow,
  type LinkedBusiness
} from './_values/utils/present-values';

export type RosterSection =
  | { readonly kind: 'table'; readonly view: RosterView }
  | { readonly kind: 'waiting' }
  | { readonly kind: 'failed' };

export interface AuctionDetailView {
  readonly auctionId: string;
  readonly phase: Phase;
  readonly head: DetailHead;
  readonly facts: FactsView;
  /** 이어진 사업장이 없으면 null이다. */
  readonly values: readonly BusinessValueRow[] | null;
  readonly place: PlaceView | null;
  /** 사업장별 장부를 읽지 못했으면 null이다. */
  readonly score: BasisView | null;
  /** 개찰 전이면 null이다 — 빈 명단 판을 두지 않는다. */
  readonly roster: RosterSection | null;
  /** 비슷한 공고(학교 층과 같은 지역·같은 품목 층)다. 공고가 사라졌으면 null이다. */
  readonly cells: CellsPanelView | null;
}

interface Dependencies {
  readonly parseId: (value: string) => string;
  /** 요청 시각(UTC instant)이다. */
  readonly now: string;
  /** 오늘 KST 날짜(`2026-12-07`)다. */
  readonly today: string;
  /** 주소에서 고른 참가제한지역 코드 값 id다. 고르지 않았으면 null이다. */
  readonly area: string | null;
  readonly readAuction: (input: { readonly auctionId: string }) => Promise<AuctionRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readOrganizationLedger: (input: {
    readonly organizationId: string;
  }) => Promise<BusinessAuctionLedgerRead>;
  readonly readRoster: (input: { readonly auctionId: string }) => Promise<AuctionRosterRead>;
  readonly readBidValue: (input: {
    readonly businessId: string;
    readonly bidNo: string;
  }) => Promise<BusinessBidValueRead>;
  readonly readBusinessLedger: (input: {
    readonly businessId: string;
    readonly fromMonth: string;
    readonly throughMonth: string;
  }) => Promise<BusinessAuctionLedgerRead>;
  readonly readItemCells: (input: {
    readonly auctionId: string;
    readonly area?: string;
  }) => Promise<AuctionItemCellsRead>;
}

/** 곁가지 조회는 실패해도 화면을 막지 않는다. 실패는 null이고 그 판이 `모름`으로 말한다. */
async function settle<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

/** 원본 업체로 이어진 사업장만 장부와 값이 있다. 이름이 관측되지 않았으면 등록 순번으로 부른다(결과 화면과 같은 규칙). */
function linkedBusinesses(read: MyBusinessesRead | null): readonly LinkedBusiness[] {
  if (read === null || read.kind !== 'businesses') return [];
  return read.response.businesses.flatMap((business, index) =>
    business.supplier.kind === 'linked'
      ? [
          {
            businessId: business.businessId,
            name: business.supplierLabel ?? `${index + 1}번 사업장`,
            supplierPartyId: business.supplier.supplierPartyId
          }
        ]
      : []
  );
}

async function readLedgerRows(
  auction: AuctionV1Response,
  auctionId: string,
  dependencies: Dependencies
): Promise<readonly AuctionLedgerRowWire[] | null> {
  const organization = auction.organization;
  if (organization === null) return [];
  const read = await settle(() =>
    dependencies.readOrganizationLedger({ organizationId: organization.organizationId })
  );
  // 이 계정으로 볼 수 없는 장부는 못 읽은 명단과 같이 둔다. 공고 사실은 장부 없이도 보인다.
  if (read === null || read.kind === 'forbidden') return null;
  if (read.kind === 'not-found') return [];
  return read.response.rows.filter((row) => row.auctionId === auctionId);
}

async function readBidValues(
  auction: AuctionV1Response,
  businesses: readonly LinkedBusiness[],
  dependencies: Dependencies
): Promise<ReadonlyMap<string, BusinessBidValueRead>> {
  const bidNo = auction.identity.displayBidNumber;
  if (bidNo === null) return new Map();
  const reads = await Promise.all(
    businesses.map(async (business) => {
      const read = await settle(() =>
        dependencies.readBidValue({ businessId: business.businessId, bidNo })
      );
      return [business.businessId, read] as const;
    })
  );
  return new Map(
    reads.flatMap(([businessId, read]) => (read === null ? [] : [[businessId, read] as const]))
  );
}

/** 근거 줄은 결과 화면 성적 띠와 같은 숫자다. 같은 석 달 장부를 같은 함수로 센다. 하나라도 못 읽으면 줄 전체를 내지 않는다. */
async function readScore(
  businesses: readonly LinkedBusiness[],
  dependencies: Dependencies
): Promise<BasisView | null> {
  if (businesses.length === 0) return null;
  const window = basisWindow(dependencies.today);
  const reads = await Promise.all(
    businesses.map(async (business) => ({
      business,
      read: await settle(() =>
        dependencies.readBusinessLedger({ businessId: business.businessId, ...window })
      )
    }))
  );
  if (reads.some(({ read }) => read === null)) return null;
  const ledgers = reads.flatMap(({ business, read }) =>
    read?.kind === 'ledger' ? [{ ...business, rows: read.response.rows }] : []
  );
  return presentBasis(ledgers, dependencies.today);
}

function rosterSection(
  phase: Phase,
  roster: AuctionRosterV1Response | null,
  view: RosterView | null
): RosterSection | null {
  if (phase === 'before-open') return null;
  if (view !== null) return { kind: 'table', view };
  return roster === null ? { kind: 'failed' } : { kind: 'waiting' };
}

export async function loadAuctionDetail(
  rawId: string,
  dependencies: Dependencies
): Promise<AuctionDetailView | null> {
  let auctionId: string;
  try {
    auctionId = dependencies.parseId(rawId);
  } catch {
    return null;
  }
  const read = await dependencies.readAuction({ auctionId });
  if (read.kind === 'not-found') return null;
  const auction = read.response;
  const area = dependencies.area;
  const [listed, ledgerRows, rosterRead, cellsRead] = await Promise.all([
    settle(dependencies.readBusinesses),
    readLedgerRows(auction, auctionId, dependencies),
    settle(() => dependencies.readRoster({ auctionId })),
    settle(() =>
      dependencies.readItemCells(area === null ? { auctionId } : { auctionId, area })
    )
  ]);
  const businesses = linkedBusinesses(listed);
  const roster = rosterRead?.kind === 'roster' ? rosterRead.response : null;
  const outcome = auctionOutcome({
    auction,
    ledger: ledgerRows?.[0] ?? null,
    roster,
    now: dependencies.now
  });
  const [bidValues, score] = await Promise.all([
    outcome.phase === 'before-open'
      ? readBidValues(auction, businesses, dependencies)
      : Promise.resolve(new Map<string, BusinessBidValueRead>()),
    readScore(businesses, dependencies)
  ]);
  const values =
    businesses.length === 0
      ? null
      : presentValues({
          phase: outcome.phase,
          businesses,
          ledgerRows: ledgerRows ?? [],
          bidValues
        });
  const rosterView =
    outcome.entries === null
      ? null
      : presentRoster({
          entries: outcome.entries,
          mineSuppliers: new Set(businesses.map((business) => business.supplierPartyId)),
          baseAmount: auction.pricing.baseAmount.amount,
          floor: outcome.floor,
          winning: outcome.winning
        });
  return {
    auctionId,
    phase: outcome.phase,
    head: presentHead(auction, outcome),
    facts: presentFacts(auction, outcome),
    values,
    // 개찰 전에는 견줄 하한선·낙찰 값이 없어 그림이 위 값 칸을 되풀이할 뿐이다. 그래서 개찰 뒤에만 그린다.
    place:
      values === null || outcome.phase === 'before-open'
        ? null
        : presentPlace({
            phase: outcome.phase,
            rows: values,
            floor: outcome.floor === null ? null : shownRate(outcome.floor),
            winning: outcome.winning === null ? null : shownRate(outcome.winning),
            winnerName: outcome.winnerName
          }),
    score,
    roster: rosterSection(outcome.phase, rosterRead === null ? null : roster, rosterView),
    cells: presentCellsPanel(cellsRead, auctionId)
  };
}
