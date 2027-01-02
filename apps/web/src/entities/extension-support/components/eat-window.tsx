/**
 * @module 책임: eaT 공고를 연 크롬 창을 그림으로 그린다. 패널이 열려 eatbid 추천이 나온 모습은 도움말 첫 화면과 휴대폰 안내가, 열기 전 모습은 설치 안내의
 * 마지막 단계가 쓴다(#1596·#1633).
 * eaT 화면은 실제와 똑같지 않은 예시라 그림 안에 `예시 화면`이라고 적는다.
 */
import { Icons } from '@/shared/ui/icons';

import { DoorPicture } from './door-picture';
import { ExtensionMark, PanelBar, PanelNotice, ValueSlab } from './panel-picture';

import './figures.css';

const PUZZLE_PATH =
  'M9.2 5.2a2 2 0 1 1 4 0H17a1.3 1.3 0 0 1 1.3 1.3v3.3a2 2 0 1 1 0 4V18a1.3 1.3 0 0 1-1.3 1.3H6A1.3 1.3 0 0 1 4.7 18v-3.6a2.1 2.1 0 0 0 0-4.2V6.5A1.3 1.3 0 0 1 6 5.2z';

function Toolbar() {
  return (
    <div data-slot='figure-toolbar'>
      <Icons.arrowLeft />
      <Icons.arrowRight />
      <Icons.replay />
      <span data-slot='figure-address'>
        ns.eat.co.kr
        <Icons.exclusive />
      </span>
      <span data-slot='figure-tool'>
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

/**
 * `opened`를 끄면 패널을 열기 전이라 오른쪽에 `eatbid 열기`가 있고 그 단추에 테를 두른다. 확장이 패널을 열면 단추를 숨기므로 둘을 함께 그리지 않는다.
 * 놓는 쪽이 그림의 뜻(role·이름)을 정한다.
 */
export function EatWindow({ opened = true }: { readonly opened?: boolean }) {
  return (
    <div data-slot='eat-window' data-closed={opened ? undefined : ''} aria-hidden='true'>
      <div data-slot='figure-tabs'>
        <span>eaT</span>
        <Icons.minus />
        <Icons.close />
      </div>
      <Toolbar />
      <div data-slot='figure-body'>
        <NoticePage />
        {opened ? (
          <div data-slot='figure-side'>
            <PanelBar />
            <PanelNotice />
            <ValueSlab />
          </div>
        ) : (
          <span data-slot='figure-door-place'>
            <DoorPicture />
          </span>
        )}
      </div>
    </div>
  );
}
