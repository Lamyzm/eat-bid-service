import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type {
  AddOperatorNoteResult,
  OperatorNoteBoardV1Response,
  OperatorNoteTarget
} from '@/api/operator';
import { Collapsible } from '@/shared/ui/collapsible';

import type { AddNoteInput } from '../hooks/use-notes';
import { followUpStanding } from '../utils/follow-up';

/** 서버 왕복은 여기서 증명하지 않는다. 저장 줄이 빠진 칸을 어떻게 알리고, 남긴 뒤 무엇을 비우는지만 본다. */
const real = await import('@/api/operator');
let sent: AddNoteInput[] = [];
let answer: AddOperatorNoteResult = {
  kind: 'added',
  response: {} as unknown as OperatorNoteBoardV1Response
};
mock.module('@/api/operator', () => ({
  ...real,
  addOperatorNote: async (_target: OperatorNoteTarget, command: AddNoteInput) => {
    sent.push(command);
    return answer;
  }
}));

const { NoteForm } = await import('./note-form');

const today = Temporal.PlainDate.from('2026-12-12');

beforeEach(() => {
  sent = [];
  answer = { kind: 'added', response: {} as unknown as OperatorNoteBoardV1Response };
});

function show(nextContactOn: string | null = null) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Collapsible open>
        <NoteForm
          target={{ kind: 'customer', workspaceId: '1' }}
          standing={followUpStanding(nextContactOn, today)}
          today={today}
          folded={false}
          onAdded={() => {}}
        />
      </Collapsible>
    </QueryClientProvider>
  );
}

describe('연락 기록 저장 줄', () => {
  test('내용이 비면 내용 칸으로 초점이 가고 오류 글은 알림으로 한 번 더 읽히지 않으며, 적기 시작하면 걷힌다', async () => {
    const user = userEvent.setup();
    const screen = show();
    await user.click(screen.getByRole('radio', { name: '전화' }));
    await user.click(screen.getByRole('button', { name: '저장' }));

    const body = screen.getByLabelText('내용');
    await waitFor(() => expect(document.activeElement).toBe(body));
    expect(body.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('내용을 적어 주세요')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sent).toEqual([]);

    await user.type(body, '값이 안 뜬다고 하심');
    await waitFor(() => expect(screen.queryByText('내용을 적어 주세요')).toBeNull());
  });

  test('연락 방법만 비면 초점이 첫 칩으로 가고 칩이 오류 글을 설명으로 가리키며, 알림으로 따로 읽히지 않는다', async () => {
    const user = userEvent.setup();
    const screen = show();
    expect(screen.getByRole('radio', { name: '전화' }).getAttribute('aria-describedby')).toBeNull();
    await user.type(screen.getByLabelText('내용'), '메모');
    await user.click(screen.getByRole('button', { name: '저장' }));

    const first = screen.getByRole('radio', { name: '전화' });
    await waitFor(() => expect(document.activeElement).toBe(first));
    const group = screen.getByRole('radiogroup', { name: '연락 방법' });
    expect(group.getAttribute('aria-invalid')).toBe('true');
    const message = screen.getByText('연락 방법을 선택해 주세요');
    expect(first.getAttribute('aria-describedby')).toBe(message.id);
    expect(group.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(first.getAttribute('aria-checked')).toBe('false');
    expect(sent).toEqual([]);
  });

  test('남기면 내용과 연락 방법을 함께 비운다', async () => {
    const user = userEvent.setup();
    const screen = show();
    await user.click(screen.getByRole('radio', { name: '메모' }));
    await user.type(screen.getByLabelText('내용'), '  확장 로그인 계정이 다름  ');
    await user.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]).toMatchObject({
      channel: 'memo',
      body: '확장 로그인 계정이 다름',
      followUp: { kind: 'keep' }
    });
    await waitFor(() =>
      expect((screen.getByLabelText('내용') as HTMLTextAreaElement).value).toBe('')
    );
    expect(screen.getByRole('radio', { name: '메모' }).getAttribute('aria-checked')).toBe('false');
  });

  test('서버가 날을 다시 고르라고 돌려보내면 날 칸 아래 글을 알림으로 읽힌다', async () => {
    answer = { kind: 'choose-follow-up' };
    const user = userEvent.setup();
    const screen = show();
    await user.click(screen.getByRole('radio', { name: '전화' }));
    await user.type(screen.getByLabelText('내용'), '통화함');
    await user.click(screen.getByRole('button', { name: '저장' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('다시 연락할 날을 선택해 주세요');
    expect(screen.getByRole('button', { name: '저장' }).getAttribute('aria-describedby')).toBe(
      alert.id
    );
  });

  test('잡힌 날이 지났는데 날을 고르지 않고 누르면 날 칸이 틀렸다고 말하고 알림으로 따로 읽히지 않으며 보내지 않는다', async () => {
    const user = userEvent.setup();
    const screen = show('2026-12-09');
    await user.click(screen.getByRole('radio', { name: '전화' }));
    await user.type(screen.getByLabelText('내용'), '통화함');
    await user.click(screen.getByRole('button', { name: '저장' }));

    const group = screen.getByRole('radiogroup', { name: /다시 연락할 날/u });
    await waitFor(() => expect(group.getAttribute('aria-invalid')).toBe('true'));
    const message = screen.getByText('다시 연락할 날을 선택해 주세요');
    const [firstChip] = within(group).getAllByRole('radio');
    expect(firstChip!.getAttribute('aria-describedby')).toBe(message.id);
    expect(screen.getByRole('button', { name: '저장' }).getAttribute('aria-describedby')).toBe(
      message.id
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sent).toEqual([]);
  });

  test('날짜 선택을 누르면 달력이 열리고, 날을 고르면 닫히며 칩에 그 날이 붙고 그 날로 남긴다', async () => {
    const user = userEvent.setup();
    const screen = show();
    await user.click(screen.getByRole('radio', { name: '메모' }));
    await user.type(screen.getByLabelText('내용'), '다음 주 통화');
    await user.click(screen.getByRole('radio', { name: '날짜 선택' }));

    const day = await screen.findByRole('button', { name: '2026년 12월 18일' });
    await user.click(day);
    await waitFor(() => expect(screen.queryByRole('grid')).toBeNull());
    expect(screen.getByRole('radio', { name: /날짜 선택/u }).textContent).toBe('날짜 선택12-18');

    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]).toMatchObject({ followUp: { kind: 'set', on: '2026-12-18' } });
  });
});
