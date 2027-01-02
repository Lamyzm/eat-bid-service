/**
 * @module 책임: 도움말 글 한 장을 왼쪽 글 목록, 가운데 한 열, 오른쪽 차례로 조립한다(#1713). 글의 꼴(그림 차례, 번호 목록, 사실)은 자료에 있는 것만 그린다.
 */
import type { ReactNode } from 'react';

import { HelpContents } from '../_steps/components/help-contents';
import { HelpFacts, HelpSteps, HelpTodo } from '../_steps/components/help-steps';
import type { HelpArticle } from '../_utils/help-article';
import { nextItem, shelfOf } from '../_utils/help-shelves';
import { plainText } from '../_utils/plain-text';
import { HelpLink } from './help-link';
import { HelpSiblings } from './help-siblings';
import { HelpText } from './help-text';
import './help-article.css';

function NextArticle({ slug }: { readonly slug: string }) {
  const next = nextItem(slug);
  if (next === null) return null;
  return (
    <HelpLink href={next.href} old={next.slug === null} data-slot='help-next'>
      <span>다음 글</span>
      <b>{next.title}</b>
    </HelpLink>
  );
}

export interface HelpTail {
  readonly id: string;
  readonly title: string;
  readonly body: ReactNode;
}

export function HelpArticleScreen({
  article,
  top,
  acts,
  tail
}: {
  readonly article: HelpArticle;
  /** 제목과 첫 문장 바로 아래에 둘 것이다. */
  readonly top?: ReactNode;
  readonly acts?: Readonly<Record<string, ReactNode>>;
  /** 차례 뒤에 붙는 자리다. */
  readonly tail?: HelpTail;
}) {
  const { slug, title, lead, before, steps, todo, facts, extra } = article;
  // 방금 읽은 글이 숨은 채 남아 있어도 겹치지 않게 글 이름을 붙인다.
  const titleId = `${slug}-title`;
  const rest = [extra, tail].flatMap((place) => place ?? []);
  return (
    <div data-slot='help-page'>
      <HelpSiblings slug={slug} />
      <article data-slot='help-article' aria-labelledby={titleId}>
        <p data-slot='help-where'>{shelfOf(slug).name}</p>
        <h1 id={titleId}>{title}</h1>
        <p data-slot='help-lead'>
          <HelpText text={lead} />
        </p>
        {before === undefined ? null : (
          <p data-slot='help-before'>
            <HelpText text={before} />
          </p>
        )}
        {top}
        {steps === undefined ? null : <HelpSteps steps={steps} acts={acts} />}
        {todo === undefined ? null : <HelpTodo lines={todo} />}
        {facts === undefined ? null : <HelpFacts lines={facts} />}
        {extra === undefined ? null : (
          <section id={extra.id} data-slot='help-tail'>
            <h2>{extra.title}</h2>
            <HelpTodo lines={extra.lines} />
          </section>
        )}
        {tail === undefined ? null : (
          <section id={tail.id} data-slot='help-tail'>
            <h2>{tail.title}</h2>
            {tail.body}
          </section>
        )}
        <NextArticle slug={slug} />
      </article>
      {steps === undefined ? null : (
        <HelpContents
          steps={steps.map((step) => ({ id: step.id, title: plainText(step.title) }))}
          rest={rest.map((place) => ({ id: place.id, title: place.title }))}
        />
      )}
    </div>
  );
}
