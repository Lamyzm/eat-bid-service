/**
 * @module 책임: 시계 칸의 기본 모습 — 가운데 남은 시간(또는 건수)과 시간대 구슬 — 을 그린다. 사업장이 없으면 그 자리에서 사업자번호를 받고, 보일 공고가
 * 없으면 넣을 공고로 보낸다.
 */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import Link from 'next/link';

import { buildWorkRoute } from '@/routing/work';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { TileActions, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { CollectedAt } from '@/app/(workspace)/home/_components/collected-at';
import { UnreadCount } from '@/app/(workspace)/home/_components/unread-count';
import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { useUnreadLanes } from '@/app/(workspace)/home/_hooks/use-unread-lanes';
import { useServerNow } from '@/app/(workspace)/home/_hooks/use-server-now';
import { lastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import {
  clockFace,
  clockView,
  dialHours,
  hourOfNow,
  nextHour,
  type ClockFace as Face
} from '../utils/opening-clock';
import { BusinessForm } from './business-form';
import { DialText, OpeningDial, type OpeningDialProps } from './opening-dial';

export function ClockFace({ home }: { readonly home: MyHomeV2Response }) {
  const now = useServerNow(home.basis.asOf, 'minute');
  const unreadLanes = useUnreadLanes();
  const view = clockView(home);
  const face = clockFace(view, now, unreadLanes);
  switch (view.kind) {
    case 'no-business':
      return (
        <TileActions layout='form'>
          <BusinessForm />
        </TileActions>
      );
    case 'no-notices':
      return (
        <>
          <FaceDial face={face} hours={[]} hour={null} nowHour={null} />
          <div className='flex justify-center'>
            <TileActions>
              <Link
                href={buildWorkRoute({ areaIds: [] })}
                className={cn(
                  buttonVariants(),
                  'bg-panel text-ink-1 hover:bg-press hover:text-ink-1'
                )}
              >
                넣을 공고 보기
              </Link>
            </TileActions>
          </div>
        </>
      );
    case 'results-only':
      return (
        <FaceDial
          face={face}
          hours={view.openingDay === null ? [] : dialHours(view.openingDay, now)}
          hour={null}
          nowHour={hourOfNow(view.openingDay, now)}
        >
          <DialText x={200} y={329} units={15}>
            개찰 전 공고는 크롬 확장을
          </DialText>
          <DialText x={200} y={349} units={15}>
            연결하면 나와요
          </DialText>
        </FaceDial>
      );
    case 'opening-day':
      return (
        <FaceDial
          face={face}
          hours={dialHours(view.openingDay, now)}
          hour={nextHour(view.openingDay, now)}
          nowHour={hourOfNow(view.openingDay, now)}
        />
      );
  }
}

/** 글이 길수록 작게 써서 고리 안에 들고 옆으로 누운 바늘에 닿지 않는다(`18분`, `내일 9시`, `2시간 36분`, `10시간 36분`). */
function mainUnits(text: string | null): number {
  if (text === null || text.length <= 3) return 66;
  if (text.length <= 6) return 54;
  return text.length <= 7 ? 42 : 38;
}

/**
 * 건수를 읽지 못했을 때 결과를 언제까지 수집했는지다. 아래의 `크롬 확장을 연결하면`을 `–`의 까닭으로 읽지 않게 건수 곁에 쓴다. 넣은 공고가 없는 모습의 라벨은
 * `넣은 공고`라 이름이 없으면 공고의 시각으로 읽힌다. 그래서 공고와 시각이 다르면 이름도 쓴다.
 */
function ResultsSince() {
  const [last] = lastCollected(useIntakeMarks(), ['results']);
  if (last === undefined) return null;
  return (
    <DialText x={200} y={264} units={15} className='text-tile-sub'>
      <CollectedAt {...last} />
    </DialText>
  );
}

/** 숫자를 그림 안에 품은 모습이다. 칸이 옆으로 비켜 그림이 사라지면 큰 글이 대신 선다. */
function FaceDial({
  face,
  children,
  ...dial
}: Omit<OpeningDialProps, 'children' | 'ref'> & {
  readonly face: Face;
  readonly children?: OpeningDialProps['children'];
}) {
  return (
    <>
      {/* `1시간 36분`은 옆으로 비킨 좁은 칸에서 큰 글로 다 들어가지 않는다. 이름 크기는 한 단 작고 잘리지 않는다. */}
      <TileNumber asideOnly size={face.main !== null && face.main.length > 5 ? 'name' : 'lead'}>
        {face.main ?? <UnreadCount />}
      </TileNumber>
      <TileFigure>
        <OpeningDial {...dial}>
          <DialText
            x={200}
            y={185}
            units={mainUnits(face.main)}
            className='font-extrabold tracking-tighter'
          >
            {face.main ?? <UnreadCount />}
          </DialText>
          <DialText x={200} y={234} units={17} className='text-tile-sub'>
            {face.sub}
          </DialText>
          {face.main === null ? <ResultsSince /> : null}
          {children}
        </OpeningDial>
      </TileFigure>
    </>
  );
}
