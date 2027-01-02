/** @module 책임: 설명서 끝의 두 칸 — 알아 둘 점, 화면에 뜬 글에서 도움말 글로 가는 목록 — 을 그린다(#1633). */
import Link from 'next/link';

import { buildHelpArticleRoute } from '@/routing/help';
import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { MANUAL_NOTES, MANUAL_STUCK } from '../utils/manual-notes';

import './manual-tail.css';

export function ManualTail() {
  return (
    <div data-slot='manual-tail'>
      <section id='know' aria-labelledby='know-title'>
        <h2 id='know-title'>알아 둘 점</h2>
        <ul>
          {MANUAL_NOTES.map(({ fact, more }) => (
            <li key={fact} data-slot='manual-note'>
              <b>{fact}</b>
              {more === undefined ? null : <span>{more}</span>}
            </li>
          ))}
        </ul>
      </section>
      <section id='stuck' aria-labelledby='stuck-title'>
        <h2 id='stuck-title'>화면에 이 문구가 나오면</h2>
        <ul>
          {MANUAL_STUCK.map(({ title, help }) => (
            <li key={help}>
              <Link href={buildHelpArticleRoute(help)} data-slot='manual-stuck'>
                {title}
                <Icons.chevronRight aria-hidden='true' />
              </Link>
            </li>
          ))}
        </ul>
        <Link href='/help' data-slot='guide-button' data-look='ink' className={buttonVariants()}>
          도움말 모두 보기
        </Link>
      </section>
    </div>
  );
}
