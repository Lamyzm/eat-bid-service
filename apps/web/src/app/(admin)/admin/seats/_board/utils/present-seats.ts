/**
 * @module 책임: 자리 목록 응답을 표에 그릴 줄로 바꾸고, 찾는 글·시도·빈 지역 보기·고른 고객에 따라 어느 줄을 어느 묶음에 보일지 정한다(#1600).
 *
 * 줄은 응답이 바뀔 때만 새로 만든다. 찾는 글자마다 줄을 새로 만들면 지역이 백 곳이 넘는 표가 글자마다 통째로 다시 그려진다.
 */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import type {
  OperatorSeatAccount,
  OperatorSeatItem,
  OperatorSeatsV1Response
} from '@/api/operator';
import {
  seatAreaParts,
  seatAreaText,
  seatCustomerName,
  seatSidoName
} from '@/app/(admin)/admin/_utils/seat-names';
import type { PickedCustomer } from '@/app/(admin)/admin/seats/_utils/picked-customer';

type CountedArea = NonNullable<OperatorSeatsV1Response['auctionCounts']>['areas'][number];

export const SEAT_ITEMS: readonly OperatorSeatItem[] = AUCTION_ITEM_ATOMS;

export interface SeatCell {
  readonly item: OperatorSeatItem;
  readonly accounts: readonly OperatorSeatAccount[];
}

export interface SeatRow {
  readonly areaCodeValueId: string;
  /** 시도 묶음의 code value id다. 시도 단추가 이 값으로 거른다. */
  readonly sidoId: string;
  readonly sido: string;
  readonly name: string;
  /** `SEAT_ITEMS` 차례다. */
  readonly cells: readonly SeatCell[];
  readonly occupied: boolean;
  /** 최근 1년에 이 지역을 적은 공고 수다. 센 표가 아직 없으면 null이고 0건과 다르다. */
  readonly auctionCount: number | null;
  /**
   * 이 지역에도 열리는 시도 `전체` 공고다. 이 지역에 든 고객은 두 공고를 모두 보지만, 더하면 같은 시도의 모든 지역에 같은 큰 수가 더해져 지역끼리의
   * 차이가 묻히므로 따로 적는다. 따로 열리는 시도 `전체`가 없는 지역과 수를 모르는 때는 null이다.
   */
  readonly wholeSido: WholeSido | null;
  /** 고르고 들어온 고객이 최근 12달에 이 지역에 투찰한 사업장 수다. */
  readonly pastBidBusinessCount: number;
}

/** 시도 `전체`는 그 시도의 모든 지역에 열리므로 같은 시도의 줄은 값이 모두 같다. 화면에서는 `공통 공고`라고 부른다. */
export interface WholeSido {
  /** 공고가 적은 시도의 이름이다. 광주에는 전남광주의 것이 열리므로 줄의 시도와 다를 수 있다. */
  readonly sido: string;
  readonly auctionCount: number;
}

export interface SidoOption {
  readonly id: string;
  readonly name: string;
}

export function sidoOptions(groups: OperatorSeatsV1Response['areaGroups']): readonly SidoOption[] {
  return groups.map(({ sido }) => ({ id: sido.codeValueId, name: seatSidoName(sido) }));
}

export function seatRows(
  seats: OperatorSeatsV1Response,
  picked: PickedCustomer | null
): readonly SeatRow[] {
  const accountsAt = new Map(
    seats.occupied.map((seat) => [`${seat.areaCodeValueId}/${seat.item}`, seat.accounts])
  );
  const auctionCounts = new Map(
    seats.auctionCounts?.areas.map((area) => [area.areaCodeValueId, area])
  );
  const pastBids = new Map(
    picked?.pastBidAreas.map((area) => [area.areaCodeValueId, area.businessCount])
  );
  const sidos = sidoOptions(seats.areaGroups);
  return seats.areaGroups.flatMap((group, index) =>
    byName(group.areas).map((area) => {
      const cells = SEAT_ITEMS.map((item) => ({
        item,
        accounts: pickedFirst(accountsAt.get(`${area.codeValueId}/${item}`) ?? [], picked)
      }));
      const counted = auctionCounts.get(area.codeValueId);
      return {
        areaCodeValueId: area.codeValueId,
        sidoId: group.sido.codeValueId,
        sido: sidos[index]!.name,
        name: seatAreaParts(area).name,
        cells,
        occupied: cells.some((cell) => cell.accounts.length > 0),
        auctionCount: counted?.auctionCount ?? null,
        wholeSido: wholeSidoOf(counted?.wholeSido),
        pastBidBusinessCount: pastBids.get(area.codeValueId) ?? 0
      };
    })
  );
}

function wholeSidoOf(whole: CountedArea['wholeSido']): WholeSido | null {
  // 배포가 겹치는 동안의 옛 서버는 이 수를 싣지 않는다.
  if (whole === undefined || whole === null) return null;
  return { sido: seatSidoName(whole.area), auctionCount: whole.auctionCount };
}

/** 구가 있는 시(창원시, 고양시)는 코드가 뒤 번호라 코드 순서로는 맨 끝에 온다. 사람은 이름으로 찾는다. */
function byName(areas: OperatorSeatsV1Response['areaGroups'][number]['areas']) {
  return areas.toSorted((left, right) =>
    seatAreaParts(left).name.localeCompare(seatAreaParts(right).name, 'ko')
  );
}

function pickedFirst(
  accounts: readonly OperatorSeatAccount[],
  picked: PickedCustomer | null
): readonly OperatorSeatAccount[] {
  const own = accounts.filter((account) => account.workspaceId === picked?.workspaceId);
  return own.length === 0
    ? accounts
    : [...own, ...accounts.filter((account) => account.workspaceId !== picked?.workspaceId)];
}

