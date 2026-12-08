/**
 * @module 책임: 기관별 장부 줄(공고 × 사업장)을 공고 하나로 모으고, 개찰 시각을 KST 날짜로 옮긴다. 학교 화면의 머리 칸·그래프·지난
 * 공고가 같은 공고 묶음에서 세게 해 머리의 `공고 N건`과 표 줄 수가 어긋나지 않게 한다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

const KST = 'Asia/Seoul';

/** 원본 업체로 이어진 내 사업장이다. 이름은 eaT 명단의 업체명이고, 없으면 등록 순번으로 부른다(결과 화면과 같은 규칙). */
export interface SchoolBusiness {
  readonly businessId: string;
  readonly name: string;
}

/** 공고 하나다. 공고 사실(하한선·낙찰·참여 수)은 어느 사업장 줄로 읽어도 같으므로 첫 줄을 쓴다. */
export interface SchoolAuction {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly openedOn: Temporal.PlainDate;
  readonly row: AuctionLedgerRowWire;
  /** 사업장 id → 그 사업장의 줄이다. */
  readonly byBusiness: ReadonlyMap<string, AuctionLedgerRowWire>;
}

/** 개찰 시각의 KST 날짜다. */
export function kstDate(openedAt: string): Temporal.PlainDate {
  return Temporal.Instant.from(openedAt).toZonedDateTimeISO(KST).toPlainDate();
}

/** 최근 개찰이 위다. 같은 시각이면 공고 id 순서로 닫는다. */
export function gatherAuctions(rows: readonly AuctionLedgerRowWire[]): readonly SchoolAuction[] {
  const gathered = new Map<
    string,
    { row: AuctionLedgerRowWire; byBusiness: Map<string, AuctionLedgerRowWire> }
  >();
  for (const row of rows) {
    const entry = gathered.get(row.auctionId) ?? { row, byBusiness: new Map() };
    entry.byBusiness.set(row.businessId, row);
    gathered.set(row.auctionId, entry);
  }
  return [...gathered.values()]
    .map(({ row, byBusiness }) => ({
      auctionId: row.auctionId,
      openedAt: row.openedAt,
      openedOn: kstDate(row.openedAt),
      row,
      byBusiness
    }))
    .toSorted((left, right) => {
      const order = Temporal.Instant.compare(
        Temporal.Instant.from(right.openedAt),
        Temporal.Instant.from(left.openedAt)
      );
      return order !== 0 ? order : left.auctionId.localeCompare(right.auctionId);
    });
}

/** 장부 창의 달 목록이다(양끝 포함). */
export function windowMonths(window: {
  readonly fromMonth: string;
  readonly throughMonth: string;
}): readonly Temporal.PlainYearMonth[] {
  const from = Temporal.PlainYearMonth.from(window.fromMonth);
  const through = Temporal.PlainYearMonth.from(window.throughMonth);
  const months: Temporal.PlainYearMonth[] = [];
  for (
    let month = from;
    Temporal.PlainYearMonth.compare(month, through) <= 0;
    month = month.add({ months: 1 })
  )
    months.push(month);
  return months;
}

/** `2026년 1월~12월`, 해를 넘으면 `2025년 12월~2026년 11월`. */
export function windowText(months: readonly Temporal.PlainYearMonth[]): string {
  const first = months[0];
  const last = months.at(-1);
  if (first === undefined || last === undefined) return '';
  const head = `${first.year}년 ${first.month}월`;
  if (first.equals(last)) return head;
  return first.year === last.year
    ? `${head}~${last.month}월`
    : `${head}~${last.year}년 ${last.month}월`;
}
