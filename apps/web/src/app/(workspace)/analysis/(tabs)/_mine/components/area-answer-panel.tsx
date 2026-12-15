/**
 * @module 책임: 고른 지역 판의 첫 덩이(제목·답 숫자·요약 칸·분포 그림·기준 한 줄)를 그린다.
 */
import { customerStateCopy } from '@eatbid/state-words';

import { AreaFigure } from '@/entities/area-figure/components/area-figure';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Card } from '@/shared/ui/card';
import { StatStrip } from '@/shared/ui/stat-strip';

import type { AreaPaneView } from '../utils/present-area-pane';
import { AreaDistributionSlot } from './area-distribution-slot';

export function AreaAnswerPanel({ pane }: { readonly pane: AreaPaneView }) {
  return (
    <Card variant='kit' className='mine-a gap-5 p-5'>
      <div>
        <h2 id='area-pane-title' className='text-heading font-bold text-ink-1'>
          {pane.title}
        </h2>
        <p className='text-table text-ink-3'>{pane.subtitle}</p>
      </div>
      <div className='flex flex-col gap-1'>
        <h3 className='text-table font-medium text-ink-3'>
          낙찰 값 가운데 · 하한선보다
          {pane.answerSample === null ? null : (
            <b className='font-semibold text-ink-1'> · {pane.answerSample}</b>
          )}
        </h3>
        <AnswerNumber value={pane.answer} />
      </div>
      <StatStrip
        items={pane.stats.map((stat) => ({
          term: stat.term,
          detail: <AreaFigure figure={stat.detail} />
        }))}
      />
      <Distribution pane={pane} />
      {pane.basis === null ? null : (
        <p className='text-table text-ink-3'>{pane.basis} · 출처 eaT 개찰 결과</p>
      )}
    </Card>
  );
}

function Distribution({ pane }: { readonly pane: AreaPaneView }) {
  switch (pane.distribution.kind) {
    case 'chart':
      return (
        <AreaDistributionSlot
          view={pane.distribution.view}
          marksLabel={pane.distribution.marksLabel}
        />
      );
    case 'too-few':
      return (
        <p className='text-table text-ink-3'>
          {pane.distribution.reason}. 그래서 그림은 그리지 않아요.
        </p>
      );
    case 'unread':
      return <p className='text-table text-ink-3'>{customerStateCopy('cell.read-failed', { subject: '그림' }).title}</p>;
  }
}
