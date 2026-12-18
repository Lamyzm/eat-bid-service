/**
 * @module 책임: 결과 `내 공고`의 묶음 목록 — 묶음 머리(`오늘 11-24 (화)` · `3건` · 갈래 수)와 그 아래 공고 줄 — 을 그리고, 넓은 창에서는 판
 * 안 목록을 줄기 여럿으로 나눈다(시안 R3 `.dg`, screen-system §4 흐름 꼴 B). 공고 줄이 사업장 수만큼 높이가 달라 줄기는 CSS 단으로 나눈다.
 */
'use client';

import type { CSSProperties } from 'react';

import { streamCountOf } from '@/capabilities/live-intake';

import type { LedgerGroupView } from '../utils/present-ledger-groups';
import { AuctionRow } from './auction-row';
import type { LedgerColumn } from './column-picker';
import './ledger-list.css';

/** 넓은 창에서 나눌 수 있는 줄기 수의 상한이다. 7680 창에서 줄기 하나가 1080 이상으로 남는 수다(screen-system §4). */
const MAX_STREAMS = 6;

export interface LedgerListProps {
  readonly label: string;
  readonly groups: readonly LedgerGroupView[];
  readonly withDate: boolean;
  readonly oneBusiness: boolean;
  readonly hidden: ReadonlySet<LedgerColumn>;
  /** 공고 id → 결과가 처음 보인 시각(서버). */
  readonly arrived: ReadonlyMap<string, string>;
  /** 방금 끼워 옅은 파랑이 도는 공고 id. */
  readonly arriving: ReadonlySet<string>;
  readonly asOf: string | null;
}

export function LedgerList({
  label,
  groups,
  withDate,
  oneBusiness,
  hidden,
  arrived,
  arriving,
  asOf
}: LedgerListProps) {
  // 공고 줄은 두세 줄 높이라 줄기 하나에 넣을 자리 셈은 공고 수 + 묶음 머리 수로 한다(live-list와 같은 셈, 줄기당 8자리).
  const slots = groups.reduce((sum, group) => sum + group.auctions.length + 1, 0);
  const most = streamCountOf(slots, MAX_STREAMS);
  return (
    <div className='px-5 pb-3 max-sm:px-4'>
      <div
        data-flow-columns=''
        data-streams-max={most > 1 ? most : undefined}
        aria-label={label}
        role='region'
        style={{ '--n': String(most) } as CSSProperties}
      >
        {groups.map((group) => (
          <section key={group.key} aria-labelledby={`ledger-group-${group.key}`}>
            <h3
              id={`ledger-group-${group.key}`}
              data-slot='ledger-group-head'
              className='-mx-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 pt-5 pb-2 shadow-[0_1px_0_var(--color-press)] max-sm:-mx-4 max-sm:px-4 max-sm:pt-4'
            >
              <span className='text-body font-bold tracking-tight'>{group.title}</span>
              <span className='text-label font-normal text-ink-2'>{group.count}</span>
              {group.note === '' ? null : (
                <span className='text-label font-normal text-ink-3'>{group.note}</span>
              )}
            </h3>
            <ul className='-mx-3 m-0 list-none py-1 max-sm:-mx-2'>
              {group.auctions.map((auction) => (
                <AuctionRow
                  key={auction.key}
                  auction={auction}
                  withDate={withDate}
                  oneBusiness={oneBusiness}
                  hidden={hidden}
                  arrivedAt={arrived.get(auction.key) ?? null}
                  arriving={arriving.has(auction.key)}
                  asOf={asOf}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
