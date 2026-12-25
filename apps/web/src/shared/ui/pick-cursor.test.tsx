import { describe, expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';

import { Checkbox } from './checkbox';
import { RadioGroup, RadioGroupChip, RadioGroupItem, RadioGroupSegment } from './radio-group';
import { Switch } from './switch';

const POINTER_WHEN_ENABLED = 'not-data-disabled:cursor-pointer';

const inGroup = (cell: ReactNode) => <RadioGroup aria-label='기간'>{cell}</RadioGroup>;

/** 고르고 켜는 공용 부품 다섯과 그 역할이다. */
const PARTS = [
  {
    name: 'RadioGroupSegment',
    role: 'radio',
    draw: (disabled: boolean) => inGroup(<RadioGroupSegment value='a' disabled={disabled} />)
  },
  {
    name: 'RadioGroupChip',
    role: 'radio',
    draw: (disabled: boolean) => inGroup(<RadioGroupChip value='a' disabled={disabled} />)
  },
  {
    name: 'RadioGroupItem',
    role: 'radio',
    draw: (disabled: boolean) => inGroup(<RadioGroupItem value='a' disabled={disabled} />)
  },
  { name: 'Switch', role: 'switch', draw: (disabled: boolean) => <Switch disabled={disabled} /> },
  {
    name: 'Checkbox',
    role: 'checkbox',
    draw: (disabled: boolean) => <Checkbox disabled={disabled} />
  }
];

describe('고르고 켜는 공용 부품의 커서와 못 누르는 모양', () => {
  // Base UI는 이 부품을 span으로 그려 `:disabled`가 걸리지 않는다. 못 누르는 상태는 `data-disabled`로만 알 수 있다.
  test('다섯 부품은 누를 수 있을 때만 손 모양 커서이고, 못 누르는 상태는 data-disabled로 빠진다', () => {
    for (const { name, role, draw } of PARTS) {
      const enabled = render(draw(false));
      const part = enabled.getByRole(role);
      expect(part.classList.contains(POINTER_WHEN_ENABLED), name).toBe(true);
      expect(part.classList.contains('cursor-pointer'), name).toBe(false);
      expect(part.hasAttribute('data-disabled'), name).toBe(false);
      enabled.unmount();

      const disabled = render(draw(true));
      expect(disabled.getByRole(role).hasAttribute('data-disabled'), name).toBe(true);
      disabled.unmount();
    }
  });

  test('span으로 그리는 부품에 걸리지 않는 disabled: 꼴을 쓰지 않아 못 누르는 칸이 흐려진다', () => {
    for (const { name, role, draw } of PARTS) {
      const part = render(draw(true));
      const classes = [...part.getByRole(role).classList];
      expect(
        classes.filter((one) => one.startsWith('disabled:')),
        name
      ).toEqual([]);
      expect(
        classes.some((one) => /^data-disabled:(?:opacity|text)-/.test(one)),
        name
      ).toBe(true);
      part.unmount();
    }
  });

  test('묶음째 막으면 안의 칸도 못 누르는 상태가 된다', () => {
    const group = render(
      <RadioGroup aria-label='기간' disabled>
        <RadioGroupSegment value='a' />
      </RadioGroup>
    );
    expect(group.getByRole('radio').hasAttribute('data-disabled')).toBe(true);
    group.unmount();
  });
});
