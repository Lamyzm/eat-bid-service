/**
 * @module 책임: 업체 장부 판의 틀 — 제목, `이 업체 값 보기`와 `성적 보기` 링크 — 을 그린다. 장부를 읽는 동안의 뼈대와 다 읽은 표가 같은 머리를 써 자리가
 * 밀리지 않는다(#1735). 사장님 화면 부품은 들이지 않고 이 업체의 운영 성적 화면(`…/review`)으로 보낸다(README §5.4, #1176).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { buildFirmBrowseRoute, buildFirmReviewRoute } from '@/routing/admin';

/** 글은 작게 두고 누르는 자리만 44px로 넓힌다. */
const TOUCH_LINK = 'relative after:absolute after:-inset-x-2 after:-inset-y-3 hover:underline';

interface LedgerFrameProps {
  /** 업체를 아직 모르는 첫 뼈대는 null이고 링크를 그리지 않는다. */
  readonly supplierPartyId: string | null;
  /** 제목 옆의 작은 글이다. */
  readonly summary?: ReactNode;
  readonly children: ReactNode;
}

export function LedgerFrame({ supplierPartyId, summary, children }: LedgerFrameProps) {
  return (
    <section
      aria-labelledby='firm-ledger-title'
      className='@container/ledger grid content-start rounded-panel bg-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3.5 pt-4 pb-3'>
        <h2
          id='firm-ledger-title'
          className='flex flex-wrap items-baseline gap-x-2 text-body font-bold'
        >
          최근 투찰 공고
          {summary}
        </h2>
        {supplierPartyId === null ? null : (
          <div className='flex gap-4 text-label font-semibold text-brand-strong'>
            <Link href={buildFirmBrowseRoute(supplierPartyId)} className={TOUCH_LINK}>
              이 업체 값 보기
            </Link>
            <Link href={buildFirmReviewRoute(supplierPartyId)} className={TOUCH_LINK}>
              성적 보기
            </Link>
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
