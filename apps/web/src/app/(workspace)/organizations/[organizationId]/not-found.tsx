/** @module 책임: 숫자가 아니거나 장부에 없는 기관 ID로 들어온 학교 주소를 같은 셸·같은 틀 안의 없는 학교 화면으로 그린다. */
import { EmptyState } from '@/shared/ui/empty-state';

import { SchoolFrame } from './_components/school-frame';

export default function SchoolNotFound() {
  return (
    <SchoolFrame title='학교'>
      <EmptyState title='학교를 찾지 못했어요.' />
    </SchoolFrame>
  );
}
