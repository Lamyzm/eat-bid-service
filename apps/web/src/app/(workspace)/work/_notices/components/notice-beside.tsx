/** @module 책임: 펼친 거름 칸(마감, 지역, 품목)의 오른쪽에 첫 화면과 같은 공고 목록을 세운다. 공고를 누르면 칸이 닫히고 첫 화면에 그 공고의 카드가 선다. */
'use client';

import { useCallback, type ReactNode } from 'react';

import { useBoard } from '@/shared/ui/expand-board/expand-board';

import { useNoticeRows } from '../hooks/use-notice-rows';
import { useNoticeSelection } from '../hooks/use-notice-selection';
import { NoticeSheet } from './notice-sheet';
import { NoticeTools } from './notice-tools';
import './notice-beside.css';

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
  const onSelect = useCallback(
    (id: string, opened: boolean) => {
      if (!opened) return select(id);
      arrive(id);
      close();
    },
    [select, arrive, close]
  );
  return (
    <div data-slot='tile-sheet' data-notice-beside=''>
      <NoticeSheet
        rows={rows}
        tools={<NoticeTools pickArea={pickArea} />}
        firmNames={firmNames}
        onSelect={onSelect}
      />
    </div>
  );
}
