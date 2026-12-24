import { describe, expect, test } from 'bun:test';

import { fillAmount, type FillHost } from './fill-amount';

const FRAME = 'win9000001';
const INPUT_ID = `mainframe.VFS_MAIN.HFS_MAIN.VFS_WORK.FS_WORK.${FRAME}.form.div_work.form.div_main.form.div_sub19.form.div_sub19BidInfo04.form.mse_eftAllAmt:input`;

function dataset(row: Record<string, string>) {
  return { getRowCount: () => 1, getColumn: (_row: number, column: string) => row[column] };
}

/** 실측 구조만 흉내 낸 가짜 eaT 입찰 화면이다. 컴포넌트에 무엇이 불렸는지와 칸에 보낸 이벤트를 기록한다. */
function fakeEat(options: { bidNo?: string; able?: string; unitPrice?: boolean; field?: boolean; enable?: boolean } = {}) {
  const calls: string[] = [];
  const events: { type: string; key: string; bubbles: boolean }[] = [];
  const amount = {
    value: 0 as number | string,
    visible: true,
    enable: options.enable ?? true,
    readonly: false,
    setFocus() {
      calls.push('setFocus');
    },
    set_value(next: number) {
      calls.push(`set_value:${next}`);
      this.value = next;
    },
  };
  const input = {
    value: '0',
    dispatchEvent(event: { type: string; key: string; bubbles: boolean }) {
      events.push({ type: event.type, key: event.key, bubbles: event.bubbles });
      return true;
    },
  };
  const screenForm = {
    div_main: {
      form: {
        div_baseInfo1: { form: { div_sub1: { form: { edt_elctrnBidNo: { value: options.bidNo ?? 'E261204-702470-0' } } } } },
        div_sub19: {
          form: {
            div_sub19BidInfo03: { visible: options.unitPrice ?? false },
            div_sub19BidInfo04: { form: options.field === false ? {} : { mse_eftAllAmt: amount, sta_expBidPct: { text: '' } } },
          },
        },
      },
    },
    ds_eftInfo: dataset({ BID_ABLE_YN: options.able ?? 'Y', BID_LIMIT_RES: '' }),
    ds_info: dataset({ BGNG_PRC: '3960000' }),
  };
  const frame = { name: FRAME, form: { div_work: { url: 'ep::tm/EPTM300M02.xfdl', form: screenForm } } };
  const frameSet = { getActiveFrame: () => frame };
  const host: FillHost = {
    nexacro: { getApplication: () => ({ mainframe: { VFS_MAIN: { HFS_MAIN: { VFS_WORK: { FS_WORK: frameSet } } } } }) },
    document: { getElementById: (id: string) => (id === INPUT_ID ? input : null) },
    KeyboardEvent: class {
      readonly type: string;
      readonly key: string;
      readonly bubbles: boolean;
      constructor(type: string, init: { key: string; bubbles: boolean }) {
        this.type = type;
        this.key = init.key;
        this.bubbles = init.bubbles;
      }
    } as unknown as typeof KeyboardEvent,
  };
  return { host, calls, events, amount };
}

const ORDER = { bidNo: 'E261204-702470-0', amount: '3532994' };

describe('eaT 입찰금액 칸 하나에 넣기(ADR 0077)', () => {
  test('칸에 포커스를 두고 칸 값을 숫자로 넣은 뒤 숫자 키 keyup 하나를 칸에 보낸다', () => {
    const eat = fakeEat();
    expect(fillAmount(eat.host, ORDER)).toEqual({ outcome: 'done' });
    expect(eat.calls).toEqual(['setFocus', 'set_value:3532994']);
    expect(eat.amount.value).toBe(3532994);
    // Enter·스페이스는 단추를 누를 수 있어 보내지 않는다. 키는 금액의 마지막 숫자다.
    expect(eat.events).toEqual([{ type: 'keyup', key: '4', bubbles: true }]);
  });

  test('그 순간 열린 공고번호가 다르면 아무것도 바꾸지 않는다', () => {
    const eat = fakeEat({ bidNo: 'E261204-702471-0' });
    expect(fillAmount(eat.host, ORDER)).toEqual({ outcome: 'refused', reason: 'other-bid' });
    expect(eat.calls).toEqual([]);
    expect(eat.events).toEqual([]);
  });

  test('eaT가 넣을 수 없다고 했거나 단가계약이거나 칸이 없거나 잠겨 있으면 넣지 않는다', () => {
    for (const [options, reason] of [
      [{ able: 'N' }, 'not-able'],
      [{ unitPrice: true }, 'unit-price'],
      [{ field: false }, 'no-field'],
      [{ enable: false }, 'locked'],
    ] as const) {
      const eat = fakeEat(options);
      expect(fillAmount(eat.host, ORDER)).toEqual({ outcome: 'refused', reason });
      expect(eat.calls).toEqual([]);
    }
  });

  test('칸에 값을 쓴 뒤 오류가 나면 거절이 아니라 들어갔는지 모른다고 답한다', () => {
    const eat = fakeEat();
    const host = { ...eat.host, KeyboardEvent: class { constructor() { throw new Error('키를 만들지 못함'); } } as unknown as typeof KeyboardEvent };
    expect(fillAmount(host, ORDER)).toEqual({ outcome: 'unknown', reason: 'failed' });
    expect(eat.amount.value).toBe(3532994);
  });

  test('원 단위 양의 정수가 아닌 금액은 넣지 않는다', () => {
    for (const amount of ['0', '3532994.5', '-1', '1234567890123456']) {
      const eat = fakeEat();
      expect(fillAmount(eat.host, { ...ORDER, amount })).toEqual({ outcome: 'refused', reason: 'bad-amount' });
      expect(eat.calls).toEqual([]);
    }
  });
});
