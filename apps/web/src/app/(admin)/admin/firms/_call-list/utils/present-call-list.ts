/** @module 책임: 담은 업체들을 목록의 차례대로 적고, 지역과 품목이 같은 이웃을 한 묶음으로 잇고, 번호부터 찾을 업체를 뒤에 따로 모은다(#1689·#1685). */
import type { OperatorCallListV1Response } from '@/api/operator-calls';
import {
  presentCallFirm,
  recordFirmsText,
  type CallFirm
} from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { areaNames } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';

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

export const hasPhone = ({ firms: [first] }: Pick<SeatBlock, 'firms'>): boolean =>
  first !== undefined && first.firm.phone !== null;

/** 전화할 수 있는 업체와 번호부터 찾아야 하는 업체는 지역과 품목이 같아도 묶지 않는다. */
export function seatBlocks(firms: readonly CallFirm[]): readonly SeatBlock[] {
  const blocks: { from: number; firms: CallFirm[] }[] = [];
  firms.forEach((firm, index) => {
    const last = blocks.at(-1);
    if (
      last !== undefined &&
      firm.seat !== null &&
      last.firms[0]?.seat?.key === firm.seat.key &&
      hasPhone(last) === hasPhone({ firms: [firm] })
    ) {
      last.firms.push(firm);
    } else blocks.push({ from: index + 1, firms: [firm] });
  });
  return blocks;
}

/**
 * 서버가 번호부터 찾을 업체를 목록 끝에 모아 준다. 그 끝에 이어진 것만 나눈다. 순서를 바꾸는 사이 다른 담당자가 번호를 지운 업체는 그 자리에 그대로 둔다.
 */
export function splitByPhone(blocks: readonly SeatBlock[]): {
  readonly toCall: readonly SeatBlock[];
  readonly toFind: readonly SeatBlock[];
} {
  const from = blocks.findLastIndex(hasPhone) + 1;
  return { toCall: blocks.slice(0, from), toFind: blocks.slice(from) };
}

/** 묶음의 업체들이 저마다 아는 기록 받은 업체를 겹치지 않게 모은다. */
export function blockRecordText(firms: readonly CallFirm[]): string | null {
  const unique = new Map(
    firms.flatMap(({ firm }) => firm.seatRecordFirms.map((sent) => [sent.supplierPartyId, sent]))
  );
  return recordFirmsText([...unique.values()]);
}
