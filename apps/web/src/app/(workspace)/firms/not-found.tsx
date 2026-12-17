/**
 * @module 책임: 업체 화면이 닫혀 있거나(플래그 꺼짐) 없는 업체 ID로 들어온 업체 주소를 같은 셸·같은 틀 안의 `page.not-found`와 돌아갈 단추로
 * 그린다. 닫힌 화면과 없는 화면을 같은 화면으로 그린다 — 문 둘 전에는 업체 자료를 하나도 내보내지 않는다(ADR 0099 결정 7).
 */
import { NotFoundState } from '@/shared/ui/not-found-state';

import { FirmsFrame, FirmsTitle } from './_components/firms-frame';

export default function FirmsNotFound() {
  return (
    <FirmsFrame width='flow' slot='firms-not-found' heading={<FirmsTitle>업체</FirmsTitle>}>
      <NotFoundState headingLevel={2} />
    </FirmsFrame>
  );
}
