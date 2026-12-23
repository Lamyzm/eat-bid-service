/** @module 책임: 오늘 새 공고가 하나도 없을 때의 기본 모습을 그린다. 수집이 늦은 날의 0건은 공고가 없는 것이 아니라 아직 못 본 것이라, 숫자 대신 `–`를 둔다. */
'use client';

import type { RecentNoticesRead } from '@/api/intake';
import { TileCaption, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/home/_components/empty-face';
import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { lateIntake, lateSentence } from '@/app/(workspace)/home/_utils/intake-mark';
import { noNewNoticeText } from '../utils/present-notices';

export function NoNoticesFace({ read }: { readonly read: RecentNoticesRead }) {
  const late = lateIntake(useIntakeMarks(), 'notices');
  if (late !== null) return <EmptyFace>{lateSentence(late, 'notices')}</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>0</TileNumber>
      <TileCaption>{noNewNoticeText(read)}</TileCaption>
    </>
  );
}
