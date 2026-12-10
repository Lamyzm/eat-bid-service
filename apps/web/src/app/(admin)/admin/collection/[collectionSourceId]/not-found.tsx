/** @module 책임: 숫자가 아니거나 없는 수집 모드 주소를 운영 탭이 남은 같은 틀 안에서 `page.not-found` 그림·제목과 수집 보드로 돌아가는 단추로 그린다. */
import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { stateActionLabel } from '@/shared/lib/state-action';
import { BackButton } from '@/shared/ui/back-button';
import { buttonVariants } from '@/shared/ui/button';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { StatePage } from '@/shared/ui/state-page';

const TITLE_ID = 'collection-source-title-not-found';
const CODE = 'page.not-found';

// 공용 `NotFoundState`는 고객 결과 화면으로 돌려보낸다. 운영자가 돌아갈 곳은 수집 보드라 단추만 바꾼다.
export default function CollectionSourceNotFound() {
  return (
    <PageFrame
      width='wide'
      labelledBy={TITLE_ID}
      slot='admin-collection-source'
      className='gap-4 pt-5'
    >
      <PageHeader id={TITLE_ID} title='수집' />
      <StatePage
        art={CUSTOMER_STATES[CODE].art}
        title={customerStateCopy(CODE).title}
        headingLevel={2}
        actions={
          <>
            <BackButton label={stateActionLabel(CODE, 'back')} />
            <Link href='/admin/collection' className={buttonVariants()}>
              수집으로 가기
            </Link>
          </>
        }
      />
    </PageFrame>
  );
}
