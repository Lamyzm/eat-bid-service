import { describe, expect, test } from 'bun:test';

import { sidePanelSupport } from './side-panel-support';

const brands = (chromium: string) => [
  { brand: 'Not.A/Brand', version: '8' },
  { brand: 'Chromium', version: chromium },
  { brand: 'Google Chrome', version: chromium }
];

describe('사이드 패널을 쓸 수 있는 Chrome 판 가르기', () => {
  test('Chromium 114 이상이면 쓸 수 있다', () => {
    expect(sidePanelSupport(brands('114'))).toBe('supported');
    expect(sidePanelSupport(brands('159'))).toBe('supported');
  });

  test('Windows 8의 109와 113은 쓸 수 없다', () => {
    expect(sidePanelSupport(brands('109'))).toBe('too-old');
    expect(sidePanelSupport(brands('113'))).toBe('too-old');
  });

  test('크롬 계열인데 판 정보가 없으면 90보다 오래된 것으로 본다', () => {
    expect(sidePanelSupport(undefined)).toBe('too-old');
  });

  test('Chromium 이름이 없거나 판을 못 읽으면 막지 않는다', () => {
    expect(sidePanelSupport([{ brand: 'Microsoft Edge', version: '120' }])).toBe('supported');
    expect(sidePanelSupport([{ brand: 'Chromium', version: '' }])).toBe('supported');
  });
});
