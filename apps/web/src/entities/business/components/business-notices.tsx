/**
 * @module 책임: 사업장이 없거나 등록한 사업자번호의 투찰 기록을 아직 못 찾은 계정에 화면마다 같은 블록(상태 사전 `block.no-business`·
 * `firm.unobserved`)을 그린다. 다섯 화면이 같은 사실을 같은 말과 같은 할 일로 말하게 한다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { stateActionLabel } from '@/shared/lib/state-action';
import { EmptyState } from '@/shared/ui/empty-state';

const linkClass = 'text-body font-bold text-brand-strong hover:underline';

/** 사업장 등록은 처음 설정 화면이 소유한다. */
const REGISTER_HREF = '/account';

export function NoBusinessNotice() {
  return (
    <EmptyState
      title={customerStateCopy('block.no-business').title}
      action={
        <Link href={REGISTER_HREF} className={linkClass}>
          {stateActionLabel('block.no-business', 'register')}
        </Link>
      }
    />
  );
}

/**
 * 등록은 했지만 그 번호가 eaT 명단에 한 번도 나오지 않은 상태다. 번호를 잘못 넣었을 때가 가장 흔해 다시 넣는 길을 둔다. 연락처 줄은
 * 운영 설정(#401)이 생긴 뒤에 붙는다 — 번호가 없으면 줄을 그리지 않는 규칙과 같다(state-words §3.1).
 */
export function UnobservedFirmNotice() {
  return (
    <EmptyState
      title={customerStateCopy('firm.unobserved').title}
      action={
        <Link href={REGISTER_HREF} className={linkClass}>
          {stateActionLabel('firm.unobserved', 'register')}
        </Link>
      }
    />
  );
}
