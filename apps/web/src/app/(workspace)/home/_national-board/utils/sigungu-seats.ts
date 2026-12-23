/**
 * @module 책임: 시도마다 시군구 타일이 설 자리(줄과 칸)를 정한다. 자리는 실제 위치를 어림해 격자에 놓은 화면 그림이고 지리 좌표가 아니다(`docs/product/map-design.md`
 * 타일 배치표). 이름은 적지 않는다 — 이름은 응답이 준다.
 */

/**
 * 시도 코드마다 놓은 시군구 코드다. 둘 다 eaT 공고지역 체계(`eat:auction-location-sido`·`eat:auction-location-sigungu`)이고 참가제한지역 코드(`15653` 꼴)가
 * 아니다. 눈에 보이는 대로 읽는다 — 윗줄이 북쪽이고 `.`은 빈자리다.
 */
const SEATS: Readonly<Record<string, string>> = {
  '1': `
      .   .  10   9   .
      .  22   3  17  25
      4  14  23  11   6
     19  13  24  16   2
      7  20  21   1  18
      8  12  15   .   .
      .   5   .   .   .
  `,
  '2': `
      .  33  27  28
     26  34  31  41
     35  32  38  37
      .  36  30  29
      .  40  39   .
  `,
  '3': `
      . 719   .
     47  46  45
     43  49  48
     44  42   .
  `,
  '4': `
     50 722  51
    721 723  55
      . 720  52
     58  57  53
  `,
  '6': `
     68  65   .
     67  69  66
  `,
  '7': `
      .  74  72
     73  70  71
  `,
  '8': `
      . 114 106  86 116   .   .
     84 706 103 112  85  75   .
    707  80 711  79  82 117 104
     97 710  83 111 708  81   .
      . 118 709 712 113 105   .
      . 115 107 100   .   .   .
  `,
  '9': `
    371 376 365 369 361
      . 372 375 366 364
      . 377 374 370 360
      . 368 367 373 362
      .   .   .   . 363
  `,
  '10': `
    408 405 412 406
    716 407 400 401
    404 402   .   .
      . 403   .   .
  `,
  '11': `
    434 427 424 429 715
      . 435 431 421 718
    425 433 426 420 422
      . 428   . 423   .
  `,
  '12': `
    551 558 557 554
    555 552 713 564
    550 563 559 560
      . 556 553   .
  `,
  '14': `
    606 615 613 607 617 616
    608 618 610 612 611   .
    605 603 604 620 717   .
    609 621 614 601   .   .
    602 600 619   .   .   .
  `,
  '15': `
      . 651 669 663 656 659
    668 658 660 667 714 653
    666 661 657 652   .   .
      . 654   . 665 650   .
  `,
  '16': `
    701
    700
  `,
  '17': `
    718
  `,
  '18': `
      . 583 586 576 572 574   .
    581 589  60  63  62 580 573
    577 578  64  61 591 579 582
    588 584 575 587   . 571   .
      . 590 570 585   .   .   .
  `
};

export interface Seat {
  /** 1부터 센다(CSS 격자의 줄 번호). */
  readonly row: number;
  readonly column: number;
}

/** 시군구 코드는 전국에서 하나뿐이라 시도를 묻지 않고 찾는다. */
const SEAT_OF: ReadonlyMap<string, Seat> = new Map(
  Object.values(SEATS).flatMap((picture) =>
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
  )
);

/** 배치에 하나도 없는 시도의 칸 수다. */
const FALLBACK_COLUMNS = 5;

/**
 * 한 시도의 시군구를 격자에 앉힌다. 배치에 없는 코드(새로 생긴 시군구)는 빼지 않고 마지막 줄 아래에 차례대로 이어 붙인다.
 */
export function seatSigungus(codes: readonly string[]): {
  readonly columns: number;
  readonly rows: number;
  readonly seats: ReadonlyMap<string, Seat>;
} {
  const seats = new Map<string, Seat>();
  for (const code of codes) {
    const seat = SEAT_OF.get(code);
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
