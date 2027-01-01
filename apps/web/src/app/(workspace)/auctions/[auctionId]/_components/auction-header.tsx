/** @module 책임: 공고 상세 머리의 조각 — 학교 이름과 단계, 다른 공고, 공고 정보, eaT 열기 — 을 읽은 값으로 만들어 머리 줄에 넣는다. */
'use client';

import Link from 'next/link';

import { buildSchoolRoute } from '@/routing/school';
import { cn } from '@/shared/lib/cn';
import { EAT_SITE_URL } from '@/shared/lib/external-urls';
import { Badge } from '@/shared/ui/badge';
import type { TileTone } from '@/shared/ui/expand-board/board-tile';
import { buttonVariants } from '@/shared/ui/button';

import { NoticeInfo } from '../_info/components/notice-info';
import { OtherNotices } from '../_others/components/other-notices';
import { ReportButton } from '../_report/components/report-button';
import { useAuctionScope } from '../_hooks/use-auction-scope';
import { useOutcome } from '../_hooks/use-outcome';
import { useYearBasis } from '../_hooks/use-year-basis';
import { noticeFacts } from '../_utils/facts';
import { STAGE_TEXT, stageOf, type AuctionStage } from '../_utils/stage';
import { AuctionHeaderRow } from './auction-header-row';

export function AuctionHeader() {
  const { notice } = useAuctionScope();
  const outcome = useOutcome();
  const yearBasis = useYearBasis();
  const { organizationId, school, title } = notice;
  return (
    <AuctionHeaderRow
      title={
        school === null || organizationId === null ? (
          (school ?? title)
        ) : (
          <Link
            href={buildSchoolRoute({ organizationId })}
            className='underline decoration-line-2 decoration-2 underline-offset-5 transition-colors hover:text-ink-2 hover:decoration-current'
          >
            {school}
          </Link>
        )
      }
      badge={outcome.kind === 'ready' ? <StageBadge stage={stageOf(outcome.value)} /> : null}
      facts={noticeFacts(notice, yearBasis)}
      actions={
        <>
          <OtherNotices />
          <NoticeInfo>
            <ReportButton />
          </NoticeInfo>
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
            'h-11 rounded-cta bg-ink-1 px-4.5 font-bold text-panel hover:bg-ink-2 max-sm:px-3'
          )}
        >
          eaT에서 열기
        </a>
      }
    />
  );
}

/** 시안의 표지 색이다. 아직 기다릴 것이 있는 단계와 유찰만 회색에서 벗어난다. */
const STAGE_BADGE = {
  before: { tone: 'sky', className: 'bg-tile-ground text-tile-ink' },
  waiting: { tone: 'amber', className: 'bg-tile-ground text-tile-ink' },
  opened: { tone: undefined, className: 'text-ink-1' },
  failed: { tone: undefined, className: 'bg-ink-2 text-panel' }
} as const satisfies Record<AuctionStage, { tone: TileTone | undefined; className: string }>;

function StageBadge({ stage }: { readonly stage: AuctionStage }) {
  const { tone, className } = STAGE_BADGE[stage];
  return (
    <Badge
      variant='kit'
      data-tile-tone={tone}
      className={cn('h-7 rounded-row px-2.5 font-bold', className)}
    >
      {STAGE_TEXT[stage]}
    </Badge>
  );
}
