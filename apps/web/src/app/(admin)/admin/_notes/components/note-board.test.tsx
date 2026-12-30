import { afterEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type {
  OperatorNote,
  OperatorNoteBoardRead,
  OperatorNoteBoardV1Response,
  OperatorNoteTarget
} from '@/api/operator';

/** 남기기는 늘 `기록 1`이 붙은 판으로 답한다. 서버 왕복이 아니라 남긴 뒤 판이 어떻게 서는지만 본다. */
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  addOperatorNote: async () => ({ kind: 'added', response: board({ items: [note(1, 'memo')] }) })
}));
const { operatorQueryKeys } = real;
const { ContactSummary } = await import('./contact-summary');
const { NoteBoard } = await import('./note-board');

afterEach(cleanup);

const workspaceId = '7';
const target: OperatorNoteTarget = { kind: 'customer', workspaceId };

function note(id: number, channel: OperatorNote['channel'] = 'phone'): OperatorNote {
  return {
    noteId: String(id),
    channel,
    body: `기록 ${id}`,
    writtenAt: '2026-12-11T05:20:00Z',
    writtenByPrincipalId: '1',
    followUp: { changed: false }
  };
}

function board(overrides: Partial<OperatorNoteBoardV1Response> = {}): OperatorNoteBoardV1Response {
  return {
    items: [],
    retracted: [],
    nextContactOn: null,
    today: '2026-12-12',
    asOf: '2026-12-12T01:00:00Z',
    ...overrides
  };
}

/** 판은 캐시에 미리 채워 두고 다시 읽지 않는다. 서버 왕복이 아니라 판이 무엇을 그리는지만 본다. */
function clientWith(read: OperatorNoteBoardRead) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } }
  });
  client.setQueryData(operatorQueryKeys.notes(target), read);
  return client;
}

function showBoard(read: OperatorNoteBoardRead, foldForm = false) {
  return render(
    <QueryClientProvider client={clientWith(read)}>
      <NoteBoard target={target} foldForm={foldForm} />
    </QueryClientProvider>
  );
}

function showSummary(read: OperatorNoteBoardRead) {
  return render(
    <QueryClientProvider client={clientWith(read)}>
      <dl>
        <ContactSummary workspaceId={workspaceId} />
      </dl>
    </QueryClientProvider>
  );
}

function followUpChips(screen: ReturnType<typeof render>) {
  const group = screen.getByRole('radiogroup', { name: /다시 연락할 날/u });
  return within(group)
    .getAllByRole('radio')
    .map((chip) => chip.textContent);
}

