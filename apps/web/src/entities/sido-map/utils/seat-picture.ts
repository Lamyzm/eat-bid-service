/**
 * @module 책임: 글자로 그린 시군구 타일의 배치를 코드마다의 줄과 칸으로 읽고, 배치에 없는 코드까지 격자에 앉힌다. 어느 코드를 어디에 놓을지는 부르는 화면의
 * 배치표가 정한다 — eaT 공고지역과 참가제한지역은 서로 다른 코드 체계라 배치표도 따로 둔다(ADR 0106).
 */

export interface Seat {
  /** 1부터 센다(CSS 격자의 줄 번호). */
  readonly row: number;
  readonly column: number;
}

export type SeatTable = ReadonlyMap<string, Seat>;

/** 눈에 보이는 대로 읽는다. 윗줄이 북쪽이고 `.`은 빈자리다. */
export function readSeats(picture: string): SeatTable {
  return new Map(
    picture
      .trim()
      .split('\n')
      .flatMap((line, row) =>
        line
          .trim()
          .split(/\s+/u)
          .flatMap((code, column) =>
            code === '.' ? [] : [[code, { row: row + 1, column: column + 1 }] as const]
          )
      )
  );
}

/** 타일에 쓰는 짧은 이름이다: `창원시` → `창원`. 두 글자 이름(`중구`)은 그대로다. */
export function seatNameOf(name: string): string {
  return name.length > 2 ? name.replace(/[시군구]$/u, '') : name;
}

/** 배치에 하나도 없는 시도의 칸 수다. */
const FALLBACK_COLUMNS = 5;

export interface SeatGrid {
  readonly columns: number;
  readonly rows: number;
  readonly seats: SeatTable;
}

/** 배치에 없는 코드(새로 생긴 시군구)는 빼지 않고 마지막 줄 아래에 차례대로 이어 붙인다. */
export function seatCodes(codes: readonly string[], table: SeatTable): SeatGrid {
  const seats = new Map<string, Seat>();
  for (const code of codes) {
    const seat = table.get(code);
    if (seat !== undefined) seats.set(code, seat);
  }
  const known = [...seats.values()];
  const columns =
    known.length === 0 ? FALLBACK_COLUMNS : Math.max(...known.map(({ column }) => column));
  const lastRow = Math.max(0, ...known.map(({ row }) => row));
  codes
    .filter((code) => !seats.has(code))
    .forEach((code, index) => {
      seats.set(code, {
        row: lastRow + 1 + Math.floor(index / columns),
        column: (index % columns) + 1
      });
    });
  return { columns, rows: Math.max(1, ...[...seats.values()].map(({ row }) => row)), seats };
}
