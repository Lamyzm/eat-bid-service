/**
 * @module 책임: 그림 속 크롬 웹 스토어와 크롬이 띄우는 창 둘(추가 확인, 확장 목록)을 그린다(#1713). 글자는 한국어 크롬 그대로다.
 */
import { Icons } from '@/shared/ui/icons';

import { ExtensionIcon, From, Hit, Line, Until } from './picture-parts';
import './store-page.css';

/** 스토어의 확장 소개 화면이다. 추가한 뒤에는 단추가 바뀐다. */
export function StorePage({ step }: { readonly step: 'add' | 'adding' }) {
  const add = <span data-slot='store-button'>Chrome에 추가</span>;
  return (
    <div data-slot='store-page'>
      <p data-slot='store-name'>Chrome 웹 스토어</p>
      <div data-slot='store-item'>
        <ExtensionIcon />
        <b>eatbid</b>
        {step === 'add' ? (
          <Hit place='store'>{add}</Hit>
        ) : (
          <div data-slot='picture-swap'>
            <Until>{add}</Until>
            <From>
              <span data-slot='store-button' data-look='sky'>
                Chrome에서 삭제
              </span>
            </From>
          </div>
        )}
      </div>
      <Line wide='long' />
      <Line wide='middle' />
      <Line wide='long' />
    </div>
  );
}

/** 진한 단추가 `취소`다. 잘못 누르기 쉬워 실제 크롬의 차례와 색을 그대로 둔다. */
export function ConfirmPop({ hit }: { readonly hit: boolean }) {
  const add = (
    <span data-slot='store-button' data-look='sky'>
      확장 프로그램 추가
    </span>
  );
  return (
    <div
      data-slot='chrome-pop'
      data-kind='confirm'
      data-until={hit ? '' : undefined}
      data-from={hit ? undefined : ''}
    >
      <p data-slot='confirm-title'>
        <ExtensionIcon />
        eatbid
      </p>
      <div>
        <p>앱의 권한:</p>
        <p>eatbid.net 및 ns.eat.co.kr의 데이터를 읽고 변경</p>
      </div>
      <div data-slot='confirm-actions'>
        {hit ? <Hit place='confirm'>{add}</Hit> : add}
        <span data-slot='store-button'>취소</span>
      </div>
    </div>
  );
}

const PinIcon = () => (
  <svg viewBox='0 0 24 24'>
    <path d='M9 4h6M10 4v6l-3 3.5h10L14 10V4M12 13.5V20' />
  </svg>
);

/** 퍼즐 단추를 누르면 뜨는 확장 목록이다. `hit`을 켜면 압정이 누를 차례다. */
export function ExtensionListPop({ hit }: { readonly hit: boolean }) {
  return (
    <div data-slot='chrome-pop' data-kind='list' data-from={hit ? undefined : ''}>
      <p data-slot='list-title'>확장 프로그램</p>
      <div data-slot='list-row'>
        <ExtensionIcon />
        <span>eatbid</span>
        {hit ? (
          <Hit place='pin'>
            <span data-slot='list-pin'>
              <Until>
                <PinIcon />
              </Until>
              <From>
                <PinIcon />
              </From>
            </span>
          </Hit>
        ) : (
          <span data-slot='list-pin'>
            <PinIcon />
          </span>
        )}
        <Icons.ellipsis />
      </div>
      <div data-slot='list-row'>
        <span>확장 프로그램 관리</span>
      </div>
    </div>
  );
}
