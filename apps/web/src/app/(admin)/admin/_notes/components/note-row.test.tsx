import { afterEach, describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorNote } from '@/api/operator';

import { NoteRow } from './note-row';

afterEach(cleanup);

const note: OperatorNote = {
  noteId: '1',
  channel: 'phone',
  body: '다음 주에 연장 이야기하기로 함',
  writtenAt: '2026-12-12T07:53:00Z',
  writtenByPrincipalId: '1',
  followUp: { changed: false }
};

function show() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ul>
        <NoteRow
          target={{ kind: 'customer', workspaceId: '1' }}
          note={note}
          today={Temporal.PlainDate.from('2026-12-12')}
          headingId='notes-title'
        />
      </ul>
    </QueryClientProvider>
  );
}

describe('연락 기록 한 줄', () => {
  test('공식 Item 뼈대의 목록 줄로 그리고, 판 안의 윗줄 하나로 나뉘며 둥근 테두리 칸이 되지 않는다', () => {
    const screen = show();
    const row = screen.getByRole('listitem');
    expect(row.getAttribute('data-slot')).toBe('item');
    expect(row.querySelector('[data-slot="item-content"]')?.textContent).toContain(note.body);
    expect(row.querySelector('[data-slot="item-actions"]')?.textContent).toBe('숨기기');
    const classes = row.className.split(' ');
    expect(classes).toEqual(expect.arrayContaining(['rounded-none', 'border-0', 'border-t']));
    expect(classes).not.toContain('rounded-lg');
    expect(classes).not.toContain('border-transparent');
    expect(classes).not.toContain('text-sm');
    expect(classes).not.toContain('flex-wrap');
  });

  test('숨기기를 누르면 같은 자리에서 그대로 두기로 초점이 가고, Escape로 물러서면 숨기기로 돌아온다', async () => {
    const user = userEvent.setup();
    const screen = show();

    await user.click(screen.getByRole('button', { name: /숨기기$/ }));

    const group = screen.getByRole('group');
    expect(group.getAttribute('data-slot')).toBe('item-actions');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '그대로 두기' }));
    expect(screen.getByRole('button', { name: /^숨기기 확인/ })).toBeTruthy();

    await user.keyboard('{Escape}');

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /숨기기$/ }));
  });
});
