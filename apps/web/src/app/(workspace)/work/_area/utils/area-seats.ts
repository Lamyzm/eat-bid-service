/**
 * @module 책임: 시도마다 참가제한지역 타일이 설 자리를 정한다. 자리는 실제 위치를 어림한 화면 그림이고 지리 좌표가 아니다. 이름은 적지 않는다 — 이름은 응답이
 * 준다.
 */
import {
  readSeats,
  seatCodes,
  type SeatGrid,
  type SeatTable
} from '@/entities/sido-map/utils/seat-picture';

/**
 * 참가제한지역 코드(`eat:eligibility-area`)의 앞 두 자리마다 그 시도의 뒤 세 자리를 놓았다. 홈 지도의 공고지역 코드와 다른 체계라 표를 함께 쓰지 않는다.
 * 지금까지 eaT에서 본 코드만 적는다. `전체` 코드뿐인 시도(광주, 대전, 세종, 전남)는 놓을 시군구가 없다.
 */
const SEATS: Readonly<Record<string, string>> = {
  '01': `
      . 010 009   .
    022   . 017 025
    014   . 011   .
    013   .   .   .
      .   .   . 018
  `,
  '02': `
      .   . 027 028
    026 034 031 041
    035 032   . 037
      . 036 030 029
      . 040 039   .
  `,
  '03': `
      . 719   .
    047 046 045
    043 049 048
    044 042   .
  `,
  '04': `
      . 722 051
    721 723 055
      . 720 052
    058 057 053
  `,
  '07': `
      . 072
    070   .
  `,
  '08': `
      . 114 106 086 116   .   .
    084 706 103 112 085 075   .
    707 080 711 079 082 117 104
    097 710 083 111 708 081   .
      . 118 709 712 113 105   .
      . 115 107 100   .   .   .
  `,
  '09': `
    371 376 365 369 361
      . 372 375 366 364
      .   . 374 370 360
      .   . 367 373 362
      .   .   .   . 363
  `,
  '10': `
      . 406
    716 401
  `,
  '11': `
    425   . 420 422
      . 428 423   .
  `,
  '12': `
    551 558 557 554
    555 552 713 564
    550 563 559 560
      . 556 553   .
  `,
  '14': `
    606 615 613 607 617
    608 618 610 612 611
    605 603   . 620 717
    609 621 614 601   .
      . 600 619   .   .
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
  '18': `
      . 583 586 576 572 574   .
    581 589 060 063 062 580 573
    577 578 064 061 591 579 582
    588 584 575 587   . 571   .
      . 590 570 585   .   .   .
  `
};

const TABLES: ReadonlyMap<string, SeatTable> = new Map(
  Object.entries(SEATS).map(([sidoCode, picture]) => [
    sidoCode,
    new Map([...readSeats(picture)].map(([code, seat]) => [`${sidoCode}${code}`, seat]))
  ])
);

const NOTHING: SeatTable = new Map();

/** 놓을 시군구가 하나라도 있는 시도인가다. */
export const hasSeats = (sidoCode: string): boolean => TABLES.has(sidoCode);

/** 배치표의 시군구를 모두 앉히고 표에 없는 코드를 이어 붙인다. 지역 이름이 늦게 와도 격자의 크기가 바뀌지 않는다. */
export function seatAreas(sidoCode: string, codes: readonly string[] = []): SeatGrid {
  const table = TABLES.get(sidoCode) ?? NOTHING;
  return seatCodes([...new Set([...table.keys(), ...codes])], table);
}
