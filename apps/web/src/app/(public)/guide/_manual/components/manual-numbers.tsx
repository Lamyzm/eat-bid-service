/** @module 책임: 사진 번호를 고르는 목록을 그린다(#1633). 화면 왼쪽(좁은 창은 맨 위)과 `사진 번호` 판이 같은 목록을 쓴다. 번호마다 주소가 있어 `#5`처럼 그대로 보낼 수 있다. */
import type { MouseEvent } from 'react';

import type { ManualIndexPart } from '../utils/manual-steps';

export function ManualNumbers({
  parts,
  now,
  onPick
}: {
  readonly parts: readonly ManualIndexPart[];
  readonly now: number;
  /** 번호나 아래 두 칸을 누를 때 부른다. 번호가 아니면 null이다. */
  readonly onPick: (event: MouseEvent<HTMLAnchorElement>, no: number | null) => void;
}) {
  return (
    <>
      <div data-slot='manual-numbers'>
        {parts.map((part) => (
          <div key={part.name} role='group' aria-label={part.name}>
            <p aria-hidden='true'>{part.name}</p>
            {part.sections.map((section) => (
              <div
                key={section.name}
                role='group'
                aria-label={section.name}
                data-tone={section.tone}
                data-long={section.numbers.length > 2 ? '' : undefined}
              >
                <p aria-hidden='true'>{section.name}</p>
                {section.numbers.map((no) => (
                  <a
                    key={no}
                    href={`#${no}`}
                    aria-label={`${no}번`}
                    aria-current={no === now ? 'true' : undefined}
                    onClick={(event) => onPick(event, no)}
                  >
                    {no}
                  </a>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p data-slot='manual-more'>
        <a href='#know' onClick={(event) => onPick(event, null)}>
          알아 둘 점
        </a>
        <a href='#stuck' onClick={(event) => onPick(event, null)}>
          화면에 이 문구가 나오면
        </a>
      </p>
    </>
  );
}
