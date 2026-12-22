/**
 * @module 책임: 다시 계산한 성적 칸의 갈래가 바뀔 때(계산하기 → 계산 중 → 성적) 화면 읽기 사용자에게 새 상태를 한 번 읽어 주고, 누른 단추가
 * 사라진 자리 대신 칸 제목으로 초점을 옮긴다(#444). 칸은 서버 화면을 다시 받아도 같은 자리에 남아 이전 갈래를 기억한다.
 */
'use client';

import { useEffect, useRef, useState } from 'react';

export function CheckAnnouncer({
  kind,
  message,
  headingId
}: {
  readonly kind: string;
  /** 새 갈래의 상태 문장이다. 늘 있는 live 영역의 글만 바뀌어야 읽힌다. */
  readonly message: string;
  readonly headingId: string;
}) {
  const previous = useRef(kind);
  // 처음 그릴 때는 비워 둔다. 화면의 상태 문장과 같은 글이 훑어 읽기에서 두 번 읽히지 않게, 갈래가 바뀐 뒤에만 채운다.
  const [said, setSaid] = useState({ kind, text: '' });
  if (said.kind !== kind) setSaid({ kind, text: message });
  useEffect(() => {
    if (previous.current === kind) return;
    const from = previous.current;
    previous.current = kind;
    // 처음 열 때는 옮기지 않는다. 누른 단추가 사라지는 전이(계산하기·다시 계산하기 → 계산 중, 새로고침 → 성적)에서만 옮긴다. 기간 단추로
    // 성적 ↔ 아직 계산하지 않은 기간을 오가면 기간 단추가 그대로 남으므로 초점을 빼앗지 않는다(#1041).
    if (kind === 'waiting' || from === 'waiting') document.getElementById(headingId)?.focus();
  }, [kind, headingId]);
  return (
    <p aria-live='polite' className='sr-only'>
      {said.text}
    </p>
  );
}
