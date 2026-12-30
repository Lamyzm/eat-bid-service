import { afterEach, describe, expect, test } from 'bun:test';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';

import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';

import type { PastLine } from '../utils/past-lines';
import { PastLineNames } from './past-line-names';

const line = (name: string, party?: string) =>
  ({
    key: name,
    name,
    look: LOOKS.crowd,
    kind: 'value',
    on: true,
    ...(party === undefined ? {} : { added: { party, name } })
  }) as unknown as PastLine;

function Names() {
  const [lines, setLines] = useState([
    line('하한선'),
    line('가나푸드', '1'),
    line('다라유통', '2')
  ]);
  return (
    <PastLineNames
      lines={lines}
      onShow={() => undefined}
      onRemove={(party) => setLines((now) => now.filter(({ added }) => added?.party !== party))}
    />
  );
}

function names() {
  const { getByRole, queryByRole } = render(<Names />);
  const button = (name: string) => getByRole('button', { name });
  return {
    button,
    has: (name: string) => queryByRole('button', { name }) !== null,
    press: (name: string) => {
      button(name).focus();
      fireEvent.click(button(name));
    }
  };
}

afterEach(cleanup);

describe('더한 업체를 뺄 때의 초점', () => {
  test('다음 줄로 가고, 마지막 줄을 빼면 앞줄로 간다', () => {
    const { button, has, press } = names();
    press('가나푸드 빼기');
    expect(has('가나푸드')).toBe(false);
    expect(document.activeElement).toBe(button('다라유통'));
    press('다라유통 빼기');
    expect(document.activeElement).toBe(button('하한선'));
  });

  test('Enter를 누르고 있어 되풀이된 누름은 옮겨 간 줄이 받지 않는다', () => {
    const { button, press } = names();
    press('가나푸드 빼기');
    expect(fireEvent.keyDown(button('다라유통'), { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(button('다라유통'), { key: 'Enter' })).toBe(true);
  });

  test('이름을 눌러 빼도 초점이 남는다', () => {
    const { button, press } = names();
    press('다라유통');
    expect(document.activeElement).toBe(button('가나푸드'));
  });
});
