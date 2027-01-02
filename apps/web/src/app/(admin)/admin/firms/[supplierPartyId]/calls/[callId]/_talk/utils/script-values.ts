/** @module 책임: 통화하는 업체의 사실을 대본의 빈자리에 넣을 말로 바꾼다. 담당자가 그대로 소리 내어 읽는 글이다(#1693). */
import type { OperatorFirmPhoneSource } from '@/api/operator';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import type { ScriptValues } from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { monthNumber } from '@/shared/lib/kst-text';
import { formatCount, formatWonAmount } from '@/shared/lib/number-format';

import { phoneSourceText } from '@/app/(admin)/admin/firms/[supplierPartyId]/_firm/utils/phone-source';

/** `○○에서 번호를 보고`처럼 읽는다. 고를 때의 이름(`인터넷 검색`)은 소리 내어 읽으면 어색한 것만 바꾼다. */
function spokenSource(source: OperatorFirmPhoneSource): string {
  switch (source.kind) {
    case 'web-search':
      return '인터넷';
    case 'website':
      return '홈페이지';
    default:
      return phoneSourceText(source);
  }
}

function closestName(closest: NonNullable<OperatorCallSheetV1Response['closestNextRank']>): string {
  const month = `${monthNumber(closest.openedOn)}월`;
  return closest.organizationLabel === null
    ? `${month} 공고`
    : `${month} ${closest.organizationLabel} 공고`;
}

export function scriptValues(sheet: OperatorCallSheetV1Response): ScriptValues {
  const { firm, closestNextRank: closest } = sheet;
  const source = firm.phone?.source ?? null;
  return {
    '담당자 이름': sheet.callers.find((caller) => caller.principalId === sheet.me)?.name ?? null,
    '번호 출처': source === null ? null : spokenSource(source),
    '업체 이름': firm.supplierLabel,
    '바로 다음 순위 건수': firm.listed === null ? null : formatCount(firm.listed.nextRankCount),
    '가장 가까웠던 공고': closest === null ? null : closestName(closest),
    '그 공고의 금액 차이': closest === null ? null : formatWonAmount(closest.gapAmount.amount)
  };
}
