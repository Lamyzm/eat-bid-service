/**
 * @module 책임: 그림 자리와 정보 줄을 엮는다. 그림과 표가 같은 공고 하나를 가리키게 하고, 불러오는 중·불러오지 못함·공고 없음의 문장을 같은 자리에 세운다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';

import { buildAuctionRoute } from '@/routing/auction';
import { stateActionLabel } from '@/shared/lib/state-action';
import { useRemWidth } from '@/shared/lib/use-rem-width';

import type { DayBodyRead } from '../_hooks/use-day-body';
import type { ShownDay } from '../_hooks/use-day-view';
import { useOpeningsSearch } from '../_hooks/use-openings-search';
import { usePane } from '../_hooks/use-pane';
import { usePickedNotice } from '../_hooks/use-picked-notice';
import { DayField } from '../_picture/components/day-field';
import { DayLegend } from '../_picture/components/day-legend';
import { useLanes } from '../_picture/hooks/use-lanes';
import { DayTable } from '../_table/components/day-table';
import type { DayMessage } from '../_utils/day-message';
import { dayView } from '../_utils/day-view';
import { DarkButton } from './dark-button';
import { DayBar } from './day-bar';
import { NoticeStrip } from './notice-strip';
import { DayStage } from './openings-frame';
import { StageMessage } from './stage-message';

/** 아직 받은 날이 없을 때 그림이 그리는 빈 상자다. */
const NOTHING = dayView([], new Map(), { sido: null, who: 'all', sort: 'floor' });

export function DayBoard({
  read,
  shown,
  homeSido,
  message
}: {
  readonly read: DayBodyRead;
  readonly shown: ShownDay | null;
  readonly homeSido: string | null;
  /** 그릴 공고가 없는 날의 문장과 다음에 누를 단추다. */
  readonly message: (DayMessage & { readonly button: MessageButton | null }) | null;
}) {
  const router = useRouter();
  const pane = usePane();
  const { setSearch } = useOpeningsSearch();
  const [toHidden, setToHidden] = useState(false);
  const arrive = useCallback(() => setToHidden(false), []);
  const [measure, width] = useRemWidth();
  const view = shown?.view ?? NOTHING;
  const { groups, spread } = useLanes(view, width);
  const scene = useMemo(() => ({ sort: view.sort, groups }), [view.sort, groups]);
  const { index, item, pick } = usePickedNotice(view.items, homeSido);
  const waiting = read.kind === 'ready' && read.waiting;
  const auctionAt = (place: number) => view.items[place]?.notice.auctionId;

  return (
    <>
      <DayStage ref={measure} pane={pane} busy={read.kind === 'pending' || waiting}>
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
            scene={scene}
            items={view.items}
            picked={index}
            shown={pane === 'picture' || shown === null || message !== null}
            dim={waiting}
            onPick={(place) => {
              const id = auctionAt(place);
              if (id !== undefined) pick(id);
            }}
            onOpen={(place, newTab) => {
              const auctionId = auctionAt(place);
              if (auctionId === undefined) return;
              const route = buildAuctionRoute({ auctionId });
              if (newTab) window.open(route, '_blank', 'noopener');
              else router.push(route);
            }}
          />
        )}
        {pane === 'table' && shown !== null && message === null ? (
          <DayTable
            key={shown.tableKey}
            view={view}
            toHidden={toHidden}
            dim={waiting}
            onArrive={arrive}
            onPick={pick}
          />
        ) : null}
        <Message read={read} message={message} />
      </DayStage>
      <NoticeStrip
        item={item}
        dim={waiting}
        className={pane === 'table' ? 'max-md:hidden' : undefined}
      />
    </>
  );
}

export interface MessageButton {
  readonly label: string;
  readonly onClick: () => void;
}

function Message({ read, message }: Pick<Parameters<typeof DayBoard>[0], 'read' | 'message'>) {
  switch (read.kind) {
    case 'pending':
      return <StageMessage text={customerStateCopy('loading').title} />;
    case 'failed':
      return <ReadFailedMessage retry={read.retry} />;
    case 'ready':
      return message === null ? null : (
        <StageMessage
          text={message.text}
          action={
            message.button === null ? null : (
              <DarkButton onClick={message.button.onClick}>{message.button.label}</DarkButton>
            )
          }
        />
      );
  }
}

export function ReadFailedMessage({ retry }: { readonly retry: () => void }) {
  return (
    <StageMessage
      role='alert'
      text={customerStateCopy('block.read-failed', { subject: '개찰 결과' }).title}
      action={
        <DarkButton onClick={retry}>{stateActionLabel('block.read-failed', 'retry')}</DarkButton>
      }
    />
  );
}
