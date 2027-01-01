/** @module 책임: 같은 업체를 목록, 점 그래프, 전체 표 가운데 무엇으로 볼지 고르게 한다(#1676). */
'use client';

import type { FirmView } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { Segments } from '@/shared/ui/segments';

import type { FindView } from '../utils/find-view';

export function ViewPicker({
  view: { shape, dotsOpen },
  onShape
}: {
  readonly view: FindView;
  readonly onShape: (shape: FirmView) => void;
}) {
  return (
    <Segments
      label='보기'
      size='lg'
      value={shape}
      onPick={onShape}
      options={[
        { value: 'list', label: '목록' },
        { value: 'dots', label: '점 그래프', disabled: !dotsOpen },
        { value: 'table', label: '전체 표' }
      ]}
    />
  );
}
