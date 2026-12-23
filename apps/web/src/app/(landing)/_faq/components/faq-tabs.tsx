/**
 * @module 책임: 자주 묻는 질문 묶음 탭의 고름 상태와 키보드 이동(화살표, Home·End)을 소유한다. 시안 L1의 탭 동작을 그대로 옮긴 것이고,
 * 묶음 이름과 접는 목록은 `faq-section.tsx`가 넘긴다.
 */
'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';

export type FaqGroup = {
  readonly id: string;
  readonly name: string;
  /** 묶음의 접는 목록(펼침 머리에 물음, 본문에 답)이다. */
  readonly panel: ReactNode;
};

/** 묶음 이름은 넓은 창에서 세로로, 좁은 창에서 가로로 선다(`landing-narrow.css`). 어느 쪽이든 보이는 방향의 화살표로 옮겨 가게 둘 다 받는다.
 * 서버에서 그릴 때는 창 폭을 모르므로 `aria-orientation`은 PC 배치인 세로로 둔다. */
function targetOf(key: string, index: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (index + 1) % count;
    case 'ArrowUp':
    case 'ArrowLeft':
      return (index + count - 1) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

export function FaqTabs({ groups }: { readonly groups: readonly FaqGroup[] }) {
  const [picked, setPicked] = useState(groups[0]?.id);

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = targetOf(event.key, index, groups.length);
    if (target === null) return;
    event.preventDefault();
    const next = groups[target]!;
    setPicked(next.id);
    document.getElementById(`faq-tab-${next.id}`)?.focus();
  };

  return (
    <div className='faq'>
      <div className='gs' role='tablist' aria-orientation='vertical' aria-label='질문 묶음'>
        {groups.map((group, index) => (
          <button
            key={group.id}
            type='button'
            role='tab'
            id={`faq-tab-${group.id}`}
            aria-controls={`faq-panel-${group.id}`}
            aria-selected={picked === group.id}
            tabIndex={picked === group.id ? 0 : -1}
            onClick={() => setPicked(group.id)}
            onKeyDown={(event) => move(event, index)}
          >
            {group.name}
          </button>
        ))}
      </div>
      <div>
        {groups.map((group) => (
          <div
            key={group.id}
            role='tabpanel'
            id={`faq-panel-${group.id}`}
            aria-labelledby={`faq-tab-${group.id}`}
            hidden={picked !== group.id}
          >
            {group.panel}
          </div>
        ))}
      </div>
    </div>
  );
}
