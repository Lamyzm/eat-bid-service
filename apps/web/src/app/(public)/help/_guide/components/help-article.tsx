/** @module 책임: 도움말 글 하나(제목·번호 단계·문의 줄)를 그린다. 글 id가 web 표지·확장 패널이 링크하는 anchor다. */
import type { HelpArticle as HelpArticleData } from '../utils/help-guide';

import { HelpContactLine } from './help-contact';
import { StepText } from './step-text';

export function HelpArticle({ article }: { readonly article: HelpArticleData }) {
  const titleId = `${article.id}-title`;
  return (
    // 표지에서 링크로 바로 들어온 사람이 글 머리를 알아보도록 `:target`일 때 왼쪽 띠를 칠한다.
    <article
      id={article.id}
      aria-labelledby={titleId}
      className='grid scroll-mt-28! gap-3 border-s-2 border-transparent ps-4 -ms-4.5 target:border-primary'
    >
      <h3 id={titleId} className='text-body font-bold text-balance text-ink-1'>
        {article.title}
      </h3>
      <ol className='grid max-w-prose list-decimal gap-1.5 ps-6 text-body text-ink-2 marker:font-semibold marker:text-ink-3'>
        {article.steps.map((step) => (
          <li key={step} className='ps-1 break-keep text-pretty'>
            <StepText text={step} />
          </li>
        ))}
      </ol>
      {article.contact ? <HelpContactLine /> : null}
    </article>
  );
}
