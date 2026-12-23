/** @module 책임: 오늘 새 공고가 0건인 까닭 한 줄을 그린다. 수집이 늦은 날의 0건은 공고가 없는 것이 아니라 아직 못 본 것이라 그쪽을 먼저 말한다. */
'use client';

import type { RecentNoticesRead } from '@/api/intake';
import { TileCaption } from '@/shared/ui/expand-board/tile-face';

import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { lateIntake, lateSentence } from '@/app/(workspace)/home/_utils/intake-mark';
import { noNewNoticeText } from '../utils/present-notices';

export function NoNoticeCaption({ read }: { readonly read: RecentNoticesRead }) {
  const late = lateIntake(useIntakeMarks(), 'notices');
  return (
    <TileCaption>
      {late === null ? noNewNoticeText(read) : lateSentence(late, 'notices')}
    </TileCaption>
  );
}
