/**
 * @module 책임: 이 공고 명단을 개찰 순위순 표 줄(업체·기초금액 대비 %·원 금액·상태·낙찰과 차이)과 하한선 구분 줄, 접어 둘 구간으로 바꾼다.
 *
 * 개찰 순위는 이 표에서만 쓴다(ui-words). 낙찰과 차이는 하한 위 줄에만 두고 하한미달 줄은 비운다. 명단이 길면 하한 가까운 세 줄, 낙찰과 그
 * 뒤 다섯 줄, 내 사업장 줄만 펴 두고 나머지는 이어진 구간마다 접는다 — 펼치기 단추가 "개찰 순위 N~M위 K곳"으로 그 구간을 말한다.
 */
import { shownRate } from '@/entities/auction-ledger/utils/ledger-result';
import { formatCount } from '@/shared/lib/number-format';

import {
  gapText,
  ledgerWonText,
  scaled
} from '@/app/(workspace)/auctions/[auctionId]/_utils/base-rate';
import type {
  EntryState,
  RosterEntry
} from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';

/** 이 줄 수 이하면 접지 않는다. */
const FOLD_FROM = 16;
const NEAR_FLOOR = 3;
const AFTER_WINNER = 5;

export interface RosterLine {
  readonly kind: 'line';
  readonly key: string;
  readonly rankText: string;
  readonly name: string;
  readonly mine: boolean;
  readonly rate: string | null;
  readonly won: string | null;
  readonly state: EntryState;
  readonly gap: string | null;
}

export interface FloorLine {
  readonly kind: 'floor';
  readonly key: 'floor';
  readonly text: string;
}

export interface FoldGroup {
  readonly kind: 'fold';
  readonly key: string;
  /** "개찰 순위 1~12위 12곳" 꼴이다. */
  readonly text: string;
  readonly lines: readonly RosterLine[];
}

export type RosterItem = RosterLine | FloorLine | FoldGroup;

export interface RosterView {
  readonly count: number;
  readonly items: readonly RosterItem[];
}

function lineOf(
  entry: RosterEntry,

  mine: ReadonlySet<string>,
  baseAmount: string,
  winning: string | null
): RosterLine {
  return {
    kind: 'line',
    key: entry.key,
    rankText: entry.rank === null ? '–' : String(entry.rank),
    name: entry.name,
    mine: entry.supplierPartyId !== null && mine.has(entry.supplierPartyId),
    rate: entry.rate === null ? null : shownRate(entry.rate),
    won: entry.rate === null ? null : ledgerWonText(baseAmount, entry.rate),
    state: entry.state,
    gap:
      entry.state === 'above' &&
      entry.rate !== null &&
      winning !== null &&
      scaled(entry.rate, 4) >= scaled(winning, 4)
        ? `+${gapText(entry.rate, winning)}%p`
        : null
  };
}

function rankLabel(lines: readonly RosterLine[]): string {
  const first = lines[0]?.rankText ?? '';
  const last = lines[lines.length - 1]?.rankText ?? '';
  const range = first === last ? `${first}위` : `${first}~${last}위`;
  return `개찰 순위 ${range} ${formatCount(lines.length, '곳')}`;
}

/** 펴 둘 줄의 번호다. 하한 바로 아래 세 줄, 낙찰과 그 뒤 다섯 줄, 내 사업장 줄이다. */
function keptIndexes(lines: readonly RosterLine[]): Set<number> {
  const kept = new Set<number>();
  const firstAbove = lines.findIndex((line) => line.state !== 'below');
  const boundary = firstAbove === -1 ? lines.length : firstAbove;
  for (let index = Math.max(0, boundary - NEAR_FLOOR); index < boundary; index += 1)
    kept.add(index);
  const winner = lines.findIndex((line) => line.state === 'won');
  const start = winner === -1 ? boundary : winner;
  for (let index = start; index <= Math.min(lines.length - 1, start + AFTER_WINNER); index += 1)
    kept.add(index);
  lines.forEach((line, index) => {
    if (line.mine) kept.add(index);
  });
  return kept;
}

/** 하한미달 줄이 모두 앞에 있을 때만 구분 줄을 둔다. 순위가 투찰률 순이 아니면 구분 줄이 거짓 경계가 된다. */
function floorIndex(lines: readonly RosterLine[]): number | null {
  const firstAbove = lines.findIndex((line) => line.state !== 'below');
  if (firstAbove <= 0) return null;
  return lines.slice(firstAbove).some((line) => line.state === 'below') ? null : firstAbove;
}

export function presentRoster(input: {
  readonly entries: readonly RosterEntry[];
  readonly mineSuppliers: ReadonlySet<string>;
  readonly baseAmount: string;
  readonly floor: string | null;
  readonly winning: string | null;
}): RosterView {
  const lines = input.entries.map((entry) =>
    lineOf(entry, input.mineSuppliers, input.baseAmount, input.winning)
  );
  const kept = lines.length < FOLD_FROM ? null : keptIndexes(lines);
  const divider = floorIndex(lines);
  const items: RosterItem[] = [];
  let hidden: RosterLine[] = [];
  const flush = () => {
    if (hidden.length === 0) return;
    items.push({
      kind: 'fold',
      key: `fold-${hidden[0]!.key}`,
      text: rankLabel(hidden),
      lines: hidden
    });
    hidden = [];
  };
  lines.forEach((line, index) => {
    if (index === divider) {
      flush();
      items.push({
        kind: 'floor',
        key: 'floor',
        text: input.floor === null ? '하한선' : `하한선 ${shownRate(input.floor)}%`
      });
    }
    if (kept === null || kept.has(index)) {
      flush();
      items.push(line);
    } else hidden.push(line);
  });
  flush();
  return { count: lines.length, items };
}
