/** @module 책임: 통화하면서 말할 업체의 기록을 그린다. 같은 지역·품목의 고객과 기록을 보낸 업체가 있으면 색 칸 위에 먼저 알린다(#1693). */
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import {
  recordFirmsText,
  type CallFirm
} from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { AwardTile } from '@/app/(admin)/admin/firms/_listed-firm/components/award-tile';
import { NextRankTile } from '@/app/(admin)/admin/firms/_listed-firm/components/next-rank-tile';
import { periodName } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';

import { CallTiles } from './call-frame';

interface FirmFactsProps {
  readonly firm: CallFirm;
  readonly period: OperatorCallSheetV1Response['period'];
}

export function FirmFacts({ firm, period }: FirmFactsProps) {
  const records = recordFirmsText(firm.firm.seatRecordFirms);
  const counted = {
    periodName: period === null ? null : periodName(period),
    listed: firm.firm.listed
  };
  return (
    <>
      {firm.seatCustomers === null && records === null ? null : (
        <div className='rounded-panel bg-panel px-4.5 py-3 text-control font-semibold wrap-anywhere text-caution shadow-panel'>
          {firm.seatCustomers === null ? null : <p>이 지역·품목 고객 · {firm.seatCustomers}</p>}
          {records === null ? null : <p>같은 지역·품목에서 이미 기록을 보낸 업체 · {records}</p>}
        </div>
      )}
      <CallTiles>
        <AwardTile {...counted} />
        <NextRankTile {...counted} />
      </CallTiles>
    </>
  );
}
