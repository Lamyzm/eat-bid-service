/**
 * @module 책임: 펼친 거름 칸(마감, 지역, 품목)의 오른쪽에 첫 화면과 같은 공고 목록을 세운다. 공고를 누르면 칸이 닫히고 첫 화면에 그 공고의 카드가 선다. 좁은 창에서는
 * 칸을 그대로 두고 카드만 위로 올려, 카드를 닫으면 보던 줄로 돌아온다.
 */
'use client';

import { useCallback, type ReactNode } from 'react';

import { belowQuery } from '@/shared/lib/breakpoints';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { useDrawLimit } from '@/shared/ui/expand-board/use-draw-limit';

import { useNoticeRows } from '../hooks/use-notice-rows';
import { useNoticeSelection } from '../hooks/use-notice-selection';
import { usePhoneSheet } from '../hooks/use-phone-sheet';
import { useViewedFirm } from '../hooks/use-viewed-firm';
import { viewedId } from '../utils/viewed-firm';
import { NoticeSheet } from './notice-sheet';
import { NoticeTools } from './notice-tools';
import { PhoneCard } from './phone-card';
import './notice-beside.css';

/** 한 번에 그리는 공고 수다. 흔한 창(1366×768)의 한 화면을 채운다. 높은 창은 바로 이어 그린다. */
const ROWS_AT_ONCE = 20;

export function NoticeBeside({
  pickArea,
  firmNames
}: {
  /** 최근 넣은 지역이 없는 계정에 보이는 `지역 고르기` 단추다. 지역을 고르는 칸에는 주지 않는다. */
  readonly pickArea?: ReactNode;
  readonly firmNames: ReactNode;
}) {
  const { close } = useBoard();
  const { select, arrive } = useNoticeSelection();
  const rows = useNoticeRows();
  const sheet = usePhoneSheet(rows);
  const { open } = sheet;
  const viewed = useViewedFirm();
  const drawing = useDrawLimit(
    ROWS_AT_ONCE,
    rows.state.kind === 'ready' ? rows.state.value.condition : null
  );
  const onSelect = useCallback(
    (id: string, opened: boolean) => {
      if (opened && !window.matchMedia(belowQuery('lg')).matches) {
        arrive(id);
        close();
        return;
      }
      select(id);
      if (opened) open(id);
    },
    [select, arrive, close, open]
  );
  return (
    <div data-slot='tile-sheet' data-notice-beside=''>
      <NoticeSheet
        rows={rows}
        tools={<NoticeTools pickArea={pickArea} />}
        firmNames={firmNames}
        drawing={drawing}
        onSelect={onSelect}
      />
      <PhoneCard sheet={sheet} firmId={viewedId(viewed)} />
    </div>
  );
}
