/**
 * @module 책임: `eaT에서 열기` 단추 하나와 그 말풍선을 조립한다. 넣을 공고, 공고 상세, 운영자 목록, 부품 미리 보기가 모두 이 부품을 쓴다(#1438).
 */
'use client';

import { useEffect, useRef } from 'react';

import { Popover, PopoverTrigger } from '@/shared/ui/popover';

import { useOpenInEat } from '../hooks/use-open-in-eat';
import { opensBubbleOnly } from '../utils/bubble';
import { openLabelOf, openWordsOf } from '../utils/open-label';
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
  const button = useRef<HTMLButtonElement>(null);
  const { way, opening, bubble, press, close, copyNumber } = useOpenInEat(notice, button);
  const added = bubble.open && bubble.kind === 'added';
  useEffect(() => {
    // 누르던 `크롬에 추가`가 사라졌으므로 이제 누를 것, 원래 단추로 초점을 돌려보낸다.
    if (added) button.current?.focus({ preventScroll: true });
  }, [added]);
  const toggles = opensBubbleOnly(way);
  return (
    <Popover
      open={bubble.open}
      onOpenChange={(next, { reason, event }) => {
        const pressed = reason === 'trigger-press';
        // 두 번 누르기는 한 번으로 본다. 둘째 누름이 막 연 말풍선을 닫거나 eaT를 하나 더 열지 않게 한다.
        if (pressed && event.detail > 1) return;
        if (next || (pressed && !toggles)) press();
        else close();
      }}
    >
      <PopoverTrigger
        ref={button}
        appearance='plain'
        aria-label={openLabelOf(way, opening, name)}
        aria-haspopup={toggles ? 'dialog' : undefined}
        aria-expanded={toggles ? bubble.open : undefined}
        render={<OpenButtonFace place={place} way={way} opening={opening} />}
      />
      <span role='status' className='sr-only'>
        {opening ? openWordsOf(way, opening) : ''}
      </span>
      <OpenBubble place={place} bubble={bubble} notice={notice} onCopy={copyNumber} />
    </Popover>
  );
}
