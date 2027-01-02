/**
 * @module 책임: 업체 한 곳 화면을 조립한다. 머리 아래에 낙찰과 다음 순위의 색 칸, 연락에 쓰는 판들, 최근 투찰 공고 표를 놓고, 다른 업체를 찾는 막대는 맨
 * 아래에 둔다(admin-ia spec §1.4, #712, #1176, #1689).
 */
import { Temporal } from '@eatbid/domain';
import type { ReactNode } from 'react';

import type {
  OperatorFirmLedgerRead,
  OperatorFirmPhonesV1Response,
  OperatorFirmV1Response
} from '@/api/operator';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { AwardTile } from '@/app/(admin)/admin/firms/_listed-firm/components/award-tile';
import { NextRankTile } from '@/app/(admin)/admin/firms/_listed-firm/components/next-rank-tile';
import { periodName } from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import { PhonePanel } from '@/app/(admin)/admin/firms/_phone/components/phone-panel';
import { phoneLinksOf } from '@/app/(admin)/admin/firms/_phone/utils/phone-links';
import { firmName } from '@/capabilities/operator-firm-browse';
import { PageFrame } from '@/shared/ui/page-frame';

import { FirmColumns } from '@/app/(admin)/admin/firms/[supplierPartyId]/_components/firm-columns';
import { FirmHead } from './firm-head';
import { FirmOperations } from './firm-operations';
import { LedgerTable } from './ledger-table';

const TITLE_ID = 'firm-title';

interface FirmScreenProps {
  readonly firm: OperatorFirmV1Response;
  readonly sheet: OperatorCallSheetV1Response;
  /** 읽지 못했으면 null이고 번호 판이 다시 읽는다. */
  readonly phones: OperatorFirmPhonesV1Response | null;
  readonly ledger: OperatorFirmLedgerRead | null;
  /** 다른 업체를 찾는 막대다. */
  readonly tools: ReactNode;
}

export function FirmScreen({ firm, sheet, phones, ledger, tools }: FirmScreenProps) {
  const today = Temporal.PlainDate.from(sheet.today);
  const counted = {
    periodName: sheet.period === null ? null : periodName(sheet.period),
    listed: sheet.firm.listed
  };
  return (
    <PageFrame width='panels' labelledBy={TITLE_ID} slot='admin-firm' className='gap-4 pt-5'>
      <FirmHead titleId={TITLE_ID} initialFirm={firm} initialSheet={sheet} />
      <FirmColumns
        tiles={
          <>
            <AwardTile {...counted} />
            <NextRankTile {...counted} />
          </>
        }
        operations={
          <FirmOperations
            initialFirm={firm}
            initialSheet={sheet}
            phones={
              <PhonePanel
                supplierPartyId={firm.firm.supplierPartyId}
                name={firmName(firm.firm)}
                initialPhones={phones}
                links={phoneLinksOf(firm, sheet.firm, sheet.areas)}
              />
            }
          />
        }
        ledger={
          <LedgerTable supplierPartyId={firm.firm.supplierPartyId} ledger={ledger} today={today} />
        }
      />
      {tools}
    </PageFrame>
  );
}
