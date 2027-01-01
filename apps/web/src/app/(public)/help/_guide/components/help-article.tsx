/**
 * @module 책임: 도움말 답 칸의 글 하나(어느 길의 글인지·제목·번호 단계·다음 단계·문의 줄)를 그린다. 글 id가 web 표지·확장 패널이 링크하는
 * anchor다. 확장 추가하기 글은 사이드 패널을 못 돌리는 오래된 크롬에서 단계보다 먼저 안내를 보인다(#1115).
 */
import { HELP_GUIDE_ANCHORS } from '@eatbid/state-words';
import Link from 'next/link';

import { SidePanelTooOldIfNeeded } from '@/entities/extension-support/components/side-panel-too-old';
import { buttonVariants } from '@/shared/ui/button';
import type { HelpArticle as HelpArticleData } from '../utils/help-guide';

import { HelpContactLine } from './help-contact';
import { HelpPick } from './help-selection';
import { StepText } from './step-text';

export interface HelpNext {
  readonly id: string;
  readonly title: string;
}

export function HelpArticle({
  article,
  section,
  next
}: {
  readonly article: HelpArticleData;
  readonly section: string | null;
  readonly next: HelpNext | null;
}) {
  const titleId = `${article.id}-title`;
  return (
    // 카드를 누르면 초점이 이 글로 온다. 낭독기가 고른 글의 제목부터 읽고, 키보드는 글 안 링크로 이어 간다.
    <article
      id={article.id}
      aria-labelledby={titleId}
      tabIndex={-1}
      className='grid scroll-mt-28! gap-4 outline-none'
    >
      <div className='grid gap-1'>
        {section === null ? null : <p className='text-table text-ink-3'>{section}</p>}
        <h2 id={titleId} className='text-heading font-bold text-balance text-ink-1'>
          {article.title}
        </h2>
      </div>
      {article.id === HELP_GUIDE_ANCHORS.install ? (
        <>
          <Link href='/extension' className={buttonVariants({ className: 'justify-self-start' })}>
            사진으로 보기
          </Link>
          <SidePanelTooOldIfNeeded className='rounded-panel bg-caution-weak p-4' />
        </>
      ) : null}
      {/* 번호는 시안의 둥근 표로 그린다. 몇째 단계인지는 `ol`이 낭독기에 준다. */}
      <ol className='grid gap-3.5'>
        {article.steps.map((step, index) => (
          <li
            key={step}
            className='grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3 text-label leading-6 text-ink-1'
          >
            <span
              aria-hidden='true'
              className='inline-flex size-7 items-center justify-center rounded-full bg-press text-label font-bold text-ink-1 tabular-nums'
            >
              {index + 1}
            </span>
            <span className='break-keep text-pretty'>
              <StepText text={step} />
            </span>
          </li>
        ))}
      </ol>
      {next === null ? null : (
        <HelpPick
          id={next.id}
          className='pressable grid gap-0.5 rounded-control bg-surface px-3.5 py-3 text-table text-ink-3 outline-none hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50'
        >
          다음 단계
          <span className='text-label font-semibold text-ink-1'>{next.title} ›</span>
        </HelpPick>
      )}
      {article.contact ? <HelpContactLine className='border-t border-line pt-3.5' /> : null}
    </article>
  );
}
