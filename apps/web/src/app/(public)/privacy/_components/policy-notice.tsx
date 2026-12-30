/** @module 책임: 아직 시행하지 않은 방침이 언제 무엇을 바꾸는지 지금 방침 위에 먼저 알린다(방침 13절의 시행 7일 전 공지). */
import { buildPrivacyEditionRoute } from '@/routing/privacy';

import type { PolicyEdition } from '../_utils/policy-editions';
import { policyDateText } from '../_utils/present-policy';

import { PolicyChangeTable } from './policy-change-table';
import { PolicyLink } from './policy-link';

export function PolicyNotice({ upcoming }: { readonly upcoming: PolicyEdition }) {
  // 시행을 기다리는 방침이 둘이면 안내도 둘이라 제목 id를 시행일로 나눈다.
  const titleId = `privacy-notice-${upcoming.effectiveDate}`;
  return (
    <section
      aria-labelledby={titleId}
      className='grid gap-3 rounded-panel bg-panel p-5 text-body break-keep text-pretty text-ink-2 shadow-panel'
    >
      <h2 id={titleId} className='text-body font-bold text-ink-1'>
        {policyDateText(upcoming.effectiveDate)}부터 개인정보처리방침이 바뀝니다
      </h2>
      <p>
        바뀌는 내용은 아래와 같습니다.{' '}
        <PolicyLink href={buildPrivacyEditionRoute(upcoming.effectiveDate)}>
          개정 방침 전문 보기
        </PolicyLink>
      </p>
      <PolicyChangeTable edition={upcoming} />
    </section>
  );
}
