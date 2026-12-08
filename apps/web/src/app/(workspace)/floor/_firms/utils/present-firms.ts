/**
 * @module 책임: 지역 업체 셈(넣은 공고·결과 다섯 칸)을 업체 표 줄(넣은 공고, 하한 위 비율, 낙찰 비율)로 옮긴다. 비율 규칙은 성적 화면과
 * 같은 `ratioOf`라 같은 업체가 두 화면에서 같은 %다. 내 사업장은 남과 견주는 기준이라 서버 순서와 상관없이 맨 위에 둔다.
 */
import type { AreaAnalysisFirmWire } from '@eatbid/contracts/api/v1/me';

import { ratioOf, type Ratio } from '@/entities/auction-ledger/utils/ledger-ratio';

export interface FirmRow {
  readonly key: string;
  /** eaT 명단의 업체명이다. 관측되지 않았으면 `모름`이다. 내 사업장은 사업장 이름이다. */
  readonly name: string;
  readonly mine: boolean;
  readonly submitted: number;
  /** 하한 위(낙찰 포함) / 하한 위 + 하한미달. 유찰·결과 모름은 분모에 넣지 않는다. */
  readonly above: Ratio;
  /** 낙찰 / 하한 위. */
  readonly won: Ratio;
}

export function presentFirms(
  firms: readonly AreaAnalysisFirmWire[],
  myName: string
): readonly FirmRow[] {
  const ordered = [...firms.filter((firm) => firm.mine), ...firms.filter((firm) => !firm.mine)];
  return ordered.map((firm) => {
    const above = firm.won + firm.above;
    return {
      key: firm.supplierPartyId,
      name: firm.mine ? myName : (firm.label ?? '모름'),
      mine: firm.mine,
      submitted: firm.submitted,
      above: ratioOf(above, above + firm.below),
      won: ratioOf(firm.won, above)
    };
  });
}
