/**
 * @module 책임: 학교 route에서 여섯 조회(등록 사업장·기관 장부·머리·요약·자주 넣는 업체·열린 공고와 그 값 칸)를 주입받아 실행하고, 없는
 * 학교·사업장 없음·연결된 사업장 없음·권한 없음·조회 실패·학교 판을 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 장부(그림·산점도·표·내 성적의 원천)를 못 읽으면
 * 화면이 할 말이 없어 `failed`이지만, 나머지 칸 하나를 못 읽은 일은 그 칸에서만 말한다 — 칸 하나 때문에 화면 전체가 사라지지 않게 한다.
 */
import type { OpenAuctionListInput } from '@/api/auctions';
import type { OpenAuctionListRead } from '@/api/auctions/server';
import type { BusinessAuctionLedgerRead, MyBusinessesRead } from '@/api/account/server';
import type { OrganizationBiddersRead, OrganizationProfileRead } from '@/api/organizations/server';
import type { MyAuctionBidValuesV1Response } from '@eatbid/contracts/api/v1/me';

import { presentBidders } from './_bidders/utils/present-bidders';
import { presentOpenRow } from './_open/utils/present-open';
import { presentPast, presentWinners } from './_past/utils/present-past';
import { presentAreas, presentHeading } from './_utils/present-heading';
import { gatherAuctions } from './_utils/school-auctions';
import type { OpenNoticesView, SchoolBoard, SchoolBusiness } from './_utils/school-view';

export type SchoolView =
  | SchoolBoard
  | { readonly kind: 'not-found' }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

export interface Dependencies {
  readonly organizationId: string;
  /** 요청 시각이다. 열린 공고의 남은 시간을 센다. */
  readonly now: string;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  /** 지난 공고 줄에 낙찰 업체 이름이 있어야 하므로 `include: 'winner'`로 읽는다. */
  readonly readLedger: (input: {
    readonly organizationId: string;
    readonly include: 'winner';
  }) => Promise<BusinessAuctionLedgerRead>;
  readonly readProfile: (input: {
    readonly organizationId: string;
  }) => Promise<OrganizationProfileRead>;
  readonly readBidders: (input: {
    readonly organizationId: string;
  }) => Promise<OrganizationBiddersRead>;
  readonly readOpenAuctions: (input: OpenAuctionListInput) => Promise<OpenAuctionListRead>;
  readonly readBidValues: (input: {
    readonly auctionId: string;
  }) => Promise<MyAuctionBidValuesV1Response>;
}

/** 주소의 기관 id는 선행 0 없는 양의 10진 정수다(ADR 0018). 그 밖은 없는 학교다. */
const ORGANIZATION_ID = /^[1-9]\d{0,18}$/;

/** 한 학교에 동시에 열린 공고는 몇 건이다. 값 칸 조회가 공고마다 하나라 이 수에서 끊는다. */
const OPEN_LIMIT = 20;

/** 칸 하나의 조회다. 던지면 null로 받아 그 칸만 실패로 그린다. */
async function settle<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch {
    return null;
  }
}

interface LinkedBusiness extends SchoolBusiness {
  readonly supplierPartyId: string;
}

function linkedBusinesses(
  read: Extract<MyBusinessesRead, { kind: 'businesses' }>
): LinkedBusiness[] {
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

async function readOpen(dependencies: Dependencies): Promise<OpenNoticesView> {
  const read = await settle(
    dependencies.readOpenAuctions({
      organization: dependencies.organizationId,
      limit: OPEN_LIMIT
    })
  );
  if (read === null || read.kind !== 'page') return { kind: 'failed' };
  // 서버가 기관으로 거르지만, 거르지 않는 옛 서버와 섞인 배포에서도 다른 학교 공고가 끼지 않게 한 번 더 본다.
  const rows = read.response.auctions.filter(
    (row) => row.organization?.organizationId === dependencies.organizationId
  );
  const values = await Promise.all(
    rows.map((row) => settle(dependencies.readBidValues({ auctionId: row.auctionAttemptId })))
  );
  return {
    kind: 'rows',
    rows: rows.map((row, index) => presentOpenRow(row, values[index] ?? null, dependencies.now))
  };
}

export async function loadOrganization(dependencies: Dependencies): Promise<SchoolView> {
  const { organizationId } = dependencies;
  if (!ORGANIZATION_ID.test(organizationId)) return { kind: 'not-found' };
  const [listed, ledger, profile, bidders, open] = await Promise.all([
    settle(dependencies.readBusinesses()),
    settle(dependencies.readLedger({ organizationId, include: 'winner' })),
    settle(dependencies.readProfile({ organizationId })),
    settle(dependencies.readBidders({ organizationId })),
    readOpen(dependencies)
  ]);
  if (listed === null || listed.kind === 'unread') return { kind: 'failed' };
  if (listed.kind === 'forbidden') return { kind: 'forbidden' };
  if (listed.response.businesses.length === 0) return { kind: 'no-business' };
  if (profile?.kind === 'not-found' || ledger?.kind === 'not-found') return { kind: 'not-found' };
  if (ledger === null) return { kind: 'failed' };
  if (ledger.kind === 'forbidden') return { kind: 'forbidden' };
  // 장부가 원본 업체로 이어졌다고 본 사업장만 줄이 있다. 목록과 장부 사이에 바뀐 사업장은 장부 쪽을 따른다.
  const linkedInLedger = new Set(
    ledger.response.businesses.flatMap((business) => (business.linked ? [business.businessId] : []))
  );
  const linked = linkedBusinesses(listed).filter((business) =>
    linkedInLedger.has(business.businessId)
  );
  if (linked.length === 0) return { kind: 'unlinked' };
  const ids = new Set(linked.map((business) => business.businessId));
  const auctions = gatherAuctions(ledger.response.rows.filter((row) => ids.has(row.businessId)));
  const businesses = linked.map(({ businessId, name }) => ({ businessId, name }));
  const past = presentPast({
    auctions,
    businesses,
    asOf: ledger.response.asOf,
    fromMonth: ledger.response.window.fromMonth
  });
  const profileResponse = profile?.kind === 'profile' ? profile.response : null;
  return {
    kind: 'ready',
    heading: presentHeading(profileResponse, auctions[0]?.row.organization.label ?? null),
    businesses,
    open,
    past,
    winners: presentWinners(past.rows),
    bidders:
      bidders?.kind === 'bidders'
        ? presentBidders(
            bidders.response,
            new Map(linked.map((business) => [business.supplierPartyId, business.name]))
          )
        : { kind: 'failed' },
    areas: presentAreas(profileResponse)
  };
}
