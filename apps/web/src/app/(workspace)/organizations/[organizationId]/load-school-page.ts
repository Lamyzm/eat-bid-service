/**
 * @module 책임: 학교 route에서 두 조회(등록 사업장·기관별 공고 장부)를 주입받아 실행하고, 없는 학교·사업장 없음·연결된 사업장 없음·
 * 조회 실패·학교(머리 칸·그래프·지난 공고·eatbid 값 띠)를 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 실패를 던지지 않고 상태로 돌려주는 이유는
 * 상태마다 사용자가 할 일이 달라서다. 장부는 서버가 정한 지난 12달(이번 달 포함) 창 하나다.
 */
import type { MyBusinessesRead, BusinessAuctionLedgerRead } from '@/api/account/server';
import type { RateChartInput } from '@/entities/rate-chart/utils/present-rate-chart';

import { presentSchoolChart } from './_chart/utils/present-school-chart';
import { presentEatbidBand, type EatbidBandLine } from './_eatbid/utils/present-eatbid-band';
import {
  presentSchoolNotices,
  type SchoolNoticeLine
} from './_notices/utils/present-school-notices';
import {
  businessChoices,
  presentSchoolSummary,
  type BusinessChoice,
  type SchoolSummaryView
} from './_summary/utils/present-school-summary';
import {
  gatherAuctions,
  windowMonths,
  windowText,
  type SchoolBusiness
} from './_utils/school-auctions';
import type { SchoolSearch } from './_utils/school-search';

export interface SchoolBoard {
  readonly kind: 'ready';
  /** 학교 이름이다. 지난 12달 공고가 없으면 이름을 알 길이 없어 null이다. */
  readonly name: string | null;
  readonly choices: readonly BusinessChoice[];
  readonly summary: SchoolSummaryView;
  readonly chart: RateChartInput;
  readonly notices: readonly SchoolNoticeLine[];
  readonly eatbid: readonly EatbidBandLine[];
}

export type SchoolView =
  | SchoolBoard
  | { readonly kind: 'not-found' }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed' };

interface Dependencies {
  readonly organizationId: string;
  readonly search: SchoolSearch;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  /** 지난 공고 줄에 낙찰 업체 이름이 있어야 하므로 `include: 'winner'`로 읽는다. */
  readonly readLedger: (input: {
    readonly organizationId: string;
    readonly include: 'winner';
  }) => Promise<BusinessAuctionLedgerRead>;
}

/** 주소의 기관 id는 선행 0 없는 양의 10진 정수다(ADR 0018). 그 밖은 없는 학교다. */
const ORGANIZATION_ID = /^[1-9]\d{0,18}$/;

function linkedBusinesses(
  read: Extract<MyBusinessesRead, { kind: 'businesses' }>
): SchoolBusiness[] {
  return read.response.businesses.flatMap((business, index) =>
    business.supplier.kind === 'linked'
      ? [
          {
            businessId: business.businessId,
            name: business.supplierLabel ?? `${index + 1}번 사업장`
          }
        ]
      : []
  );
}

function present(
  dependencies: Dependencies,
  businesses: readonly SchoolBusiness[],
  ledger: Extract<BusinessAuctionLedgerRead, { kind: 'ledger' }>['response']
): SchoolBoard {
  const selected =
    businesses.find((business) => business.businessId === dependencies.search.firm) ??
    businesses[0]!;
  const ids = new Set(businesses.map((business) => business.businessId));
  const auctions = gatherAuctions(ledger.rows.filter((row) => ids.has(row.businessId)));
  const months = windowMonths(ledger.window);
  const name = auctions[0]?.row.organization.label ?? null;
  return {
    kind: 'ready',
    name,
    choices: businessChoices(dependencies.organizationId, businesses, selected),
    summary: presentSchoolSummary(auctions, selected, windowText(months)),
    chart: presentSchoolChart(auctions, months, selected.businessId, name ?? '학교'),
    notices: presentSchoolNotices(auctions, businesses, months.at(-1)?.year ?? 0),
    eatbid: presentEatbidBand(auctions, businesses)
  };
}

export async function loadSchoolPage(dependencies: Dependencies): Promise<SchoolView> {
  if (!ORGANIZATION_ID.test(dependencies.organizationId)) return { kind: 'not-found' };
  try {
    const listed = await dependencies.readBusinesses();
    if (listed.kind === 'forbidden') return { kind: 'forbidden' };
    if (listed.kind !== 'businesses') return { kind: 'failed' };
    if (listed.response.businesses.length === 0) return { kind: 'no-business' };
    const read = await dependencies.readLedger({
      organizationId: dependencies.organizationId,
      include: 'winner'
    });
    if (read.kind === 'not-found') return { kind: 'not-found' };
    if (read.kind === 'forbidden') return { kind: 'forbidden' };
    // 장부가 원본 업체로 이어졌다고 본 사업장만 줄이 있다. 목록과 장부 사이에 바뀐 사업장은 장부 쪽을 따른다.
    const linkedInLedger = new Set(
      read.response.businesses.flatMap((business) => (business.linked ? [business.businessId] : []))
    );
    const businesses = linkedBusinesses(listed).filter((business) =>
      linkedInLedger.has(business.businessId)
    );
    if (businesses.length === 0) return { kind: 'unlinked' };
    return present(dependencies, businesses, read.response);
  } catch {
    return { kind: 'failed' };
  }
}
