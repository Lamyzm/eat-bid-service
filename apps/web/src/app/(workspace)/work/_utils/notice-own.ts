/**
 * @module 책임: 공고 하나에서 사업장마다 보일 값을 등록 차례의 줄로 세운다. 서버가 준 값 칸과 넣은 것을 확인한 기록을 한 줄에 합치고, 어느 사업장을 앞에 세울지
 * 정한다. 목록의 작은 칸, 카드의 큰 값, 사업장 줄이 모두 이 줄에서 나와 서로 다른 값을 말하지 않는다.
 */
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import type { EnteredValue, OfferState, OwnValue } from '@/entities/own-value/utils/own-value';
import { formatValuePercent, wonDigits } from '@/shared/lib/number-format';

import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import type { ReadEnd } from '@/app/(workspace)/work/_utils/read-state';

type Cell =
  | NoticeValueRowWire['businesses'][number]['cell']
  | Exclude<NoticeValueRowWire['national'], { state: 'value' }>
  | { readonly state: 'value'; readonly position: ValuePosition };
type ValuePosition = Extract<NoticeValueRowWire['national'], { state: 'value' }>['position'];

export interface OwnLine {
  /** 사업장을 등록하지 않은 계정의 값은 어느 사업장의 것도 아니다. */
  readonly businessId: string | null;
  /** 사업장이 없으면 비어 있다. */
  readonly name: string;
  readonly own: OwnValue;
}

/** 공고 하나의 값 읽기다. 값과 넣은 기록이 모두 와야 `ready`다. 추천을 먼저 세웠다가 넣은 값으로 바꾸지 않는다. */
export type NoticeOwn =
  | { readonly kind: 'waiting' }
  /** 답은 왔는데 이 공고가 없다. 목록을 읽은 뒤 마감됐거나 취소됐다. */
  | { readonly kind: 'gone' }
  /** `subject`는 읽지 못한 것의 이름이다. 없으면 값이다. */
  | { readonly kind: 'failed'; readonly subject?: string; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly lines: readonly OwnLine[] };

/** 등록한 사업장을 모르면 값도 읽지 못한 것이다. 누구의 것인지 모르는 금액을 복사하게 하지 않는다. 알면 null이다. */
export function unknownOwner(registered: ReadEnd): NoticeOwn | null {
  switch (registered.kind) {
    case 'pending':
      return { kind: 'waiting' };
    case 'failed':
      return { ...registered, subject: '사업장' };
    case 'ready':
      return null;
  }
}

/** 사업장마다 넣은 값이다. 여기 없는 사업장은 넣지 않은 것이 아니라 모르는 것이다. */
export type EnteredValues = ReadonlyMap<string, EnteredValue>;

function offerOf(cell: Cell): OfferState {
  switch (cell.state) {
    case 'value':
      return {
        kind: 'value',
        value: {
          percent: formatValuePercent(cell.position.baseRelativeRate.value),
          won: wonDigits(cell.position.amount.amount)
        }
      };
    case 'no-pass':
      return { kind: 'locked' };
    case 'not-computed':
    case 'not-opened':
      return { kind: 'not-computed' };
    case 'floor-rate-excluded':
      return { kind: 'none', byFloorRate: true };
    case 'not-offered':
      return { kind: 'none', byFloorRate: false };
  }
}

/** @param businesses 보이는 사업장이다. 하나도 없으면 값 응답의 차례대로 이름 없이 세운다. */
export function ownLines(
  row: NoticeValueRowWire,
  entered: EnteredValues,
  businesses: readonly Pick<NoticeBusiness, 'businessId' | 'shortName'>[]
): readonly OwnLine[] {
  if (row.businesses.length === 0 && businesses.length === 0)
    return [{ businessId: null, name: '', own: { entered: null, offer: offerOf(row.national) } }];
  const cells = new Map(row.businesses.map(({ businessId, cell }) => [businessId, cell]));
  const shown =
    businesses.length > 0
      ? businesses
      : row.businesses.map(({ businessId }) => ({ businessId, shortName: '사업장' }));
  return shown.map(({ businessId, shortName }) => {
    const cell = cells.get(businessId);
    return {
      businessId,
      name: shortName,
      own: {
        entered: entered.get(businessId) ?? null,
        // 응답에 없는 사업장도 줄은 남긴다. 줄이 빠지면 등록하지 않은 사업장으로 읽힌다.
        offer: cell === undefined ? { kind: 'none', byFloorRate: false } : offerOf(cell)
      }
    };
  });
}

/** 사업장의 값 하나를 색으로만 말할 때의 갈래다. */
export type Mark = 'entered' | 'offer' | 'none';

/** 이용권이 없어 가려진 값도 있는 값이다. */
export function markOf({ own: { entered, offer } }: OwnLine): Mark {
  if (entered !== null) return 'entered';
  return offer.kind === 'value' || offer.kind === 'locked' ? 'offer' : 'none';
}

/** 수를 셀 때 이 공고를 세었다고 할 수 있는가다. 그사이 마감된 공고는 셀 것이 없다고 확인한 것이다. */
export const isCounted = ({ kind }: NoticeOwn): boolean => kind === 'ready' || kind === 'gone';

/** 아직 넣지 않았고 넣을 값이 있다. */
const hasOffer = (line: OwnLine) => markOf(line) === 'offer';

/** 이 사업장들 가운데 한 곳이라도 넣은 것을 확인한 공고다. */
export const isEnteredBy = (own: NoticeOwn, businessIds: ReadonlySet<string>): boolean =>
  own.kind === 'ready' &&
  own.lines.some(
    (line) =>
      line.businessId !== null && businessIds.has(line.businessId) && markOf(line) === 'entered'
  );

export const canEnter = (lines: readonly OwnLine[]): boolean => lines.some(hasOffer);

export const enteredCount = (lines: readonly OwnLine[]): number =>
  lines.filter(({ own }) => own.entered !== null).length;

/** 앞에 세울 사업장이다. 직접 고른 사업장, 넣을 값이 있는 첫 사업장, 아직 넣지 않은 첫 사업장, 첫 사업장의 차례다. */
export function standingLine(
  lines: readonly OwnLine[],
  pickedId: string | null
): OwnLine | undefined {
  return (
    (pickedId === null ? undefined : lines.find(({ businessId }) => businessId === pickedId)) ??
    lines.find(hasOffer) ??
    lines.find(({ own }) => own.entered === null) ??
    lines[0]
  );
}
