/**
 * @module 책임: `eaT에서 열기` 단추 하나와 그 말풍선을 조립한다. 넣을 공고, 공고 상세, 운영자 목록, 부품 미리 보기가 모두 이 부품을 쓴다(#1438).
 */
'use client';

import { useEffect, useRef } from 'react';

import { Popover, PopoverTrigger } from '@/shared/ui/popover';

import { useOpenInEat } from '../hooks/use-open-in-eat';
import { openLabelOf } from '../utils/open-label';
import type { EatNotice } from '../utils/open-way';
import { OpenBubble } from './open-bubble';
import { OpenButtonFace, type OpenButtonPlace } from './open-button-face';

export interface OpenInEatProps {
  readonly place: OpenButtonPlace;
  readonly notice: EatNotice;
  /** 낭독할 때 단추 이름 뒤에 붙는 공고의 이름이다. 없으면 학교다. */
  readonly name?: string;
}

/** 다른 공고를 고르면 앞 공고의 `여는 중`과 말풍선을 이어받지 않는다. */
export function OpenInEat(props: OpenInEatProps) {
  const { externalBidId, displayBidNo } = props.notice;
  return <OneNotice key={externalBidId ?? displayBidNo} {...props} />;
}

function OneNotice({ place, notice, name = notice.school }: OpenInEatProps) {
  const { way, opening, bubble, press, close, copyNumber } = useOpenInEat(notice);
  const button = useRef<HTMLButtonElement>(null);
  const added = bubble.open && bubble.kind === 'added';
  useEffect(() => {
    // 누르던 `크롬에 추가`가 사라졌으므로 이제 누를 것, 원래 단추로 초점을 돌려보낸다.
    if (added) button.current?.focus({ preventScroll: true });
  }, [added]);
  const opensBubble = way.kind === 'install' || way.kind === 'number' || bubble.open;
  return (
    <Popover
      open={bubble.open}
      onOpenChange={(next, { reason }) => {
        if (next) return press();
        close();
        // `확장을 추가했어요`는 알림일 뿐이다. 그때 단추를 누른 것은 닫으라는 뜻이 아니라 열라는 뜻이다.
        if (added && reason === 'trigger-press') press();
      }}
    >
      <PopoverTrigger
        ref={button}
        appearance='plain'
        aria-label={openLabelOf(way.kind, opening, name)}
        aria-haspopup={opensBubble ? 'dialog' : undefined}
        aria-expanded={opensBubble ? bubble.open : undefined}
        render={<OpenButtonFace place={place} way={way.kind} opening={opening} />}
      />
      <OpenBubble place={place} bubble={bubble} notice={notice} onCopy={copyNumber} />
    </Popover>
  );
}
