/**
 * @module 책임: 오늘 수집 탭의 첫 읽기(새 공고·개찰 결과 두 갈래, 시도 거름 없음)를 주입받아 나란히 실행하고 화면 모델 하나로 모은다.
 *
 * 한 갈래라도 못 읽으면 던진다 — 두 칸 중 하나를 빈 칸으로 그리면 "오늘 없음"과 "못 읽음"을 가르지 못한다. 던진 오류는 탭의 `error.tsx`가
 * 같은 머리 줄 아래 다시 시도 하나로 받는다.
 */
import type { IntakeTodayKind, IntakeTodayV1Response } from '@eatbid/contracts/api/v1/intake';

export interface TodayPage {
  readonly notices: IntakeTodayV1Response;
  readonly results: IntakeTodayV1Response;
}

export async function loadToday(
  read: (input: { readonly kind: IntakeTodayKind; readonly sido: null }) => Promise<IntakeTodayV1Response>
): Promise<TodayPage> {
  const [notices, results] = await Promise.all([
    read({ kind: 'notices', sido: null }),
    read({ kind: 'results', sido: null })
  ]);
  return { notices, results };
}