describe('연락 기록 판', () => {
  test('기록이 없으면 저장 줄 아래 빈 글을 쓰고, 잡힌 날이 없으면 날 칸 끝이 정하지 않음이다', () => {
    const screen = showBoard({ kind: 'board', response: board() });
    expect(screen.getByRole('form', { name: '연락 기록 저장' })).toBeTruthy();
    expect(screen.getByText('아직 연락 기록이 없어요')).toBeTruthy();
    expect(followUpChips(screen)).toEqual([
      '3일 뒤12-15',
      '7일 뒤12-19',
      '날짜 선택',
      '정하지 않음'
    ]);
  });

  test('앞날이 잡혀 있으면 그대로에 그 날을 붙이고 날 비우기를 끝에 둔다', () => {
    const screen = showBoard({ kind: 'board', response: board({ nextContactOn: '2026-12-20' }) });
    expect(followUpChips(screen)).toEqual([
      '그대로12-20',
      '3일 뒤12-15',
      '7일 뒤12-19',
      '날짜 선택',
      '정하지 않음'
    ]);
  });

  test('잡힌 날이 오늘이거나 지났으면 날 칸 머리에 그 날과 오늘·지남을 쓴다', () => {
    const today = showBoard({ kind: 'board', response: board({ nextContactOn: '2026-12-12' }) });
    expect(today.getByText('12-12 오늘')).toBeTruthy();
    cleanup();
    const past = showBoard({ kind: 'board', response: board({ nextContactOn: '2026-12-09' }) });
    expect(past.getByText('12-09 지남')).toBeTruthy();
  });

  test('처음엔 10줄만 보이고 더 보기를 누르면 모두 보이며, 숨긴 기록은 눌러야 펼친다', async () => {
    const user = userEvent.setup();
    const items = Array.from({ length: 12 }, (_, index) => note(12 - index));
    const screen = showBoard({
      kind: 'board',
      response: board({
        items,
        retracted: [
          {
            noteId: '99',
            channel: 'phone',
            writtenAt: '2026-12-09T05:20:00Z',
            writtenByPrincipalId: '1',
            retractedAt: '2026-12-09T06:00:00Z',
            retractedByPrincipalId: '1'
          }
        ]
      })
    });
    const list = screen.getByRole('list', { name: '남긴 연락 기록' });
    expect(within(list).getAllByRole('listitem').length).toBe(10);
    await user.click(screen.getByRole('button', { name: '더 보기' }));
    expect(within(list).getAllByRole('listitem').length).toBe(12);
    expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull();

    const toggle = screen.getByRole('button', { name: '숨긴 기록 1건' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/에 숨김/u)).toBeNull();
    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('notes-retracted');
    expect(screen.getByText('12-09 14:20 · 전화 · 12-09 15:00에 숨김 · 운영자')).toBeTruthy();
  });

  test('접어 둔 판은 기록부터 보이고, 기록하기로 펼쳐 쓰던 글은 접었다 펴도 남는다', async () => {
    const user = userEvent.setup();
    const screen = showBoard({ kind: 'board', response: board({ items: [note(1)] }) }, true);
    expect(screen.getByText('기록 1')).toBeTruthy();
    expect(screen.queryByRole('form', { name: '연락 기록 저장' })).toBeNull();

    const fold = screen.getByRole('button', { name: '기록하기' });
    await user.click(fold);
    await user.type(screen.getByRole('textbox'), '단가 문의');
    await user.click(screen.getByRole('button', { name: '접기' }));
    expect(screen.queryByRole('form', { name: '연락 기록 저장' })).toBeNull();
    expect(document.activeElement).toBe(fold);
    expect(screen.getByText('저장하지 않은 기록이 있어요')).toBeTruthy();

    await user.click(fold);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('단가 문의');
    expect(screen.queryByText('저장하지 않은 기록이 있어요')).toBeNull();
  });

  test('접어 둔 판은 기록을 남기면 다시 접히고 초점이 기록하기로 돌아온다', async () => {
    const user = userEvent.setup();
    const screen = showBoard({ kind: 'board', response: board() }, true);
    const fold = screen.getByRole('button', { name: '기록하기' });
    await user.click(fold);
    await user.click(screen.getByRole('radio', { name: '메모' }));
    await user.type(screen.getByRole('textbox'), '단가 문의');
    await user.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(screen.getByText('기록 1')).toBeTruthy());
    expect(screen.queryByRole('form', { name: '연락 기록 저장' })).toBeNull();
    expect(screen.queryByText('저장하지 않은 기록이 있어요')).toBeNull();
    expect(document.activeElement).toBe(fold);
  });

  test('판을 못 읽으면 저장 줄 대신 실패 한 줄과 다시 읽기를 낸다', () => {
    const screen = showBoard({ kind: 'not-found' });
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('button')).toBeTruthy();
    expect(screen.queryByRole('form', { name: '연락 기록 저장' })).toBeNull();
  });
});

function cells(screen: ReturnType<typeof render>) {
  return Array.from(screen.container.querySelectorAll('dd')).map((cell) => cell.textContent);
}

describe('고객 오른쪽 칸의 연락 두 줄', () => {
  test('판을 못 읽었으면 두 칸 모두 줄표다', () => {
    expect(cells(showSummary({ kind: 'not-found' }))).toEqual(['–', '–']);
  });

  test('메모만 있고 잡힌 날이 없으면 둘 다 없음이다', () => {
    expect(
      cells(showSummary({ kind: 'board', response: board({ items: [note(1, 'memo')] }) }))
    ).toEqual(['없음', '없음']);
  });

  test('앞날은 날만, 오늘이거나 지난 날은 오늘·지남을 붙인다', () => {
    const items = [note(2, 'message')];
    expect(
      cells(showSummary({ kind: 'board', response: board({ items, nextContactOn: '2026-12-20' }) }))
    ).toEqual(['12-11 · 문자·카톡', '12-20']);
    cleanup();
    expect(
      cells(showSummary({ kind: 'board', response: board({ items, nextContactOn: '2026-12-12' }) }))
    ).toEqual(['12-11 · 문자·카톡', '12-12 오늘']);
    cleanup();
    expect(
      cells(showSummary({ kind: 'board', response: board({ items, nextContactOn: '2026-12-01' }) }))
    ).toEqual(['12-11 · 문자·카톡', '12-01 지남']);
  });
});
