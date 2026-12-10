/** @module 책임: 수집 관제 보드 맨 위에 평가기 마지막 실행·열린 위반 수·긴급·주의 수를 라벨+값 칸으로 그린다(#576). */
import type { CollectionBoardV1Response } from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';

import { FactBand, FactCell } from '@/app/(admin)/admin/collection/_components/fact-cell';
import { agoText, clockText } from '@/app/(admin)/admin/collection/_utils/present-collection';

/**
 * 긴급·주의 수는 목록에서 센다. 계약에는 전체 수만 있어 위반이 상한을 넘으면 보이는 것 중의 수라 라벨이 그렇게 말한다.
 * 색은 위반의 심각도에서만 온다 — 평가기 시각이 오래돼도 화면은 칠하지 않는다.
 */
export function SummaryBand({ board }: { readonly board: CollectionBoardV1Response }) {
  const critical = board.openViolations.filter((item) => item.severity === 'critical').length;
  const normal = board.openViolations.length - critical;
  const truncated = board.openViolationTotal > board.openViolations.length;
  return (
    <FactBand label='수집 요약'>
      <FactCell
        label='평가기 마지막 실행'
        value={
          board.lastEvaluationAt === null
            ? '기록 없음'
            : agoText(board.lastEvaluationAt, board.observedAt)
        }
        note={board.lastEvaluationAt === null ? undefined : clockText(board.lastEvaluationAt)}
      />
      <FactCell label='열린 위반' value={formatCount(board.openViolationTotal)} />
      {truncated ? (
        <FactCell label='보이는 위반' value={formatCount(board.openViolations.length)} />
      ) : null}
      <FactCell
        label={truncated ? '보이는 것 중 긴급' : '긴급'}
        value={formatCount(critical)}
        valueClassName={critical > 0 ? 'text-danger' : undefined}
      />
      <FactCell
        label={truncated ? '보이는 것 중 주의' : '주의'}
        value={formatCount(normal)}
        valueClassName={normal > 0 ? 'text-caution' : undefined}
      />
    </FactBand>
  );
}