export interface SeatView {
  readonly q: string;
  readonly sidoId: string | null;
  readonly showEmpty: boolean;
}

export interface SeatSection {
  readonly key: 'past-bids' | 'areas';
  /** 묶음이 하나뿐이면 머리를 두지 않는다. */
  readonly title: string | null;
  readonly rows: readonly SeatRow[];
}

export interface SeatBoardView {
  /** 이름으로 찾은 결과다. 빈칸만 적었으면 찾는 것이 아니다. */
  readonly searching: boolean;
  readonly sections: readonly SeatSection[];
  /** 빈 지역 가운데 최근 1년에 그 지역을 적은 공고가 없던 지역이다. 표 맨 아래에 접어 둔다. */
  readonly quiet: readonly SeatRow[];
  /** 지금 거른 범위에서 고객이 있는 지역 수다. */
  readonly occupiedCount: number;
}

const compact = (text: string) => text.replaceAll(/\s/gu, '');

/**
 * 이름으로 찾으면 고객이 없는 지역도, 공고가 없던 지역도 그대로 나온다. 어느 지역인지 이미 알고 찾는 것이라 접어 두면 없는 지역으로 읽힌다.
 * 고른 고객이 투찰한 지역은 비어 있어도 맨 위에 늘 보인다.
 */
export function arrangeSeats(rows: readonly SeatRow[], view: SeatView): SeatBoardView {
  const inSido = rows.filter((row) => view.sidoId === null || row.sidoId === view.sidoId);
  const needle = compact(view.q);
  if (needle !== '') {
    const found = inSido.filter((row) => compact(`${row.sido}${row.name}`).includes(needle));
    return {
      searching: true,
      sections: found.length === 0 ? [] : [{ key: 'areas', title: null, rows: found }],
      quiet: [],
      occupiedCount: occupiedIn(found)
    };
  }
  const pastBids = inSido
    .filter((row) => row.pastBidBusinessCount > 0)
    .toSorted((left, right) => right.pastBidBusinessCount - left.pastBidBusinessCount);
  const others = inSido.filter((row) => row.pastBidBusinessCount === 0);
  const quiet = view.showEmpty ? others.filter(isQuiet) : [];
  const shown = others.filter((row) => row.occupied || (view.showEmpty && !isQuiet(row)));
  const sections: SeatSection[] = [];
  if (pastBids.length > 0) {
    sections.push({ key: 'past-bids', title: '최근 1년간 투찰한 지역', rows: pastBids });
  }
  if (shown.length > 0) {
    const title = view.showEmpty ? '다른 지역' : '고객이 있는 다른 지역';
    sections.push({ key: 'areas', title: pastBids.length > 0 ? title : null, rows: shown });
  }
  return { searching: false, sections, quiet, occupiedCount: occupiedIn(inSido) };
}

/** 공고 수를 모르면 0건으로 보지 않는다. 시도 전체 공고는 그 시도의 모든 지역에 열려 접을 지역을 가리지 못하므로, 지역을 적은 공고만 본다. */
const isQuiet = (row: SeatRow) => !row.occupied && row.auctionCount === 0;
const occupiedIn = (rows: readonly SeatRow[]) => rows.filter((row) => row.occupied).length;

/** 이 줄에서 시작하는 같은 시도 줄의 수다. 앞줄과 시도가 같으면 앞 칸이 이미 덮고 있어 0이다. */
export function sidoSpanAt(rows: readonly SeatRow[], index: number): number {
  const sidoId = rows[index]?.sidoId;
  if (rows[index - 1]?.sidoId === sidoId) return 0;
  const next = rows.findIndex((row, at) => at > index && row.sidoId !== sidoId);
  return (next < 0 ? rows.length : next) - index;
}

export interface SeatCellLine {
  readonly text: string;
  /** `idle`은 이용권이 없는 고객의 이름이다. 이용 중인 이름보다 흐리게 그린다. */
  readonly tone: 'name' | 'idle' | 'note';
}

const NO_PASS = '이용권 없음';

/**
 * 칸에 적는 글이다. 두 줄이 다라서 두 명까지 이름을 다 적고 세 명부터 첫 이름과 `외 2명`으로 줄인다. 한 명뿐이면 `이용권 없음`을 아래에 적을
 * 자리가 있다. 시작 전, 만료, 꺼짐이 모두 그 말에 들어간다.
 */
export function seatCellLines(accounts: readonly OperatorSeatAccount[]): readonly SeatCellLine[] {
  const [first, second, ...rest] = accounts.map(({ name, active }) => ({
    text: seatCustomerName(name),
    tone: active ? ('name' as const) : ('idle' as const)
  }));
  if (first === undefined) return [];
  if (second === undefined) {
    return first.tone === 'name' ? [first] : [first, { text: NO_PASS, tone: 'note' }];
  }
  return [first, rest.length === 0 ? second : { text: `외 ${rest.length + 1}명`, tone: 'note' }];
}

/** 낭독기가 읽는 칸 이름이다. 줄인 이름까지 모두 읽고, 흐린 이름은 까닭을 말한다. */
export function seatCellLabel(row: SeatRow, cell: SeatCell): string {
  const names = cell.accounts.map(({ name, active }) =>
    active ? seatCustomerName(name) : `${seatCustomerName(name)} ${NO_PASS}`
  );
  return `${seatTitle(row, cell.item)}, ${names.length === 0 ? '고객 없음' : names.join(', ')}`;
}

/** 자리의 이름이다: `경남 김해시 육류`. */
export function seatTitle(row: Pick<SeatRow, 'sido' | 'name'>, item: OperatorSeatItem): string {
  return `${row.sido} ${row.name} ${item}`;
}
