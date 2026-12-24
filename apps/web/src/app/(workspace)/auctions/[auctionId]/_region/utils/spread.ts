/** @module 책임: 펼친 분포에서 견줄 값이 지역의 어디쯤인지 말하는 한 문장과, 견줄 값과 가운데 값 표지의 자리를 정한다. */
import { formatCount, formatSharePercent, formatValuePercent } from '@/shared/lib/number-format';

import type { Reference } from '../hooks/use-reference';
import type { MarketShape } from './bars';

export function spreadSentence(market: MarketShape, reference: Reference | null): string | null {
  if (market.total === 0) return null;
  if (reference === null)
    return market.median === null ? null : `가운데 값은 ${formatValuePercent(market.median)}예요`;
  // 견줄 값을 아직 함께 묻지 않은 앞 답이다. 새 답이 곧 온다.
  if (market.below === null) return null;
  if (market.below === 0) return `${reference.than}보다 낮은 값에 낙찰된 공고는 없어요`;
  const share = formatSharePercent(((market.below / market.total) * 100).toFixed(1));
  return `${reference.than}보다 낮은 값에 낙찰된 공고는 ${formatCount(market.below)}, ${share}예요`;
}

export interface SpreadPin {
  readonly key: 'reference' | 'median';
  readonly text: string;
  readonly name: string;
  /** 축의 왼쪽 끝에서 잰 자리(0~1)다. */
  readonly at: number;
  readonly side: 'left' | 'right';
  /** 두 글이 겹칠 만큼 가까우면 뒤 표지를 아랫줄로 내린다. */
  readonly lowered: boolean;
}

export function spreadPins(
  market: MarketShape,
  reference: Reference | null,
  {
    from,
    to,
    room
  }: {
    readonly from: number;
    readonly to: number;
    /** 표지 글 하나가 차지하는 폭의 비율이다. */
    readonly room: number;
  }
): readonly SpreadPin[] {
  const placed = (value: number) => (value - from) / (to - from);
  const own = reference === null ? null : placed(reference.rate.at);
  const middle = market.median === null ? null : placed(Number(market.median));
  const pins: SpreadPin[] = [];
  if (own !== null && reference !== null && inside(own))
    pins.push({
      key: 'reference',
      text: formatValuePercent(reference.rate.text),
      name: reference.name,
      at: own,
      side: sideOf(own, middle === null || own <= middle, room),
      lowered: false
    });
  if (middle !== null && market.median !== null && inside(middle)) {
    const side = sideOf(middle, own !== null && middle < own, room);
    const other = pins[0];
    pins.push({
      key: 'median',
      text: formatValuePercent(market.median),
      name: '가운데 값',
      at: middle,
      side,
      lowered: other !== undefined && overlaps(other, middle, side, room)
    });
  }
  return pins;
}

function inside(at: number): boolean {
  return at > 0 && at < 1;
}

/** 서로 바깥쪽으로 글을 두되, 끝에 붙어 잘릴 자리면 안쪽으로 돌린다. */
function sideOf(at: number, outerLeft: boolean, room: number): 'left' | 'right' {
  if (outerLeft) return at < room ? 'right' : 'left';
  return at > 1 - room ? 'left' : 'right';
}

function overlaps(other: SpreadPin, at: number, side: 'left' | 'right', room: number): boolean {
  const start = side === 'left' ? at - room : at;
  const otherStart = other.side === 'left' ? other.at - room : other.at;
  return start < otherStart + room && otherStart < start + room;
}
