import { describe, expect, mock, test } from 'bun:test';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import type { FirmSearchState } from '../utils/firm-search-popup';

/** 서버 검색은 hook이 `{ kind }`로 이미 갈랐다. 여기서는 그 갈래와 적은 글에 따라 후보 팝업이 무엇을 말하는지만 본다. */
let state: FirmSearchState = { kind: 'idle' };
mock.module('../hooks/use-firm-search', () => ({
  firmSearchMaxLength: 50,
  useFirmSearch: () => state
}));

const { FirmBar } = await import('./firm-bar');

async function popupAfterTyping(next: FirmSearchState, typed: string) {
  state = next;
  const screen = render(
    <NuqsTestingAdapter>
      <FirmBar recent={[]} />
    </NuqsTestingAdapter>
  );
  await userEvent.setup().type(screen.getByLabelText('업체 검색'), typed);
  const listbox = await waitFor(() => screen.getByRole('listbox'));
  return { screen, listbox };
}

/** Base UI가 빈 자리 글 끝에 단어 잇기 문자(U+2060)를 붙인다. 화면이 말하는 글만 비교한다. */
const WORD_JOINER = String.fromCodePoint(0x2060);

function emptyText(): string | null {
  const node = document.querySelector('[data-slot="combobox-empty"]');
  return node === null ? null : (node.textContent ?? '').replaceAll(WORD_JOINER, '');
}

describe('업체 막대 후보 팝업', () => {
  test('검색 전·찾는 중·실패는 갈래마다 할 일을 한 문장으로 말한다', async () => {
    const cases = [
      [{ kind: 'idle' }, '두 글자 이상 적어 주세요'],
      [{ kind: 'searching' }, '찾는 중이에요'],
      [{ kind: 'failed' }, '찾지 못했어요. 잠시 뒤 다시 적어 주세요.']
    ] as const;
    for (const [next, text] of cases) {
      const { screen } = await popupAfterTyping(next, '가나');
      expect(emptyText()).toBe(text);
      screen.unmount();
    }
  });

  test('찾았는데 후보가 없으면 사업자번호 전부를 적었는지에 따라 다르게 말한다', async () => {
    const byNumber = await popupAfterTyping({ kind: 'found', options: [] }, '123-45-67890');
    expect(emptyText()).toBe('이 사업자번호로 투찰한 업체가 없어요');
    byNumber.screen.unmount();

    const byName = await popupAfterTyping({ kind: 'found', options: [] }, '가나');
    expect(emptyText()).toBe('그런 업체가 없어요');
    byName.screen.unmount();
  });

  test('후보가 있으면 빈 자리 글 없이 후보만 늘어놓는다', async () => {
    const { listbox } = await popupAfterTyping(
      {
        kind: 'found',
        options: [{ firmId: '7', name: '가나식품', businessNumber: '123-45-67890', latest: null }]
      },
      '가나'
    );
    expect(listbox.textContent).toContain('가나식품');
    expect(emptyText()).toBeNull();
  });
});
