import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import { followUpStanding } from './follow-up';
import { dueDateText, followUpChoiceTexts } from './present-follow-up';

const today = Temporal.PlainDate.from('2026-12-12');

describe('다시 연락할 날의 화면 글', () => {
  test('잡힌 날이 없으면 그대로를 정하지 않음으로 부르고 날짜를 붙이지 않는다', () => {
    expect(followUpChoiceTexts(followUpStanding(null, today), today, null)).toEqual([
      { value: 'plus3', label: '3일 뒤', hint: '12-15' },
      { value: 'plus7', label: '7일 뒤', hint: '12-19' },
      { value: 'pick', label: '날짜 선택', hint: undefined },
      { value: 'keep', label: '정하지 않음', hint: undefined }
    ]);
  });

  test('앞날이면 그대로에 그 날을, 날짜 선택에 고른 날을 붙이고 비우기는 날이 없다', () => {
    const chosen = Temporal.PlainDate.from('2027-01-05');
    expect(followUpChoiceTexts(followUpStanding('2026-12-20', today), today, chosen)).toEqual([
      { value: 'keep', label: '그대로', hint: '12-20' },
      { value: 'plus3', label: '3일 뒤', hint: '12-15' },
      { value: 'plus7', label: '7일 뒤', hint: '12-19' },
      { value: 'pick', label: '날짜 선택', hint: '2027-01-05' },
      { value: 'clear', label: '정하지 않음', hint: undefined }
    ]);
  });

  test('오늘이면 오늘, 지났으면 지남을 날 뒤에 붙인다', () => {
    expect(dueDateText(today, today)).toBe('12-12 오늘');
    expect(dueDateText(Temporal.PlainDate.from('2026-12-09'), today)).toBe('12-09 지남');
  });
});
