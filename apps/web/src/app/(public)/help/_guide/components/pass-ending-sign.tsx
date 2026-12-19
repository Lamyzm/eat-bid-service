/**
 * @module 책임: 도움말 만료 카드의 표지 글(`12-25 만료` 꼴)을 요청한 날의 서울 날짜로 만든다. 공개 도움말은 빌드 때 미리 그려지는데,
 * 날짜를 빌드 때 박으면 며칠 뒤 지난 날짜가 되므로 이 칸만 요청 시점에 그린다.
 */
import { systemClock } from '@eatbid/domain';
import { connection } from 'next/server';

import { passEndingSign } from '../utils/help-cards';

export async function PassEndingSign() {
  await connection();
  const today = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  return <span className='tabular-nums'>{passEndingSign(today)}</span>;
}
