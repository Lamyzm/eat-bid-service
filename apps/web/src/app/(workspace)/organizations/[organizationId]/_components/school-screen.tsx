/**
 * @module 책임: 학교 화면의 상태(학교·사업장 없음·원본 업체에 이어진 사업장 없음·조회 실패)를 하나씩 그린다. 학교는 위에서부터 머리
 * 칸, 공고별 낙찰 값 그래프, 지난 공고 표, eatbid 값 띠 순서다. 없는 학교는 route가 `notFound()`로 보낸다.
 */
import { ForbiddenNotice } from '@/capabilities/account';
import {
  NoBusinessNotice,
  UnobservedFirmNotice
} from '@/entities/business/components/business-notices';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { SchoolRatePanel } from '../_chart/components/school-rate-panel';
import { EatbidBand } from '../_eatbid/components/eatbid-band';
import { SchoolNotices } from '../_notices/components/school-notices';
import { BusinessPicker } from '../_summary/components/business-picker';
import { SchoolSummary } from '../_summary/components/school-summary';
import type { SchoolBoard, SchoolView } from '../load-school-page';
import { SchoolFrame } from './school-frame';

function Board({ board }: { readonly board: SchoolBoard }) {
  return (
    <>
      <SchoolSummary view={board.summary} />
      {board.summary.noticeCount === 0 ? (
        <EmptyState title='지난 12달 개찰한 공고가 없어요.' />
      ) : (
        <>
          <SchoolRatePanel input={board.chart} windowText={board.summary.windowText} />
          <SchoolNotices lines={board.notices} windowText={board.summary.windowText} />
          <EatbidBand lines={board.eatbid} windowText={board.summary.windowText} />
        </>
      )}
    </>
  );
}

export function SchoolScreen({
  view
}: {
  readonly view: Exclude<SchoolView, { kind: 'not-found' }>;
}) {
  if (view.kind === 'ready')
    return (
      <SchoolFrame
        title={view.name ?? '학교'}
        aside={view.choices.length > 1 ? <BusinessPicker choices={view.choices} /> : null}
      >
        <Board board={view} />
      </SchoolFrame>
    );
  if (view.kind === 'no-business')
    return (
      <SchoolFrame title='학교'>
        <NoBusinessNotice />
      </SchoolFrame>
    );
  if (view.kind === 'forbidden')
    return (
      <SchoolFrame title='학교'>
        <ForbiddenNotice />
      </SchoolFrame>
    );
  if (view.kind === 'unlinked')
    return (
      <SchoolFrame title='학교'>
        <UnobservedFirmNotice />
      </SchoolFrame>
    );
  return (
    <SchoolFrame title='학교'>
      <ReadFailure subject='학교' />
    </SchoolFrame>
  );
}
