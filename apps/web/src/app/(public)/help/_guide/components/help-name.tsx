/**
 * @module 책임: 도움말에서 문구와 글 이름을 부르는 글을 그린다. 만료 표지(`12-25 만료` 꼴)만 요청한 날의 서울 날짜로 만든다 — 공개 도움말은
 * 빌드 때 미리 그려지는데, 날짜를 빌드 때 박으면 며칠 뒤 지난 날짜가 되기 때문이다.
 */
import { systemClock } from '@eatbid/domain';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { passEndingSign } from '../utils/help-groups';

async function PassEndingSign() {
  await connection();
  const today = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  return <span className='tabular-nums'>{passEndingSign(today)}</span>;
}

/** `name`이 `null`이면 만료 표지다. */
export function HelpName({ name }: { readonly name: string | null }) {
  if (name !== null) return name;
  return (
    // 기다리는 동안 같은 폭의 보이지 않는 글을 두어 옆 글이 흔들리지 않게 한다.
    <Suspense fallback={<span className='invisible tabular-nums'>00-00 만료</span>}>
      <PassEndingSign />
    </Suspense>
  );
}
