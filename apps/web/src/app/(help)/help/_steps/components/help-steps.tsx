/** @module 책임: 글의 차례를 그린다. 그림이 붙는 차례는 번호 제목, 한두 문장, 창 그림으로, 그림 없이 끝나는 차례는 번호 목록으로 세운다(#1713). */
import type { ReactNode } from 'react';

import { HelpText } from '@/app/(help)/help/_components/help-text';
import { HelpPicture } from '@/app/(help)/help/_picture/components/help-picture';
import type { HelpStep } from '@/app/(help)/help/_utils/help-article';
import './help-steps.css';

export function HelpSteps({
  steps,
  acts = {}
}: {
  readonly steps: readonly HelpStep[];
  /** 그림 앞에 실제로 누를 것을 두는 단계다. 열쇠는 단계의 이름이다. */
  readonly acts?: Readonly<Record<string, ReactNode>>;
}) {
  return (
    <ol data-slot='help-steps'>
      {steps.map(({ id, title, text, picture }, index) => (
        <li key={id} id={id}>
          <h2>
            <span>{index + 1}</span>
            <b>
              <HelpText text={title} title />
            </b>
          </h2>
          <p>
            <HelpText text={text} />
          </p>
          {acts[id]}
          {picture === undefined ? null : <HelpPicture name={picture} />}
        </li>
      ))}
    </ol>
  );
}

export function HelpTodo({ lines }: { readonly lines: readonly string[] }) {
  return (
    <ol data-slot='help-todo'>
      {lines.map((line, index) => (
        <li key={line}>
          <span aria-hidden='true'>{index + 1}</span>
          <p>
            <HelpText text={line} />
          </p>
        </li>
      ))}
    </ol>
  );
}

export function HelpFacts({ lines }: { readonly lines: readonly string[] }) {
  return (
    <ul data-slot='help-facts'>
      {lines.map((line) => (
        <li key={line}>
          <p>
            <HelpText text={line} />
          </p>
        </li>
      ))}
    </ul>
  );
}
