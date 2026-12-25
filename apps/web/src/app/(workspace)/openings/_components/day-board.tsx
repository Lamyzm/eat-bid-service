/**
 * @module 책임: 그림 자리와 아래 줄에 하루 화면과 다시 보기를 겹쳐 놓고, 둘이 같은 공고를 가리키게 한다. 공고를 누르면 그 자리에서 다시 보기가 넓어지고 닫으면
 * 그 공고로 돌아간다.
 */
'use client';

import type { DayBodyRead } from '../_hooks/use-day-body';
import type { ShownDay } from '../_hooks/use-day-view';
import { useNoticeLinks } from '../_hooks/use-notice-links';
import { usePane } from '../_hooks/use-pane';
import { usePickedNotice } from '../_hooks/use-picked-notice';
import { ReplayControls } from '../_replay/components/replay-controls';
import { ReplayStage } from '../_replay/components/replay-stage';
import { ReplayVoice } from '../_replay/components/replay-voice';
import type { ReplayVisit } from '../_replay/hooks/use-replay';
import { useReplayDoors } from '../_replay/hooks/use-replay-doors';
import { useReplayFilm } from '../_replay/hooks/use-replay-film';
import { useReplayKeys } from '../_replay/hooks/use-replay-keys';
import { useRosterAhead } from '../_replay/hooks/use-roster-ahead';
import { useStaged } from '../_replay/hooks/use-staged';
import { dayView } from '../_utils/day-view';
import { isReplayable } from '../_utils/replayable';
import type { EmptyMessage } from './board-message';
import { DayLayer } from './day-layer';
import { NoticeStrip } from './notice-strip';
import { DayStage } from './openings-frame';
import { Swap } from './swap';

/** 아직 받은 날이 없을 때 그림이 그리는 빈 상자다. */
const NOTHING = dayView([], new Map(), { sido: null, who: 'all', sort: 'floor' });

export function DayBoard({
  read,
  shown,
  homeSido,
  empty,
  replay
}: {
  readonly read: DayBodyRead;
  readonly shown: ShownDay | null;
  readonly homeSido: string | null;
  readonly empty: EmptyMessage | null;
  readonly replay: ReplayVisit;
}) {
  const pane = usePane();
  const view = shown?.view ?? NOTHING;
  const { target } = replay;
  const replaying = target !== null;
  const { index, item, pick } = usePickedNotice(
    view.items,
    homeSido,
    target?.item.notice.auctionId ?? null
  );
  const { staged, clear } = useStaged(target);
  const film = useReplayFilm(staged?.item ?? null, replay.takes);
  const player = film.kind === 'ready' ? film.film.player : null;
  const { place, playButton, doors, press } = useReplayDoors({
    open: replaying,
    auctionId: staged?.item.notice.auctionId ?? null,
    onOpen: replay.open,
    onClosed: clear
  });
  const links = useNoticeLinks(replay.routeOf, press);
  const openNeighbor = (auctionId: string | null | undefined) => {
    if (auctionId != null) replay.open(auctionId);
  };
  useReplayKeys(replaying, {
    onToggle: () => player?.toggle(),
    onPrevious: () => openNeighbor(target?.previousId),
    onNext: () => openNeighbor(target?.nextId),
    onClose: replay.close
  });
  useRosterAhead(nextToOpen().join());
  const waiting = read.kind === 'ready' && read.waiting;

  return (
    <>
      <DayStage pane={pane} busy={read.kind === 'pending' || waiting}>
        <DayLayer
          ref={place}
          read={read}
          shown={shown}
          view={view}
          pane={pane}
          empty={empty}
          picked={index}
          links={links}
          openId={target?.item.notice.auctionId ?? null}
          onPick={pick}
        />
        {staged === null ? null : <ReplayStage read={film} open={replaying} doors={doors} />}
      </DayStage>
      <Swap
        replaying={replaying}
        replay={staged === null ? null : <ReplayControls player={player} playButton={playButton} />}
      >
        <NoticeStrip
          item={item}
          dim={waiting}
          className={pane === 'table' ? 'max-md:hidden' : undefined}
        />
      </Swap>
      <ReplayVoice
        film={film.kind === 'ready' ? film.film : null}
        school={staged?.item.notice.school ?? ''}
      />
    </>
  );

  /** 곧 열 수 있는 공고다. 다시 보는 동안에는 앞뒤 공고, 하루 화면에서는 고른 공고다. */
  function nextToOpen(): readonly string[] {
    if (target !== null) return [target.previousId, target.nextId].filter((id) => id !== null);
    const picked = item?.notice;
    if (picked === undefined || replay.routeOf === null || !isReplayable(picked)) return [];
    return [picked.auctionId];
  }
}
