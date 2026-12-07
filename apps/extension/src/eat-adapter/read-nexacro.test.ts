import { describe, expect, test } from 'bun:test';

import { readingFromState } from '../judge/eat-page';
import { EMPTY_EAT_PAGE_STATE } from '../judge/eat-page-state';
import { EFT_INFO_SAMPLES } from './eft-info-samples.fixture';
import { readNexacroState } from './read-nexacro';

/** 실측 구조만 흉내 낸 가짜 Nexacro Dataset이다. 값은 가짜다. */
function dataset(row: Readonly<Record<string, string | number | null>> | null) {
  return {
    getRowCount: () => (row === null ? 0 : 1),
    getColumn: (_row: number, column: string) => row?.[column],
    // 진짜 Dataset처럼 열 목록은 행이 없어도 있다. 여기서는 표본 행의 열이 곧 열 목록이다.
    getColIndex: (column: string) => (row === null ? 0 : Object.keys(row).indexOf(column)),
  };
}

function nexacroApp(options: {
  url: string;
  bidNumber: string;
  user: Record<string, string> | null;
  eftInfo?: Readonly<Record<string, string | number | null>>;
}) {
  const sub1 = { form: { edt_elctrnBidNo: { value: options.bidNumber } } };
  const screenForm = {
    div_main: { form: { div_baseInfo1: { form: { div_sub1: sub1 } } } },
    ds_brNo: dataset({ CNPT_NM: '청솔푸드', CNPT_CD: '900016', BRNO: '9000000016', CRNO: '0000000000000' }),
    ds_eftInfo: dataset(options.eftInfo ?? { BID_ABLE_YN: 'N', BID_LIMIT_RES: '마감된 공고', EFT_STAT_CD: '000', EFT_ALL_AMT: null }),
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
      submittedAmount: null,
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

describe('넣은 금액과 eaT 판정 읽기(#272)', () => {
  const read = (eftInfo: Readonly<Record<string, string | number | null>>) => {
    const app = nexacroApp({ url: 'ep::tm/EPTM300M02.xfdl', bidNumber: 'E261202-706533-0', user: { CNPT_CD: '900016', CNPT_NM: '청솔푸드' }, eftInfo });
    return readingFromState(readNexacroState({ nexacro: { getApplication: () => app } }));
  };

  test('개인정보를 지운 실제 응답 표본에서 판정을 읽고 안 넣은 공고는 넣은 금액이 없다', () => {
    expect(read(EFT_INFO_SAMPLES.open)).toMatchObject({ ability: { able: true }, submission: { kind: 'none' } });
    expect(read(EFT_INFO_SAMPLES.notEligible)).toMatchObject({
      ability: { able: false, reason: '입찰 참여 대상이 아닙니다.' },
      submission: { kind: 'none' },
    });
    expect(read(EFT_INFO_SAMPLES.closed)).toMatchObject({
      ability: { able: false, reason: '진행중 일 때만 입찰가능합니다.' },
      submission: { kind: 'none' },
    });
  });

  test('넣은 공고는 숫자 열을 원 단위 금액으로 읽는다', () => {
    expect(read(EFT_INFO_SAMPLES.submitted).submission).toEqual({ kind: 'submitted', won: '3532994' });
    expect(read({ ...EFT_INFO_SAMPLES.submitted, EFT_ALL_AMT: '3,532,994' }).submission).toEqual({ kind: 'submitted', won: '3532994' });
  });

  test('금액 꼴이 어긋나면 안 넣음으로 고치지 않고 못 읽은 것으로 둔다', () => {
    for (const amount of [0, '0', -1, 3532994.5, '삼백만']) {
      expect(read({ ...EFT_INFO_SAMPLES.submitted, EFT_ALL_AMT: amount }).submission).toBeNull();
    }
  });

  test('넣은 금액 열이 아예 없으면(eaT가 열 이름을 바꾸면) 안 넣음이 아니라 못 읽은 것으로 둔다', () => {
    const { EFT_ALL_AMT: _dropped, ...withoutAmount } = EFT_INFO_SAMPLES.open;
    expect(read(withoutAmount)).toMatchObject({ ability: { able: true }, submission: null });
  });

  test('같은 행의 서명·보증서·업체 코드 칸은 상태로 꺼내지 않는다', () => {
    const app = nexacroApp({
      url: 'ep::tm/EPTM300M02.xfdl',
      bidNumber: 'E261202-706533-0',
      user: { CNPT_CD: '900016', CNPT_NM: '청솔푸드' },
      eftInfo: { ...EFT_INFO_SAMPLES.submitted, SGNNG_ID: 'SIGN-SECRET', INSRNC_SCRTS_NO: 'BOND-SECRET' },
    });
    const state = JSON.stringify(readNexacroState({ nexacro: { getApplication: () => app } }));
    expect(state).not.toContain('SIGN-SECRET');
    expect(state).not.toContain('BOND-SECRET');
  });
});
