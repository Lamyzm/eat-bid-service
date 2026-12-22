/**
 * @module 책임: 성적 판의 기간 단추(달별 추이 3·6·12달, 다시 계산한 성적 1·2·3년)가 가는 주소의 꼴을 정한다. 단추를 그리는 쪽은 주소를 만들 수
 * 없어(routing 층을 부를 수 없다) 화면이 만든 주소를 받는데, 옛 성적 화면(`/review`)과 운영 업체 성적 화면이 같은 판을 쓰는 동안 둘의 주소를
 * 모두 받아야 한다. 옛 성적 화면을 걷으면 앞의 둘을 지운다(#1185).
 */

export type ReviewScreenHref =
  | '/review'
  | `/review?${string}`
  | `/admin/firms/${string}/review`
  | `/admin/firms/${string}/review?${string}`;
