/**
 * @module 책임: 재설계 공용 부품 미리보기 화면(`/preview/parts`)을 여는 runtime 플래그 하나를 읽는다(#1177).
 *
 * 미리보기는 홈·결과·공고 상세가 지어지기 전에 조정 세션과 사장님이 부품을 직접 눌러 보는 자리이고, 고객이 볼 화면이 아니다. 그래서 운영 배포
 * 설정에는 이 값이 없고(닫힘), 로컬 개발 서버와 시험 서버만 켠다. `NEXT_PUBLIC_`이 아닌 서버 환경 값이라 요청 시점에만 읽는다(`firm-pages.ts`와
 * 같은 꼴). 값이 없거나 `on`이 아니면 없는 화면이다.
 */
export function partsPreviewOpen(): boolean {
  return process.env.EATBID_PARTS_PREVIEW === 'on';
}
