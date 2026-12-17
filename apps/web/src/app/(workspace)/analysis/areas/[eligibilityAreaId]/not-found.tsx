/** @module 책임: 숫자가 아니거나 참가제한지역이 아닌 id로 들어온 지역 상세 주소를 심화 분석 틀 안의 `page.not-found`와 돌아갈 단추로 그린다. */
import { NotFoundState } from '@/shared/ui/not-found-state';

export default function AreaNotFound() {
  return <NotFoundState headingLevel={2} />;
}
