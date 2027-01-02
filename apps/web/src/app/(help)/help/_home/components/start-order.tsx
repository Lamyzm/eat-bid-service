/**
 * @module 책임: 처음 쓰는 차례 네 단계를, 그 단계에서 보게 될 화면의 작은 그림과 함께 세운다(#1713). 그림은 글을 읽지 않는 사람이 차례를 알아보게 하는 것이라 읽어 주지 않는다.
 */
import type { ReactNode } from 'react';

import type { HelpArticleSlug } from '@/routing/help';
import { GoogleMark } from '@/shell/auth/google-mark';

import { HelpLink } from '@/app/(help)/help/_components/help-link';
import { ExtensionIcon } from '@/app/(help)/help/_picture/components/picture-parts';
import { EXAMPLE } from '@/app/(help)/help/_picture/utils/example-notice';
import { START_ORDER } from '@/app/(help)/help/_utils/help-shelves';
import './start-order.css';

const MINIS: Partial<Record<HelpArticleSlug, ReactNode>> = {
  'sign-in-and-register': (
    <span data-slot='mini-button' data-look='google'>
      <i>
        <GoogleMark />
      </i>
      Google로 로그인
    </span>
  ),
  install: (
    <>
      <ExtensionIcon />
      <span data-slot='mini-button' data-look='store'>
        Chrome에 추가
      </span>
    </>
  ),
  'value-pass-waiting': (
    <span data-slot='mini-pass'>
      이용권<b>30일</b>남았어요
    </span>
  ),
  'fill-amount': (
    <span data-slot='mini-value'>
      <b>{EXAMPLE.rate}</b>
      <span>금액 칸에 넣기</span>
    </span>
  )
};

export function StartOrder() {
  return (
    <ol data-slot='start-order'>
      {START_ORDER.map(({ title, href, slug }) => (
        <li key={href}>
          <HelpLink href={href}>
            <span>{title}</span>
            <span data-slot='start-mini' data-of={slug} aria-hidden='true'>
              {slug === null ? null : MINIS[slug]}
            </span>
          </HelpLink>
        </li>
      ))}
    </ol>
  );
}
