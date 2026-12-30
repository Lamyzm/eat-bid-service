/**
 * @module 책임: 화면마다 캐시 빈 첫 접속의 '본문 완료' 시간 예산(ms)과 그 근거 기준선을 소유한다(#1166). 예산을 넘으면
 * `first-visit-budget.spec.ts`가 실패한다. 예산을 늘리는 변경은 기준선을 다시 재어 이 파일과 PR 본문에 함께 남긴다.
 *
 * 기준선은 합성 운영 규모 DB(1/100 자료 + 운영 통계)·사업장 10곳 계정·갓 띄운 Nest·프로덕션 build web에서 잰 값이다
 * (`pnpm --filter @eatbid/web test:e2e:first-visit`). 운영 크기 DB의 절대 시간이 아니라 회귀를 잡는 문턱이다 — 같은 하네스에서
 * 화면 하나가 크게 느려지면(직렬 폭포·N+1·색인 없는 훑기·무거운 번들) 문턱을 넘는다.
 *
 * 기준선(2026-12-20, 이 PC, 두 회차 첫 본문 ms): 결과 1546·1844, 결과 다른 공고 576·704, 넣을 공고 687·840, 공고 상세 524(한 회차),
 * 학교 643·552, 심화 분석 984·884, 심화 분석 전국 591·572. 예산은 가장 느린 회차의 약 3배를 올려 잡았다 — CI 러너(2 vCPU)가 이 PC보다
 * 느리고 측정이 두 회차뿐이라서다. 합성 자료는 운영의 1/100이라 운영 첫 접속 8.8초(결과 다른 공고, 찬 DB에서 요약 표 약 750MB를
 * 훑는 것)는 이 하네스로 재현되지 않는다 — 그 회귀는 읽기 계획 검사·operation 예산(ADR 0125)이 맡는다.
 */
export type FirstVisitScreen = {
  readonly name: string;
  /** 화면 주소. `{auctionId}`·`{organizationId}`·`{firmId}`는 harness가 합성 표본 id로 채운다. */
  readonly path: string;
  /** 캐시 빈 첫 접속 본문 완료 예산(ms). */
  readonly budgetMilliseconds: number;
};

export const FIRST_VISIT_SCREENS: readonly FirstVisitScreen[] = [
  { name: '홈', path: '/home', budgetMilliseconds: 3_000 },
  { name: '내 계정', path: '/account', budgetMilliseconds: 3_000 },
  { name: '결과', path: '/results', budgetMilliseconds: 3_000 },
  { name: '결과 다른 공고', path: '/results/others', budgetMilliseconds: 3_000 },
  { name: '넣을 공고', path: '/work', budgetMilliseconds: 3_000 },
  { name: '공고 상세', path: '/auctions/{auctionId}', budgetMilliseconds: 3_000 },
  { name: '학교', path: '/organizations/{organizationId}', budgetMilliseconds: 3_000 },
  { name: '심화 분석', path: '/analysis', budgetMilliseconds: 3_000 },
  { name: '심화 분석 전국', path: '/analysis/national', budgetMilliseconds: 3_000 }
];

export function firstVisitPath(
  screen: FirstVisitScreen,
  ids: { readonly auctionId: string; readonly organizationId: string; readonly firmId: string }
): string {
  return screen.path
    .replace('{auctionId}', ids.auctionId)
    .replace('{organizationId}', ids.organizationId)
    .replace('{firmId}', ids.firmId);
}
