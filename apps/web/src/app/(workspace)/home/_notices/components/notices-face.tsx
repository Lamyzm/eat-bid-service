/** @module 책임: 오늘 올라온 공고 칸의 기본 모습 — 건수와, 자리에 들어가는 만큼의 최근 공고 — 을 그린다. */
import type { RecentNoticesRead } from '@/api/intake';
import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { noticeKey, openingDayText, regionName, schoolName } from '../utils/present-notices';
import { NoNoticeCaption } from './no-notice-caption';

/** 가장 큰 칸(2560 창)에 들어가는 줄 수다. 자리가 좁으면 아래 줄부터 가려진다. */
const FACE_NOTICES = 7;

export function NoticesFace({ read }: { readonly read: RecentNoticesRead }) {
  const { recent, meta } = read;
  const today = kstDayOf(meta.asOf);
  return (
    <>
      <TileNumber unit='건'>{groupDigits(recent.total)}</TileNumber>
      {recent.total === 0 ? (
        <NoNoticeCaption read={read} />
      ) : (
        <TileFigure>
          <TileList>
            {recent.rows.slice(0, FACE_NOTICES).map((notice) => (
              <li
                key={noticeKey(notice)}
                className='grid border-t border-tile-line py-2 text-label'
              >
                <strong className='truncate font-bold'>{schoolName(notice)}</strong>
                <span className='truncate text-tile-sub'>
                  {regionName(notice)}, {openingDayText(notice, today)}
                </span>
              </li>
            ))}
          </TileList>
        </TileFigure>
      )}
    </>
  );
}
