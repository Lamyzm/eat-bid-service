/** @module 책임: 글 오른쪽의 `이 글의 차례`를 그리고 지금 읽는 자리에 표시를 단다(#1713). */
'use client';

import { useReadingPlace } from '../hooks/use-reading-place';
import './help-contents.css';

export interface HelpPlace {
  readonly id: string;
  readonly title: string;
}

export function HelpContents({
  steps,
  rest
}: {
  readonly steps: readonly HelpPlace[];
  /** 번호가 없는 자리다. */
  readonly rest: readonly HelpPlace[];
}) {
  const now = useReadingPlace([...steps, ...rest].map(({ id }) => id));
  const mark = (id: string) => (id === now ? 'location' : undefined);
  return (
    <nav aria-label='이 글의 차례' data-slot='help-contents'>
      <b>이 글의 차례</b>
      <ol>
        {steps.map(({ id, title }) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={mark(id)}>
              {title}
            </a>
          </li>
        ))}
      </ol>
      {rest.map(({ id, title }) => (
        <a key={id} href={`#${id}`} aria-current={mark(id)}>
          {title}
        </a>
      ))}
    </nav>
  );
}
