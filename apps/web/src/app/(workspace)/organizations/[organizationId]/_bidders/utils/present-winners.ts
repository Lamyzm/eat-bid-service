/**
 * @module 책임: 지난 공고 조건으로 거른 공고를 낙찰 업체마다 묶어 낙찰 판 줄(이름·내 사업장 표지·낙찰 건수)로 센다. 묶는 열쇠는 장부의
 * 낙찰 업체 id다 — 이름으로 묶으면 같은 이름의 다른 업체가 합쳐진다(AGENTS 2).
 */
import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export interface WinnerLine {
  readonly key: string;
  readonly name: string;
  readonly mine: boolean;
  readonly wonCount: number;
}

/**
 * 낙찰 많은 순, 같으면 최근에 딴 업체 먼저다(시안 core9 school). 누가 땄는지 가릴 수 없는 낙찰(같은 값 추첨을 관측하지 못함)은 어느
 * 업체에도 넣지 않는다 — 이름만 보고 붙이면 없는 낙찰을 만든다.
 */
export function winnerLines(rows: readonly PastRow[]): readonly WinnerLine[] {
  const byKey = new Map<string, { line: WinnerLine; last: number }>();
  for (const row of rows) {
    if (row.outcome !== 'awarded' || row.winnerKey === null) continue;
    const seen = byKey.get(row.winnerKey);
    byKey.set(row.winnerKey, {
      line: {
        key: row.winnerKey,
        // 같은 업체의 이름은 줄마다 같은 최근 라벨이다. 내 사업장 이름이 있는 줄을 앞세운다.
        name:
          seen?.line.mine === true
            ? seen.line.name
            : (row.winnerName ?? seen?.line.name ?? '이름 모름'),
        mine: seen?.line.mine === true || row.winnerMine,
        wonCount: (seen?.line.wonCount ?? 0) + 1
      },
      last: Math.max(seen?.last ?? row.at, row.at)
    });
  }
  return [...byKey.values()]
    .toSorted((left, right) => right.line.wonCount - left.line.wonCount || right.last - left.last)
    .map(({ line }) => line);
}
