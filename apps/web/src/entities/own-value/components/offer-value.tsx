/**
 * @module 책임: 고른 사업장의 값 — 이름과 무엇의 값인지, 큰 비율, 금액과 복사, 다르게 넣은 추천 — 을 그린다. 접힌 칸과 펼친 칸이 같은 줄을 쓴다. 넣지 않은 사업장으로 바꿔도
 * 아래가 밀리지 않게 줄의 자리를 늘 둔다.
 */
import { ChangedText } from '@/shared/ui/changed-text';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';

import type { OfferFace } from '../utils/offer-face';
import { CopyOffer } from './copy-offer';
import { LockedPercent } from './locked-percent';
import './offer-value.css';

export function OfferValue({
  name,
  face,
  hasBelow
}: {
  /** 사업장이 없는 계정은 비어 있다. */
  readonly name: string;
  readonly face: OfferFace;
  /** 넣은 사업장이 하나라도 있다. 어느 사업장을 골라도 추천 줄의 자리가 남는다. */
  readonly hasBelow: boolean;
}) {
  const { head, main, amount, reason, copy, below } = face;
  return (
    <div data-slot='notice-value'>
      <p data-slot='value-head'>
        {name === '' ? null : (
          <span>
            <ChangedText>{name}</ChangedText>
          </span>
        )}
        {/* 이름의 길이가 달라 서는 자리가 바뀐다. 옆으로 밀지 않고 새 이름과 함께 새로 선다. */}
        <span key={name}>
          <ChangedText>{head}</ChangedText>
        </span>
      </p>
      <p
        data-slot='value-main'
        data-word={main.kind === 'word' || undefined}
        data-offer={(main.kind === 'value' && main.isOffer) || undefined}
      >
        <Main main={main} />
      </p>
      <div data-slot='value-money'>
        {amount === null ? (
          reason === null ? null : (
            <span data-slot='value-reason'>{reason}</span>
          )
        ) : (
          amount
        )}
        {/* 금액의 폭이 달라 서는 자리가 바뀐다. 옆으로 밀지 않고 새 금액과 함께 새로 선다. */}
        {copy === null ? null : (
          <CopyOffer
            key={`${name} ${amount ?? ''}`}
            name={name}
            digits={copy.digits}
            isOther={below?.kind === 'offer'}
          />
        )}
      </div>
      {hasBelow ? <OfferBelow below={below} /> : null}
    </div>
  );
}

function Main({ main }: { readonly main: OfferFace['main'] }) {
  switch (main.kind) {
    case 'word':
      return main.text;
    case 'value':
      return <EntryNumber followed={false}>{main.text}</EntryNumber>;
    case 'locked':
      return <LockedPercent spoken={main.text} unit='%' />;
  }
}

function OfferBelow({ below }: { readonly below: OfferFace['below'] }) {
  return (
    <p data-slot='value-below'>
      {below === null ? null : below.kind === 'note' ? (
        below.text
      ) : (
        <span data-offer>
          추천<b>{below.percent}</b>
          {below.amount}
        </span>
      )}
    </p>
  );
}
