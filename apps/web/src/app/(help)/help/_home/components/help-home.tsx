/** @module 책임: 도움말 첫 화면을 조립한다(#1713) — 큰 찾기, 화면에 뜬 글로 찾기, 처음 쓰는 차례, 전체 도움말. */
import Link from 'next/link';

import { HELP_START_ID, HELP_TROUBLE_PATH } from '@/routing/help';

import { HelpLink } from '@/app/(help)/help/_components/help-link';
import { HelpRows } from '@/app/(help)/help/_components/help-rows';
import { HelpFind } from '@/app/(help)/help/_find/components/help-find';
import { HELP_SHELVES } from '@/app/(help)/help/_utils/help-shelves';
import { FIRST_SIGNS, signRow } from '@/app/(help)/help/_utils/help-signs';
import { StartOrder } from './start-order';
import './help-home.css';

export function HelpHome() {
  return (
    <div data-slot='help-home'>
      <div data-slot='help-hero'>
        <div>
          <h1>도움말 찾기</h1>
          <HelpFind size='big' />
        </div>
      </div>
      <div data-slot='help-first'>
        <section>
          <h2>화면에 뜬 글로 찾기</h2>
          <HelpRows rows={FIRST_SIGNS.map(signRow)} />
          <Link href={HELP_TROUBLE_PATH} data-slot='help-more'>
            문제 해결 글 모두 보기
          </Link>
        </section>
        <section id={HELP_START_ID}>
          <h2>처음이라면 이 차례로 해요</h2>
          <StartOrder />
        </section>
      </div>
      <section data-slot='help-all'>
        <h2>전체 도움말</h2>
        <div>
          {HELP_SHELVES.map(({ id, name, items }) => (
            <section key={id}>
              <h3>{name}</h3>
              <ul>
                {items.map(({ title, href, slug }) => (
                  <li key={href}>
                    <HelpLink href={href} old={slug === null}>
                      {title}
                    </HelpLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  );
}
