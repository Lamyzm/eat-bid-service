/** @module 책임: 숫자가 아니거나 장부에 없는 기관 ID로 들어온 학교 주소를 같은 셸·같은 틀 안의 `page.not-found`와 돌아갈 단추로 그린다. */
import { NotFoundState } from '@/shared/ui/not-found-state';

import { SchoolFrame, SchoolTitle } from './_components/school-frame';

export default function SchoolNotFound() {
  return (
    <SchoolFrame heading={<SchoolTitle>학교</SchoolTitle>}>
      <NotFoundState headingLevel={2} />
    </SchoolFrame>
  );
}
