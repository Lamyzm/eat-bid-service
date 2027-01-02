import { describe, expect, test } from 'bun:test';

import { clearedPhone, savedPhone } from '@/app/(admin)/admin/firms/__fixtures__/phones';

import { hasChosen, presentPhones } from './present-phones';

const names = (cells: ReturnType<typeof presentPhones>) => cells.map(({ name }) => name);

describe('번호 칸', () => {
  test('번호가 없어도 네 칸이 늘 같은 차례로 서고, 열 수 있는 곳에만 주소가 있다', () => {
    const cells = presentPhones([], { bizno: 'https://example.invalid/bizno' });
    expect(names(cells)).toEqual(['조달청 등록 정보', '비즈노', '네이버 지도', '카카오맵']);
    expect(cells.map(({ href }) => href)).toEqual([
      null,
      'https://example.invalid/bizno',
      null,
      null
    ]);
    expect(cells.every(({ standing }) => standing.kind === 'empty')).toBe(true);
    // 조달청 번호는 서버만 적는다.
    expect(cells.map(({ writable }) => writable !== null)).toEqual([false, true, true, true]);
  });

  test('네 곳이 아닌 데서 찾은 번호는 적은 것만 뒤에 선다', () => {
    const cells = presentPhones(
      [
        savedPhone({ kind: 'website' }),
        savedPhone({ kind: 'other', text: '업체 간판' }, { chosen: true }),
        clearedPhone({ kind: 'web-search' }, 'wrong-number')
      ],
      {}
    );
    expect(names(cells).slice(4)).toEqual(['업체 홈페이지', '업체 간판']);
    expect(hasChosen(cells)).toBe(true);
    expect(hasChosen(cells.slice(0, 5))).toBe(false);
  });

  test('인허가 칸은 번호가 있을 때만 조달청 바로 뒤에 서고, 운영자가 적을 수 없다', () => {
    const permit = { kind: 'food-sales-permit' } as const;
    const cells = presentPhones([savedPhone(permit)], {});
    expect(names(cells).slice(0, 3)).toEqual(['조달청 등록 정보', '인허가 공개 자료', '비즈노']);
    expect(cells[1]).toMatchObject({ writable: null, href: null });
    expect(presentPhones([clearedPhone(permit, 'refused')], {})).toHaveLength(4);
  });

  test('지운 칸은 까닭을 보이고, 확인한 날을 모르는 번호는 그 날을 비운다', () => {
    const [registry, bizno, naver] = presentPhones(
      [
        clearedPhone({ kind: 'procurement-registry' }, 'refused'),
        savedPhone({ kind: 'bizno' }, { confirmedOn: null }),
        savedPhone({ kind: 'naver-map' })
      ],
      {}
    );
    expect(registry?.standing).toEqual({ kind: 'cleared', reason: '전화를 거절해서 지웠어요' });
    expect(bizno?.standing).toMatchObject({ kind: 'saved', confirmed: null, chosen: false });
    expect(naver?.standing).toMatchObject({ confirmed: '1월 4일 확인' });
  });
});
