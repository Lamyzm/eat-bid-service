/** @module 책임: 상태 사전의 `page.not-found`(그림·제목·뒤로·결과로 가기)를 한 덩이로 그린다. 없는 주소든 없는 공고·학교든 같은 모양이다. */
import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { stateActionLabel } from '@/shared/lib/state-action';

import { BackButton } from './back-button';
import { buttonVariants } from './button';
import { StatePage } from './state-page';

const CODE = 'page.not-found';

/** 화면 머리 아래에 들어가면 `headingLevel={2}`다. 결과 화면은 누구나 여는 첫 화면이라 돌아갈 곳으로 둔다. */
export function NotFoundState({ headingLevel = 1 }: { readonly headingLevel?: 1 | 2 }) {
  return (
    <StatePage
      art={CUSTOMER_STATES[CODE].art}
      title={customerStateCopy(CODE).title}
      headingLevel={headingLevel}
      actions={
        <>
          <BackButton label={stateActionLabel(CODE, 'back')} />
          <Link href='/today' className={buttonVariants()}>
            {stateActionLabel(CODE, 'go-home')}
          </Link>
        </>
      }
    />
  );
}
