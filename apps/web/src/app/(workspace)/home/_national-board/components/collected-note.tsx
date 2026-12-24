/** @module 책임: 지도 아래에 마지막 수집 시각을 쓴다. 수집이 늦으면 그 자리에서 어느 시각까지 반영했는지 말한다. */
'use client';

import { FlowText } from '@/shared/ui/flow-number';

import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { collectedText } from '../utils/collected-text';

export function CollectedNote() {
  const text = collectedText(useIntakeMarks());
  return (
    <p data-slot='collected-note' className='text-label text-tile-sub tabular-nums'>
      {text.kind === 'late' ? (
        text.sentence
      ) : (
        <>
          마지막 수집 <FlowText className='font-bold text-tile-ink'>{text.at}</FlowText>
        </>
      )}
    </p>
  );
}
