/** @module 책임: 공고 상세 머리의 조각 — 학교 이름과 단계, 다른 공고, 공고 정보, eaT 열기, 기준 사업장 — 을 읽은 값으로 만들어 머리 줄에 넣는다. */
'use client';

import Link from 'next/link';

import { buildSchoolRoute } from '@/routing/school';
import { cn } from '@/shared/lib/cn';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { Badge } from '@/shared/ui/badge';
import { buttonVariants } from '@/shared/ui/button';

import { NoticeInfo } from '../_info/components/notice-info';
import { OtherNotices } from '../_others/components/other-notices';
import { useAuctionScope } from '../_hooks/use-auction-scope';
import { useOutcome } from '../_hooks/use-outcome';
import { noticeFacts } from '../_utils/facts';
import { STAGE_TEXT, stageOf } from '../_utils/stage';
import { AuctionHeaderRow } from './auction-header-row';
import { StandingPicker } from './standing-picker';

export function AuctionHeader() {
  const { notice } = useAuctionScope();
  const outcome = useOutcome();
  const { organizationId, school, title } = notice;
  return (
    <AuctionHeaderRow
      title={
        school === null || organizationId === null ? (
          (school ?? title)
        ) : (
          <Link
            href={buildSchoolRoute({ organizationId })}
            className='underline decoration-line-2 decoration-2 underline-offset-5 hover:decoration-current'
          >
            {school}
          </Link>
        )
      }
      badge={
        outcome.kind === 'ready' ? (
          <Badge variant='kit' className='h-7 rounded-row px-2.5 font-bold text-ink-1'>
            {STAGE_TEXT[stageOf(outcome.value)]}
          </Badge>
        ) : null
      }
      facts={noticeFacts(notice)}
      picker={<StandingPicker />}
      actions={
        <>
          <OtherNotices />
          <NoticeInfo />
        </>
      }
      primary={
        <a
          href={EAT_SITE_URL}
          target='_blank'
          rel='noopener noreferrer'
          aria-label='eaT에서 열기, 첫 화면이 새 창으로 열림'
          className={cn(
            buttonVariants({ size: 'md' }),
            'h-11 rounded-cta bg-ink-1 px-4.5 font-bold text-panel hover:bg-ink-2'
          )}
        >
          eaT에서 열기
        </a>
      }
    />
  );
}
