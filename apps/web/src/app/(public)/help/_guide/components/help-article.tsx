/**
 * @module 책임: 도움말 글 하나를 화면 하나로 그린다. 왼쪽(좁은 창에서는 위)에는 놓는 쪽이 넣은 그림이나 목록, 오른쪽에는 제목과 번호 단계가
 * 선다. 글 id가 확장 패널과 사이트 화면이 링크하는 주소 이름이다.
 */
import type { ReactNode } from 'react';

import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import type { HelpArticle as HelpArticleData } from '../utils/help-guide';
import { HELP_FIND_ID } from '../utils/help-place';

import { HelpContactLine } from './help-contact';
import { HelpPick, HelpScreen } from './help-selection';
import { StepText } from './step-text';

import './help-article.css';

export function HelpArticle({
  article,
  side
}: {
  readonly article: HelpArticleData;
  readonly side: ReactNode;
}) {
  const titleId = `${article.id}-title`;
  return (
    <HelpScreen id={article.id} labelledBy={titleId}>
      <article data-slot='help-article' aria-labelledby={titleId}>
        <div data-slot='help-article-side'>{side}</div>
        <div data-slot='help-article-text'>
          <h1 id={titleId}>{article.title}</h1>
          <ol>
            {article.steps.map((step, index) => (
              <li key={step}>
                {/* 몇째 단계인지는 `ol`이 낭독기에 준다. */}
                <span aria-hidden='true'>{index + 1}</span>
                <p>
                  <StepText text={step} />
                </p>
              </li>
            ))}
          </ol>
          {article.contact ? <HelpContactLine /> : null}
          <HelpPick
            to={HELP_FIND_ID}
            data-slot='guide-button'
            data-look='plain'
            className={buttonVariants()}
          >
            <Icons.chevronLeft aria-hidden='true' />
            다른 문구 찾기
          </HelpPick>
        </div>
      </article>
    </HelpScreen>
  );
}
