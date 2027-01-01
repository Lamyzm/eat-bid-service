import { describe, expect, test } from 'bun:test';

import { notice, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { presentDeadline } from './present-deadline';

const at = (text: string) => Date.parse(text);
const MORNING = at('2026-12-24T00:30:00Z');

describe('카드의 마감(present-deadline)', () => {
  test('오늘 마감은 남은 시간을 세고 같은 날의 개찰은 시각만 적는다', () => {
    expect(presentDeadline(notice('1'), TODAY, MORNING)).toEqual({
      title: '마감까지',
      main: { kind: 'left', closesAt: '2026-12-24T01:00:00Z' },
      note: ['10:00 마감', '11:00 개찰'],
      isOver: false
    });
  });

  test('마감이 지나면 지남이고 넣을 데가 없다', () => {
    const over = presentDeadline(notice('1'), TODAY, at('2026-12-24T01:00:00Z'));
    expect(over).toMatchObject({ main: { kind: 'word', text: '지남' }, isOver: true });
  });

  test('다른 날은 날을 말하고 개찰이 또 다른 날이면 그 날도 적는다', () => {
    const tomorrow = { closesAt: '2026-12-25T01:00:00Z', opensAt: '2026-12-28T01:00:00Z' };
    expect(presentDeadline(notice('1', tomorrow), TODAY, MORNING)).toMatchObject({
      main: { kind: 'word', text: '내일' },
      note: ['10:00 마감', '28일 10:00 개찰']
    });
  });

  test('모르는 시각은 모름이라고 적는다', () => {
    const unknown = presentDeadline(notice('1', { closesAt: null, opensAt: null }), TODAY, MORNING);
    expect(unknown).toMatchObject({
      main: { kind: 'word', text: '모름' },
      note: ['개찰 시각 모름'],
      isOver: false
    });
  });
});
