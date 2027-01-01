/**
 * @module 책임: eaT 공고 옆에 eatbid 추천이 나온 크롬 창을 그림으로 그린다. 도움말 첫 화면과 설치 안내의 마지막 단계가 쓴다(#1596).
 * eaT 화면은 실제와 똑같지 않은 예시라 그림 안에 `예시 화면`이라고 적는다.
 */
import { Icons } from '@/shared/ui/icons';

import { ExtensionMark, PanelBar, PanelNotice, ValueSlab } from './panel-picture';

import './figures.css';

const PUZZLE_PATH =
  'M9.2 5.2a2 2 0 1 1 4 0H17a1.3 1.3 0 0 1 1.3 1.3v3.3a2 2 0 1 1 0 4V18a1.3 1.3 0 0 1-1.3 1.3H6A1.3 1.3 0 0 1 4.7 18v-3.6a2.1 2.1 0 0 0 0-4.2V6.5A1.3 1.3 0 0 1 6 5.2z';

function Toolbar({ ringed }: { readonly ringed: boolean }) {
  return (
    <div data-slot='figure-toolbar'>
      <Icons.arrowLeft />
      <Icons.arrowRight />
      <Icons.replay />
      <span data-slot='figure-address'>
        ns.eat.co.kr
        <Icons.exclusive />
      </span>
      <span data-slot='figure-tool' data-ringed={ringed ? '' : undefined}>
        <ExtensionMark />
      </span>
      <span data-slot='figure-tool' data-grey=''>
        <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'>
          <path d={PUZZLE_PATH} />
        </svg>
      </span>
      <Icons.account />
      <Icons.ellipsis />
    </div>
  );
}

function NoticePage() {
  return (
    <div data-slot='figure-page'>
      <div data-slot='figure-detail'>
        <div data-slot='figure-heading'>
          공고 상세<small>예시 화면</small>
        </div>
        <div data-slot='figure-rows'>
          <span>기관</span>
          <span>예시중학교</span>
          <span>마감</span>
          <span>
            <i data-slot='figure-line' data-length='short' />
          </span>
          <span>기초금액</span>
          <span>3,960,000원</span>
          <span>입찰금액</span>
          <span>
            <i data-slot='figure-field' />
          </span>
        </div>
        <i data-slot='figure-line' />
        <i data-slot='figure-line' />
        <i data-slot='figure-line' />
      </div>
    </div>
  );
}

/** `ringed`를 켜면 주소창 옆 파란 e 단추에 테를 두른다. 놓는 쪽이 그림의 뜻(role·이름)을 정한다. */
export function EatWindow({ ringed = false }: { readonly ringed?: boolean }) {
  return (
    <div data-slot='eat-window' aria-hidden='true'>
      <div data-slot='figure-tabs'>
        <span>eaT</span>
        <Icons.minus />
        <Icons.close />
      </div>
      <Toolbar ringed={ringed} />
      <div data-slot='figure-body'>
        <NoticePage />
        <div data-slot='figure-side'>
          <PanelBar />
          <PanelNotice />
          <ValueSlab />
        </div>
      </div>
    </div>
  );
}
