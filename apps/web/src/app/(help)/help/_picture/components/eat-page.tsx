/**
 * @module 책임: 그림 속 eaT 공고 목록과 공고 상세, 그 옆에 확장이 그리는 `eatbid 열기` 단추를 그린다(#1713). eaT 화면은 실제와 똑같지 않은 예시라 그림 안에 `예시 화면`이라고
 * 적고, 입찰 단추는 그리지 않는다.
 */
import { EXAMPLE } from '../utils/example-notice';
import { Hit, Line } from './picture-parts';
import './eat-page.css';

function PageTitle({ children }: { readonly children: string }) {
  return (
    <p data-slot='eat-title'>
      {children}
      <small>예시 화면</small>
    </p>
  );
}

function OtherNotice({ wide }: { readonly wide: 'middle' | 'long' }) {
  return (
    <div data-slot='eat-row'>
      <Line wide={wide} />
      <Line wide='short' />
    </div>
  );
}

/** `still`을 켜면 공고를 누를 차례가 아니다. */
export function EatList({ still = false }: { readonly still?: boolean }) {
  const mine = (
    <div data-slot='eat-row'>
      <b>{EXAMPLE.school}</b>
      <span>{EXAMPLE.item}</span>
    </div>
  );
  return (
    <div data-slot='eat-page'>
      <PageTitle>공고 목록</PageTitle>
      <OtherNotice wide='long' />
      {still ? mine : <Hit place='row'>{mine}</Hit>}
      <OtherNotice wide='long' />
      <OtherNotice wide='middle' />
      <OtherNotice wide='long' />
    </div>
  );
}

/** 입찰금액 칸이다. 비어 있거나, 누른 뒤 채워지거나, 이미 채워져 있다. */
type Amount = 'empty' | 'filling' | 'filled';

function AmountField({ amount }: { readonly amount: Amount }) {
  const field = (
    <span data-slot='eat-field'>
      {amount === 'empty' ? null : (
        <b data-from={amount === 'filling' ? '' : undefined}>{EXAMPLE.amount}</b>
      )}
      {amount === 'filling' ? <i data-slot='eat-field-done' data-from='' /> : null}
    </span>
  );
  return amount === 'filled' ? (
    <Hit place='field' still>
      {field}
    </Hit>
  ) : (
    field
  );
}

export function EatDetail({ amount = 'empty' }: { readonly amount?: Amount }) {
  return (
    <div data-slot='eat-page'>
      <PageTitle>공고 상세</PageTitle>
      <dl>
        <div>
          <dt>기관</dt>
          <dd>{EXAMPLE.school}</dd>
        </div>
        <div>
          <dt>기초금액</dt>
          <dd>{EXAMPLE.baseAmount}원</dd>
        </div>
        <div>
          <dt>입찰금액</dt>
          <dd data-field=''>
            <AmountField amount={amount} />원
          </dd>
        </div>
      </dl>
      <Line wide='long' />
      <Line wide='middle' />
    </div>
  );
}

function DoorButton() {
  return (
    <span data-slot='eat-door'>
      <svg viewBox='0 0 96 96'>
        <rect width='96' height='96' rx='22' />
        <path d='M27 49 H69 A21 21 0 1 0 62.85 63.85' />
      </svg>
      <b>eatbid</b>
      <b>열기</b>
    </span>
  );
}

/** `hit`을 끄면 누를 차례가 아닌 모습이다. */
export function Door({ hit = false }: { readonly hit?: boolean }) {
  return (
    <div data-slot='eat-door-place'>
      {hit ? (
        <Hit place='door'>
          <DoorButton />
        </Hit>
      ) : (
        <DoorButton />
      )}
    </div>
  );
}
