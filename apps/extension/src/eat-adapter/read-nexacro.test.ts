import { describe, expect, test } from 'bun:test';

import { EMPTY_EAT_PAGE_STATE } from '../judge/eat-page-state';
import { readNexacroState } from './read-nexacro';

/** 실측 구조만 흉내 낸 가짜 Nexacro Dataset이다. 값은 가짜다. */
function dataset(row: Record<string, string> | null) {
  return { getRowCount: () => (row === null ? 0 : 1), getColumn: (_row: number, column: string) => row?.[column] };
}

function nexacroApp(options: { url: string; bidNumber: string; user: Record<string, string> | null }) {
  const sub1 = { form: { edt_elctrnBidNo: { value: options.bidNumber } } };
  const screenForm = {
    div_main: { form: { div_baseInfo1: { form: { div_sub1: sub1 } } } },
    ds_brNo: dataset({ CNPT_NM: '청솔푸드', CNPT_CD: '900016', BRNO: '9000000016', CRNO: '0000000000000' }),
    ds_eftInfo: dataset({ BID_ABLE_YN: 'N', BID_LIMIT_RES: '마감된 공고', EFT_STAT_CD: '000' }),
  };
  const activeFrame = { form: { div_work: { url: options.url, form: screenForm } } };
  const fsWork = {
    getActiveFrame() {
      // 실제 FrameSet처럼 자기 자신(this)에서 앞 창을 찾는다. this를 잃고 부르면 실패해야 한다.
      if (this !== fsWork) throw new Error('this를 잃었다');
      return activeFrame;
    },
  };
  return {
    gds_UserInfo: dataset(options.user),
    mainframe: { VFS_MAIN: { HFS_MAIN: { VFS_WORK: { FS_WORK: fsWork } } } },
  };
}

describe('Nexacro 상태 읽기', () => {
  test('앞 창의 폼 주소·공고번호 칸 value·로그인 업체·상세 데이터를 꺼낸다', () => {
    const app = nexacroApp({ url: 'ep::tm/EPTM300M02.xfdl', bidNumber: 'E000000-000001-0', user: { CNPT_CD: '900016', CNPT_NM: '청솔푸드', TELNO: '0000000000' } });
    expect(readNexacroState({ nexacro: { getApplication: () => app } })).toEqual({
      screenUrl: 'ep::tm/EPTM300M02.xfdl',
      bidNumber: 'E000000-000001-0',
      signedInFirmCode: '900016',
      signedInFirmName: '청솔푸드',
      detailFirmName: '청솔푸드',
      businessNumber: '9000000016',
      bidAbleYn: 'N',
      bidLimitReason: '마감된 공고',
      baseAmount: null,
      amountField: null,
      amountValue: null,
      amountText: null,
      bidRateText: null,
      unitPriceShown: null,
    });
  });

  test('로그인 정보 행이 없으면 업체 칸이 비고 사업자번호를 전화번호에서 찾지 않는다', () => {
    const app = nexacroApp({ url: 'ep::tm/EPTM300M01.xfdl', bidNumber: '', user: null });
    const state = readNexacroState({ nexacro: { getApplication: () => app } });
    expect(state.signedInFirmCode).toBeNull();
    expect(state.signedInFirmName).toBeNull();
  });

  test('Nexacro가 아직 없거나 읽다가 던지면 빈 상태다', () => {
    expect(readNexacroState({})).toEqual(EMPTY_EAT_PAGE_STATE);
    expect(readNexacroState({ nexacro: { getApplication: () => ({ mainframe: null }) } })).toEqual(EMPTY_EAT_PAGE_STATE);
    expect(readNexacroState({ nexacro: { getApplication: () => { throw new Error('준비 중'); } } })).toEqual(EMPTY_EAT_PAGE_STATE);
  });
});
