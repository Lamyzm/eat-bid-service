/**
 * @module 책임: `사업장별 eatbid 추천` 칸을 판에 놓고, 펼치면 표와 사업장 하나의 목록을 오가게 한다. 사업장이 두세 곳이면 칸을 두지 않고 목록 위의 사업장 이름으로 열 때만
 * 선다(PDR-0053 결정 4).
 */
'use client';

import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useShownBusinesses } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import { useFirmBoard } from '../hooks/use-firm-board';
import { useFirmCounts } from '../hooks/use-firm-counts';
import { useNameFocus } from '../hooks/use-firm-focus';
import { useFirmPick, type FirmPick } from '../hooks/use-firm-pick';
import { firmView, type FirmPlace, type FirmView } from '../utils/firm-view';
import { VALUE_TILE } from '../utils/tile';
import { FirmFace } from './firm-face';
import './value-tile.css';

/** 펼친 모습은 열 때 받는다. 목록 위의 사업장 이름도 이것을 미리 받는다. */
export const FirmFull = lazyFull(() => import('./firm-full'));

interface ValueTileSlots {
  /** 사업장 하나의 목록 위에 서는, 걸려 있는 거름의 줄이다. */
  readonly conditions: ReactNode;
  /** 거른 공고가 없을 때 줄 자리에 선다. */
  readonly empty: ReactNode;
}

export function ValueTile({
  place,
  ...slots
}: ValueTileSlots & {
  readonly place: Exclude<FirmPlace, 'none'>;
}) {
  const isOpen = useBoard().openId === VALUE_TILE.id;
  const firms = useShownBusinesses();
  const pick = useFirmPick();
  const view = firmView(
    place,
    firms.map(({ businessId }) => businessId),
    pick.only
  );
  useNameFocus(view);
  return place === 'table' || isOpen ? (
    <FirmTile view={view} firms={firms} pick={pick} {...slots} />
  ) : null;
}

function FirmTile({
  view,
  firms,
  pick,
  conditions,
  empty
}: ValueTileSlots & {
  readonly view: FirmView;
  readonly firms: readonly NoticeBusiness[];
  readonly pick: FirmPick;
}) {
  const { close } = useBoard();
  const { picked } = usePickedBusinesses();
  const state = useFirmBoard(firms);
  const counts = useFirmCounts(state, firms);
  const isTable = view.kind === 'table';
  return (
    <BoardTile
      {...VALUE_TILE}
      fullTitle={isTable ? VALUE_TILE.title : `사업장 ${formatCount(firms.length, '곳')}`}
      sheetOnly={isTable}
      phoneFlow={!isTable}
      onIntent={FirmFull.preload}
      full={
        <FirmFull
          view={view}
          firms={firms}
          picked={picked}
          state={state}
          counts={counts}
          conditions={conditions}
          empty={empty}
          onPick={(businessId) => {
            // 이미 보고 있는 사업장을 또 눌러도 주소를 다시 쓰지 않는다.
            if (view.kind === 'table' || view.businessId !== businessId) pick.pick(businessId);
          }}
          onBack={view.kind === 'firm' && view.back === 'list' ? close : pick.leave}
        />
      }
    >
      <ReadFace state={counts}>{(value) => <FirmFace {...value} />}</ReadFace>
    </BoardTile>
  );
}
