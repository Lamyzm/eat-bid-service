/**
 * @module 책임: 담은 업체마다 목록과 위 칸이 적을 글을 한 번만 만들고, 지역과 품목이 같은 이웃을 한 묶음으로 잇는다(#1689).
 */
import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';
import { seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';
import { UNNAMED_FIRM } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import { areaNames, firmPlaces } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';
import { dateText } from '@/shared/lib/kst-text';
import { formatCount } from '@/shared/lib/number-format';

import { holderOf, nextStepOf, type Holder, type NextStep } from './call-standing';
import { contactText, type ContactText } from './contact-text';

export interface CallFirm {
  readonly id: string;
  readonly name: string;
  readonly firm: OperatorCallFirm;
  /** `대전 김치류·곡류`. 세는 기간 안에 투찰한 공고가 없으면 그렇게 적는다. */
  readonly placeText: string;
  /**
   * 함께 모으는 지역과 품목이다. 서버가 목록을 모으는 규칙과 같다: 지역을 알고 품목이 하나로 정해진 업체만, 첫 품목으로 모은다. 모르면 null이고 혼자 선다.
   */
  readonly seat: { readonly key: string; readonly name: string } | null;
  readonly contact: ContactText;
  readonly holder: Holder;
  readonly next: NextStep;
  /** 이 지역·품목의 고객 이름이다. 없으면 null이다. */
  readonly seatCustomers: string | null;
}

export const NO_RECORD = '투찰 기록 없음';

/** 이름 둘까지 적고 나머지는 수로 말한다. */
export function namesText(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  const shown = names.slice(0, 2).join(', ');
  return names.length > 2 ? `${shown} 외 ${formatCount(names.length - 2, '곳')}` : shown;
}

export function customersText(firm: Pick<OperatorCallFirm, 'seatCustomers'>): string | null {
  return namesText(firm.seatCustomers.map(({ name }) => seatCustomerName(name)));
}

type RecordFirms = OperatorCallFirm['seatRecordFirms'];

/** 가장 최근에 기록을 받은 업체와 그날이다: `예시푸드 12월 30일 외 2곳`. 없으면 null이다. */
export function recordFirmsText(firms: RecordFirms): string | null {
  const [latest, ...others] = firms.toSorted((left, right) =>
    right.sentOn.localeCompare(left.sentOn)
  );
  if (latest === undefined) return null;
  // 좁은 칸에서 `12월`과 `28일`이 두 줄로 나뉘지 않게 날짜 안의 빈칸을 붙인다.
  const sentOn = dateText(latest.sentOn).replace(' ', '\u00a0');
  const text = `${latest.supplierLabel ?? UNNAMED_FIRM} ${sentOn}`;
  return others.length === 0 ? text : `${text} 외 ${formatCount(others.length, '곳')}`;
}

export function presentCallFirm(
  firm: OperatorCallFirm,
  context: Pick<OperatorCallListV1Response, 'today' | 'me' | 'callers' | 'areas'>,
  names: ReadonlyMap<string, string> = areaNames(context.areas)
): CallFirm {
  const placed = firm.listed === null ? null : firmPlaces(firm.listed, names);
  const first = placed?.places[0];
  return {
    id: firm.supplierPartyId,
    name: firm.supplierLabel ?? UNNAMED_FIRM,
    firm,
    placeText: placed?.text ?? NO_RECORD,
    seat:
      first === undefined || first.areaCodeValueId === null || firm.listed?.items.kind !== 'known'
        ? null
        : { key: first.key, name: first.name },
    contact: contactText(firm, context.today),
    holder: holderOf(firm, context),
    next: nextStepOf(firm, context),
    seatCustomers: customersText(firm)
  };
}

export function presentCallList(response: OperatorCallListV1Response): readonly CallFirm[] {
  const names = areaNames(response.areas);
  return response.firms.map((firm) => presentCallFirm(firm, response, names));
}

/** 화면에서 이어 서는 업체들이다. 둘 이상이면 지역·품목 이름을 머리에 적는다. */
export interface SeatBlock {
  /** 이 묶음의 첫 업체가 목록에서 몇 번째인지다(1부터). */
  readonly from: number;
  readonly firms: readonly CallFirm[];
}

export function seatBlocks(firms: readonly CallFirm[]): readonly SeatBlock[] {
  const blocks: { from: number; firms: CallFirm[] }[] = [];
  firms.forEach((firm, index) => {
    const last = blocks.at(-1);
    if (last !== undefined && firm.seat !== null && last.firms[0]?.seat?.key === firm.seat.key) {
      last.firms.push(firm);
    } else blocks.push({ from: index + 1, firms: [firm] });
  });
  return blocks;
}

/** 묶음의 업체들이 저마다 아는 기록 받은 업체를 겹치지 않게 모은다. */
export function blockRecordText(firms: readonly CallFirm[]): string | null {
  const unique = new Map(
    firms.flatMap(({ firm }) => firm.seatRecordFirms.map((sent) => [sent.supplierPartyId, sent]))
  );
  return recordFirmsText([...unique.values()]);
}
