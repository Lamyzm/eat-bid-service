/**
 * @module 책임: 지역 요약 판 — 공고·학교 수, 보통 참여, 하한미달, 이 지역만 연 공고, 함께 연 공고, 시도 전체를 연 공고 칸 — 을 요약 상자 하나로 그린다. 답
 * 숫자(낙찰 값 가운데)는 그림 판 머리에 둔다(32 숫자는 화면에 하나).
 */
import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import type { AreaFigureText } from '@/entities/area-figure/utils/area-figure';
import { Card } from '@/shared/ui/card';
import { StatStrip } from '@/shared/ui/stat-strip';

export function AreaSummary({
  stats
}: {
  readonly stats: readonly { readonly term: string; readonly detail: AreaFigureText }[];
}) {
  return (
    <Card variant='kit' className='gap-2 p-5'>
      <h3 id='area-summary-title' className='text-label font-bold text-ink-1'>
        요약
      </h3>
      <StatStrip
        items={stats.map((stat) => ({
          term: stat.term,
          detail: <AreaFigure figure={stat.detail} />
        }))}
      />
    </Card>
  );
}
