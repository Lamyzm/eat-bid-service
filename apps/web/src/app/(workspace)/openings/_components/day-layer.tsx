/** @module 책임: 그림 자리에 하루의 그림이나 표와 그 윗줄, 그릴 공고가 없을 때의 문장을 놓는다. 다시 보기가 위에 서 있는 동안에는 자리와 스크롤을 지킨 채 누를 수 없다. */
'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, type Ref } from 'react';

import { useRemWidth } from '@/shared/lib/use-rem-width';

import type { DayBodyRead } from '../_hooks/use-day-body';
import type { ShownDay } from '../_hooks/use-day-view';
import type { NoticeLinks } from '../_hooks/use-notice-links';
import { useOpeningsSearch } from '../_hooks/use-openings-search';
import { DayField } from '../_picture/components/day-field';
import { DayLegend } from '../_picture/components/day-legend';
import { useLanes } from '../_picture/hooks/use-lanes';
import { DayTable } from '../_table/components/day-table';
import type { CurtainPlace } from '../_utils/curtain';
import type { DayView } from '../_utils/day-view';
import { BoardMessage, type EmptyMessage } from './board-message';
import { DayBar, type Pane } from './day-bar';

export function DayLayer({
  ref,
  read,
  shown,
  view,
  pane,
  empty,
  picked,
  links,
  openId,
  onPick
}: {
  /** 지금 보이는 그림이나 표다. */
  readonly ref: Ref<CurtainPlace>;
  readonly read: DayBodyRead;
  readonly shown: ShownDay | null;
  /** 아직 받은 날이 없으면 빈 하루다. */
  readonly view: DayView;
  readonly pane: Pane;
  readonly empty: EmptyMessage | null;
  /** `view.items`에서 고른 공고의 자리다. */
  readonly picked: number | null;
  readonly links: NoticeLinks;
  /** 다시 보는 공고다. 다시 보기가 위에 서 있다. */
  readonly openId: string | null;
  readonly onPick: (auctionId: string) => void;
}) {
  const router = useRouter();
  const { setSearch } = useOpeningsSearch();
  const [toHidden, setToHidden] = useState(false);
  const arrive = useCallback(() => setToHidden(false), []);
  const [measure, width] = useRemWidth();
  const { groups, spread } = useLanes(view, width);
  const scene = useMemo(() => ({ sort: view.sort, groups }), [view.sort, groups]);
  const waiting = read.kind === 'ready' && read.waiting;
  const tabled = pane === 'table' && shown !== null && empty === null;

  return (
    <div ref={measure} data-slot='day-layer' inert={openId !== null}>
      {shown === null ? null : (
        <DayBar
          view={view}
          pane={pane}
          legend={<DayLegend view={view} spread={spread} />}
          onSort={(sort) => void setSearch({ sort })}
          onPane={(next) => {
            setToHidden(false);
            void setSearch({ view: next });
          }}
          onHidden={() => {
            setToHidden(true);
            void setSearch({ view: 'table' });
          }}
        />
      )}
      {read.kind === 'failed' ? (
        <div data-slot='day-blank' />
      ) : (
        <DayField
          ref={tabled ? undefined : ref}
          scene={scene}
          items={view.items}
          picked={picked}
          shown={!tabled}
          dim={waiting}
          onPick={(place) => {
            const id = view.items[place]?.notice.auctionId;
            if (id !== undefined) onPick(id);
          }}
          onOpen={(place, newTab) => {
            const notice = view.items[place]?.notice;
            if (notice === undefined) return;
            if (newTab) window.open(links.routeOf(notice), '_blank', 'noopener');
            else if (!links.openHere(notice)) router.push(links.routeOf(notice));
          }}
        />
      )}
      {tabled ? (
        <DayTable
          key={shown.tableKey}
          ref={ref}
          view={view}
          links={links}
          toHidden={toHidden}
          dim={waiting}
          openId={openId}
          onArrive={arrive}
          onPick={onPick}
        />
      ) : null}
      <BoardMessage read={read} empty={empty} />
    </div>
  );
}
