/**
 * @module 책임: 재설계 공용 부품 미리보기 화면(`/preview/parts/**`)을 여는 조건 하나를 판정한다(#1177).
 *
 * 미리보기는 홈·결과·공고 상세가 지어지기 전에 조정 세션과 사장님이 부품을 직접 눌러 보는 자리이고, 고객이 볼 화면이 아니다. 그래서 두 겹으로
 * 닫는다 — 서버 환경 값 `EATBID_PARTS_PREVIEW=on`이 있고, 프로덕션 build가 아닐 때(개발 서버)만 연다. 운영 배포 설정에 값이 잘못 들어가도
 * 프로덕션 build는 늘 없는 화면이다. `NEXT_PUBLIC_`이 아닌 서버 값이라 요청 시점에만 읽는다(`firm-pages.ts`와 같은 꼴).
 */
export function partsPreviewOpen(
  env: { readonly EATBID_PARTS_PREVIEW?: string; readonly NODE_ENV?: string } = process.env
): boolean {
  return env.EATBID_PARTS_PREVIEW === 'on' && env.NODE_ENV !== 'production';
}
