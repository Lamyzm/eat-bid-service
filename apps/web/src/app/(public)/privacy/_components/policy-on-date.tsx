/** @module 책임: 어느 순간 `/privacy`를 열었을 때 보일 것 — 그날(서울) 시행 중인 방침과, 있으면 곧 바뀔 방침의 안내 — 을 고른다. */
import type { Temporal } from '@eatbid/domain';

import { policyInEffect, upcomingPolicies } from '../_utils/policy-editions';
import { policyStartText } from '../_utils/present-policy';

import { PolicyDocument } from './policy-document';
import { PolicyHeading } from './policy-heading';
import { PolicyNotice } from './policy-notice';

export function PolicyOnDate({ now }: { readonly now: Temporal.Instant }) {
  const today = now.toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  const edition = policyInEffect(today);
  return (
    <>
      <PolicyHeading title='개인정보처리방침' dates={policyStartText(edition)} />
      {upcomingPolicies(today).map((upcoming) => (
        <PolicyNotice key={upcoming.effectiveDate} upcoming={upcoming} />
      ))}
      <PolicyDocument edition={edition} />
    </>
  );
}
