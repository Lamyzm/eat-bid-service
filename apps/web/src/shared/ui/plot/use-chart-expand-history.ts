/**
 * @module 책임: 크게 보기 판의 주소 수명 — 열림(`big=1`)을 단추로 열 때 한 칸 쌓고, 닫을 때(단추·Esc·그림이 사라짐) 그 칸을 뒤로 가기로 지운 뒤
 * 판 안에서 바꾼 검색 값(보기·기간·조건)을 바꿔 끼워 다시 쓴다 — 를 쥔다. 그래서 닫은 뒤 뒤로 가기 한 번이 그 화면 앞으로 가고, 판 안 선택은
 * 화면에 남는다. 링크로 바로 열린 판은 쌓은 칸이 없어 `big`만 지운다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { parseAsString, parseAsStringLiteral, useQueryState, useQueryStates } from 'nuqs';
import { useMemo } from 'react';

import { historyBackWait } from '@/shared/lib/time-policy';
import { useCloseOnBack } from '@/shared/lib/use-close-on-back';

const bigParser = parseAsStringLiteral(['1'] as const);

const POP_STATE_WAIT: ElapsedMilliseconds = historyBackWait.popState;

/**
 * 단추로 열어 쌓은 주소 칸과 열 때의 검색 글이다. 주소의 `big`은 하나라 판도 한 번에 하나다. 판이 그림째 사라져도(`ClearChartExpand`) 그
 * 칸을 지울 수 있게 부품이 아니라 모듈이 쥔다.
 */
let pushedEntry: { readonly search: string } | null = null;

/** 판 안에서 바꿀 수 있는 검색 값이다. 닫을 때 이 값들을 다시 쓴다. `shallow`가 거짓이면(기간처럼 서버가 다시 세는 값) 화면을 다시 읽는다. */
export interface ChartExpandKeep {
  readonly keys: readonly string[];
  readonly shallow: boolean;
  /**
   * 판 안에서만 사는 검색 값이다. 판을 닫으면 지운다 — 화면 안 그림이 판 안 선택(거름 등)을 몰래 물려받지 않게. 단추로 연 판은 뒤로 가기가
   * 이미 지우고, 링크로 바로 연 판은 `big`과 함께 지운다.
   */
  readonly drop?: readonly string[];
}

/** 뒤로 가기가 끝나기를 기다린다. 사건이 오지 않아도 한도(`historyBackWait`)가 지나면 넘어간다 — 닫기가 멈춰 서지 않게. */
function afterPopState(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', done);
      resolve();
    };
    const timer = window.setTimeout(done, POP_STATE_WAIT);
    window.addEventListener('popstate', done);
  });
}

/** 열쇠 목록은 부르는 자리가 고정 글로 준다. 글로 묶어 렌더마다 새 parser 표를 만들지 않는다. */
function useStringKeys(keys: readonly string[]) {
  const signature = keys.join(' ');
  return useMemo(
    () =>
      Object.fromEntries(
        signature
          .split(' ')
          .filter((key) => key !== '')
          .map((key) => [key, parseAsString])
      ),
    [signature]
  );
}

export function useChartExpandHistory({ keys, shallow, drop = [] }: ChartExpandKeep) {
  const [big, setBig] = useQueryState('big', bigParser);
  const [kept, setKept] = useQueryStates(useStringKeys(keys));
  const [, setDropped] = useQueryStates(useStringKeys(drop));
  useCloseOnBack('big', big === '1', () => void setBig(null, { history: 'replace' }));
  return {
    open: big === '1',
    openPushed: () => {
      pushedEntry = { search: '' };
      void setBig('1', { history: 'push' }).then(() => {
        if (pushedEntry !== null) pushedEntry = { search: window.location.search };
      });
    },
    /** 판이 닫힌 뒤(뒤로 가기 등) 쌓은 칸 기억을 버린다. */
    forget: () => {
      pushedEntry = null;
    },
    leave: async () => {
      const entry = pushedEntry;
      pushedEntry = null;
      if (entry === null) {
        // 같은 틱에 건 두 바꿈은 nuqs가 주소 한 번으로 묶는다.
        await Promise.all([
          setBig(null, { history: 'replace' }),
          setDropped(Object.fromEntries(drop.map((key) => [key, null])), { history: 'replace' })
        ]);
        return;
      }
      // 쌓은 칸을 그대로 두고 `big`만 지우면 그 칸이 고아로 남아 뒤로 가기가 판 안 선택을 되돌리고, 화면을 떠나려면 두 번 눌러야 한다.
      // 판 안에서 바꾼 값이 없으면 그 값을 다시 쓰지 않는다. 서버가 세는 값(`shallow` 거짓)이면 화면을 한 번 더 읽어 닫을 때 깜빡인다.
      const before = new URLSearchParams(entry.search);
      const snapshot = kept;
      const changed = Object.entries(snapshot).some(
        ([key, value]) => (before.get(key) ?? null) !== (value ?? null)
      );
      window.history.back();
      if (!changed) return;
      await afterPopState();
      await setKept(snapshot, { history: 'replace', shallow });
    }
  };
}
