import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복과 주소 이동은 여기서 증명하지 않는다. 막대가 무엇을 남기고 어느 주소로 보내는지만 본다. */
let recorded: string[] = [];
let recordFails = false;
let pushed: string[] = [];
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  recordOperatorRecentFirm: async (firmId: string) => {
    if (recordFails) throw new Error('남기지 못함');
    recorded.push(firmId);
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({
    push: (href: string) => {
      pushed.push(href);
    }
  })
}));
mock.module('@/capabilities/operator-firm-browse/hooks/use-firm-search', () => ({
  firmSearchMaxLength: 50,
  useFirmSearch: () => ({ kind: 'idle' })
}));

const { FirmBrowseBar } = await import('./firm-browse-bar');

const recent = [
  { firmId: '7701', name: '가나식품', businessNumber: '900-00-00016' },
  { firmId: '7702', name: '다라유통', businessNumber: '900-00-00020' }
] as const;

beforeEach(() => {
  recorded = [];
  recordFails = false;
  pushed = [];
});

describe('운영 업체 둘러보기 막대', () => {
  test('성적 화면에서 최근 본 업체를 누르면 그 업체를 남긴 뒤 그 업체의 성적 화면으로 보낸다', async () => {
    const screen = render(<FirmBrowseBar recent={recent} currentFirmId='7701' screen='review' />);
    await userEvent.setup().click(screen.getByRole('link', { name: '다라유통' }));
    await waitFor(() => expect(pushed).toEqual(['/admin/firms/7702/review']));
    expect(recorded).toEqual(['7702']);
  });

  test('업체 화면에서 최근 본 업체를 누르면 그 업체의 업체 화면으로 보낸다', async () => {
    const screen = render(<FirmBrowseBar recent={recent} currentFirmId='7701' screen='firm' />);
    await userEvent.setup().click(screen.getByRole('link', { name: '다라유통' }));
    await waitFor(() => expect(pushed).toEqual(['/admin/firms/7702']));
  });

  test('칩은 업체의 주소를 가진 링크라 새 탭으로 열려는 눌림은 브라우저에 맡기고 남기거나 옮기지 않는다', async () => {
    const screen = render(<FirmBrowseBar recent={recent} currentFirmId='7701' screen='review' />);
    const chip = screen.getByRole('link', { name: '다라유통' });
    expect(chip.getAttribute('href')).toBe('/admin/firms/7702/review');
    const user = userEvent.setup();
    await user.keyboard('{Control>}');
    await user.click(chip);
    await user.keyboard('{/Control}');
    expect(recorded).toEqual([]);
    expect(pushed).toEqual([]);
  });

  test('이미 보는 업체의 칩을 다시 눌러도 남기거나 옮기지 않아 고른 기간이 그대로 남는다', async () => {
    const screen = render(<FirmBrowseBar recent={recent} currentFirmId='7701' screen='review' />);
    await userEvent.setup().click(screen.getByRole('link', { name: '가나식품' }));
    expect(recorded).toEqual([]);
    expect(pushed).toEqual([]);
  });

  test('지금 보는 업체의 칩만 지금 쪽으로 알린다', () => {
    const screen = render(<FirmBrowseBar recent={recent} currentFirmId='7701' screen='review' />);
    expect(screen.getByRole('link', { name: '가나식품' }).getAttribute('aria-current')).toBe(
      'page'
    );
    expect(screen.getByRole('link', { name: '다라유통' }).getAttribute('aria-current')).toBeNull();
  });

  test('최근 본 업체에 남기지 못해도 고른 업체로 보낸다', async () => {
    recordFails = true;
    const screen = render(<FirmBrowseBar recent={recent} currentFirmId='7701' screen='review' />);
    await userEvent.setup().click(screen.getByRole('link', { name: '다라유통' }));
    await waitFor(() => expect(pushed).toEqual(['/admin/firms/7702/review']));
    expect(recorded).toEqual([]);
  });

  test('최근 본 업체가 없으면 칩 줄 없이 검색 칸만 둔다', () => {
    const screen = render(<FirmBrowseBar recent={[]} currentFirmId='7701' screen='review' />);
    expect(screen.queryByRole('group', { name: '최근 본 업체' })).toBeNull();
    expect(screen.getByLabelText('업체 검색')).toBeTruthy();
  });
});
