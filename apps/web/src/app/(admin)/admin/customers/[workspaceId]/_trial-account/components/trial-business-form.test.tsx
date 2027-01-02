import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type Answer = { readonly kind: 'added' | 'already-added' | 'full' };

/** 서버가 체험 계정만 받는지는 서버 시험이 본다. 여기서는 번호를 이어서 넣는 동안 칸과 글이 어떻게 바뀌는지만 본다. */
let sent: string[][] = [];
let answer: () => Promise<Answer>;
let refreshed = 0;
const real = await import('@/api/operator');
// 바꿔 끼운 뒤에는 `real`도 바뀐 것을 준다.
const { addTrialBusiness } = real.operatorQueries;
mock.module('@/api/operator', () => ({
  ...real,
  operatorQueries: {
    ...real.operatorQueries,
    addTrialBusiness: (workspaceId: string) => ({
      ...addTrialBusiness(workspaceId),
      mutationFn: (businessNumber: string) => {
        sent.push([workspaceId, businessNumber]);
        return answer();
      }
    })
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => (refreshed += 1) })
}));

const { TrialBusinessForm } = await import('./trial-business-form');

beforeEach(() => {
  sent = [];
  refreshed = 0;
  answer = async () => ({ kind: 'added' });
});

function show() {
  const screen = render(
    <QueryClientProvider client={new QueryClient()}>
      <TrialBusinessForm workspaceId='99' />
    </QueryClientProvider>
  );
  return {
    user: userEvent.setup(),
    screen,
    field: screen.getByRole('textbox', { name: '사업자등록번호' }) as HTMLInputElement
  };
}

describe('체험 계정에 사업자번호 넣기', () => {
  test('넣으면 무엇을 넣었는지 말하고, 칸을 비운 채 초점을 남겨 다음 번호를 바로 적는다', async () => {
    const { user, screen, field } = show();
    await user.type(field, '9000010023{Enter}');
    expect(await screen.findByText('900-00-10023 사업장을 등록했어요')).toBeTruthy();
    expect([field.value, document.activeElement === field, refreshed]).toEqual(['', true, 1]);

    await user.type(field, '9000000035');
    expect([field.value, screen.queryByText(/등록했어요/u)]).toEqual(['900-00-00035', null]);
    await user.click(screen.getByRole('button', { name: '사업장 추가' }));
    await waitFor(() => expect(refreshed).toBe(2));
    // 단추를 눌러 보내도 다음 번호를 바로 적을 수 있다.
    expect(document.activeElement).toBe(field);
    expect(sent).toEqual([
      ['99', '9000010023'],
      ['99', '9000000035']
    ]);
  });

  test('번호가 틀리면 보내지 않고 칸에서 말한다', async () => {
    const { user, screen, field } = show();
    await user.type(field, '90000{Enter}');
    // 칸의 오류 글이다. 초점이 이미 칸에 있으면 낭독기용으로 한 번 더 그려진다.
    expect((await screen.findAllByText('숫자 10자리를 모두 적어 주세요')).length).toBeGreaterThan(
      0
    );
    expect([sent, field.value]).toEqual([[], '900-00']);
  });

  test('이미 넣은 번호, 가득 찬 계정, 끊긴 연결은 저마다 다른 글로 말한다', async () => {
    const cases: readonly (readonly [string | RegExp, () => Promise<Answer>])[] = [
      ['900-00-10023 사업장은 이미 등록돼 있어요', async () => ({ kind: 'already-added' })],
      [/^사업장은 최대 \d+곳까지 등록할 수 있어요\.$/u, async () => ({ kind: 'full' })],
      [
        '900-00-10023 사업장을 등록하지 못했어요. 다시 시도해 주세요.',
        async () => {
          throw new Error('끊김');
        }
      ]
    ];
    const { user, screen, field } = show();
    for (const [text, next] of cases) {
      answer = next;
      await user.clear(field);
      await user.type(field, '9000010023{Enter}');
      await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(text));
      expect(screen.queryByText(/등록했어요/u)).toBeNull();
    }
    // 이미 넣은 번호는 칸을 비우고, 넣지 못한 번호는 다시 보낼 수 있게 남긴다.
    expect(field.value).toBe('900-00-10023');
  });

  test('답을 기다리는 동안 적기 시작한 다음 번호는 지우지 않는다', async () => {
    let settle = (_answer: Answer) => {};
    answer = () => new Promise((resolve) => (settle = resolve));
    const { user, screen, field } = show();
    await user.type(field, '9000010023{Enter}');
    await waitFor(() => expect(sent).toHaveLength(1));
    await user.clear(field);
    await user.type(field, '90000');
    settle({ kind: 'added' });
    expect(await screen.findByText('900-00-10023 사업장을 등록했어요')).toBeTruthy();
    expect(field.value).toBe('900-00');
  });
});
