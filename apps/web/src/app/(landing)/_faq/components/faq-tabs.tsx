/**
 * @module 책임: 자주 묻는 질문 묶음 탭의 고름 상태와 키보드 이동(위·아래 화살표, Home·End)을 소유한다. 시안 L1의 탭 동작을 그대로 옮긴 것이고,
 * 묶음과 문장은 `faq-section.tsx`가 넘긴다.
 */
'use client';

import { useState, type KeyboardEvent } from 'react';

export type FaqGroup = {
  readonly id: string;
  readonly name: string;
  readonly items: ReadonlyArray<{ readonly q: string; readonly a: string }>;
};

export function FaqTabs({ groups }: { readonly groups: readonly FaqGroup[] }) {
  const [picked, setPicked] = useState(groups[0]?.id);

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = groups.length - 1;
    const target =
      event.key === 'ArrowDown'
        ? (index + 1) % groups.length
        : event.key === 'ArrowUp'
          ? (index + last) % groups.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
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
            {group.items.map((item, index) => (
              <details key={item.q} open={index === 0}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
