/** @module 책임: 펼친 시계의 다이얼 아래에 오늘 공고를 나눠 센 줄 — 명단 나오기 전, 결과 나옴, 오늘 낙찰 또는 값이 있는 공고 — 을 가로로 세운다. */
import { FlowText } from '@/shared/ui/flow-number';

import type { DayLine } from '../utils/day-lines';

export function DayLines({ lines }: { readonly lines: readonly DayLine[] }) {
  return (
    <dl data-slot='day-lines'>
      {lines.map(({ label, value, isWon }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd data-won={isWon || undefined}>
            <FlowText>{value}</FlowText>
          </dd>
        </div>
      ))}
    </dl>
  );
}
