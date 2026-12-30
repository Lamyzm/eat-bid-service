import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';

import { accountQueries, type MyReadinessPass } from '@/api/account';

import { AccountScopeContext } from '@/app/(workspace)/account/_hooks/use-account-scope';
import PassFull from './pass-full';

const scope = { principalId: '9007199254740993', workspaceId: '11' };
const INQUIRY = '010-0000-1234';
const CONTACT = '010-0000-5678';
const NONE: MyReadinessPass = { state: 'none' };
const ENDED: MyReadinessPass = { state: 'ended', expiresOn: '2026-12-01' };
const ACTIVE: MyReadinessPass = { state: 'active', expiresOn: '2027-03-31', endingSoon: false };

/** 입금 계좌는 늘 운영 설정에 있다. 보이고 말고를 이용권만 정하는지 본다. */
function show(pass: MyReadinessPass, inquiry: string | null, contact: string | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } }
  });
  client.setQueryData(accountQueries.readiness(scope).queryKey, { businesses: [], pass });
  client.setQueryData(accountQueries.contactPhone(scope).queryKey, { phoneNumber: contact });
  client.setQueryData(accountQueries.operatorContact(scope).queryKey, {
    contact: {
      phoneNumber: inquiry,
      bankAccount: {
        bankName: '가온은행',
        accountNumber: '000-00-000000',
        accountHolder: '가나다라'
      }
    }
  });
  return render(
    <QueryClientProvider client={client}>
      <AccountScopeContext
        value={{
          firmPages: true,
          today: '2026-12-25',
          year: { fromMonth: '2026-01', throughMonth: '2026-12' },
          scope,
          canWrite: true,
          accountLabel: null
        }}
      >
        <PassFull />
      </AccountScopeContext>
    </QueryClientProvider>
  );
}

const CALL_US = '이용권은 전화로 문의해 주세요';
const LEAVE_NUMBER = '번호를 남겨 주시면 전화드릴게요';
const WE_CALL = '남겨 주신 번호로 전화드릴게요';
const EXTEND = '입금이 확인되면 연장돼요';

/** 문의 번호 있음/없음 × 연락받을 번호 있음/없음마다 보여야 하는 안내와 번호 칸이다. */
const WITHOUT_PASS = [
  [INQUIRY, null, CALL_US, 'form'],
  [INQUIRY, CONTACT, CALL_US, 'saved'],
  [null, null, LEAVE_NUMBER, 'form'],
  [null, CONTACT, WE_CALL, 'saved']
] as const;

function seen(pass: MyReadinessPass, inquiry: string | null, contact: string | null) {
  const screen = show(pass, inquiry, contact);
  const text = screen.container.textContent ?? '';
  const found = {
    guides: [CALL_US, LEAVE_NUMBER, WE_CALL, EXTEND].filter((line) => text.includes(line)),
    phone:
      screen.queryByLabelText('연락받을 번호') !== null
        ? 'form'
        : text.includes(CONTACT)
          ? 'saved'
          : 'hidden',
    bank: text.includes('입금 계좌'),
    inquiry: text.includes(INQUIRY)
  };
  screen.unmount();
  return found;
}

function expectWithoutPass(pass: MyReadinessPass) {
  for (const [inquiry, contact, guide, phone] of WITHOUT_PASS)
    expect(seen(pass, inquiry, contact), `문의 ${inquiry}, 연락 ${contact}`).toEqual({
      guides: [guide],
      phone,
      bank: false,
      inquiry: inquiry !== null
    });
}

describe('펼친 이용권 칸의 길', () => {
  test('이용권이 없으면 문의 번호와 남긴 번호에 맞는 안내와 번호 칸이 서고 입금 계좌는 없다', () => {
    expectWithoutPass(NONE);
  });

  test('만료됐을 때도 이용권이 없을 때와 같다', () => {
    expectWithoutPass(ENDED);
  });

  test('이용 중이면 번호와 상관없이 연장 안내와 입금 계좌만 선다', () => {
    for (const [inquiry, contact] of WITHOUT_PASS)
      expect(seen(ACTIVE, inquiry, contact), `문의 ${inquiry}, 연락 ${contact}`).toEqual({
        guides: [EXTEND],
        phone: 'hidden',
        bank: true,
        inquiry: inquiry !== null
      });
  });
});
