/** @module 책임: 랜딩의 시작 단추 하나를 그린다. 처음 온 사람에게는 `이용 신청하기`, 로그인한 사람에게는 `내 홈으로`다. 크기는 부르는 자리가 고른다. */
import Link from 'next/link';

import { LANDING_ENTRY, type LandingVisitor } from '../_utils/landing-entry';

export function LandingEntryLink({
  visitor,
  className
}: {
  readonly visitor: LandingVisitor;
  readonly className: string;
}) {
  const { href, label } = LANDING_ENTRY[visitor];
  return (
    <Link className={className} href={href}>
      {label}
    </Link>
  );
}
