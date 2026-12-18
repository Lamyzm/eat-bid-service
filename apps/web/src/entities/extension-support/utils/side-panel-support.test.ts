import { describe, expect, test } from 'bun:test';

import { sidePanelAdvice } from './side-panel-support';

const brands = (chromium: string) => [
  { brand: 'Not.A/Brand', version: '8' },
  { brand: 'Chromium', version: chromium },
  { brand: 'Google Chrome', version: chromium }
];

describe('사이드 패널을 쓸 수 있는지와 할 일 가르기', () => {
  test('Chromium 114 이상이면 OS와 상관없이 쓸 수 있다', () => {
    expect(sidePanelAdvice({ brands: brands('114') })).toBe('supported');
    expect(
      sidePanelAdvice({ brands: brands('159'), platform: 'Windows', platformVersion: '0.3.0' })
    ).toBe('supported');
  });

  test('Windows 8의 크롬 109는 업데이트로 114가 되지 않으므로 컴퓨터를 바꾸는 것만 할 일이다', () => {
    expect(
      sidePanelAdvice({ brands: brands('109'), platform: 'Windows', platformVersion: '0.3.0' })
    ).toBe('change-computer');
  });

  test('Windows 10 이상의 크롬 113은 크롬 업데이트만 할 일이다', () => {
    expect(
      sidePanelAdvice({ brands: brands('113'), platform: 'Windows', platformVersion: '10.0.0' })
    ).toBe('update-chrome');
    expect(
      sidePanelAdvice({ brands: brands('113'), platform: 'macOS', platformVersion: '13.5.0' })
    ).toBe('update-chrome');
  });

  test('Windows인데 OS 판을 모르거나 OS 자체를 모르면 두 할 일을 함께 보인다', () => {
    expect(sidePanelAdvice({ brands: brands('109'), platform: 'Windows' })).toBe('either');
    expect(sidePanelAdvice({ brands: brands('109') })).toBe('either');
  });

  test('맥·리눅스는 OS 판을 기다리지 않고 크롬 업데이트만 할 일이다', () => {
    expect(sidePanelAdvice({ brands: brands('113'), platform: 'macOS' })).toBe('update-chrome');
    expect(sidePanelAdvice({ brands: brands('109'), platform: 'Linux' })).toBe('update-chrome');
  });

  test('크롬 계열인데 판 정보가 없으면 90보다 오래된 것으로 보고 두 할 일을 함께 보인다', () => {
    expect(sidePanelAdvice({})).toBe('either');
  });

  test('Chromium 이름이 없거나 판을 못 읽으면 막지 않는다', () => {
    expect(sidePanelAdvice({ brands: [{ brand: 'Microsoft Edge', version: '120' }] })).toBe(
      'supported'
    );
    expect(sidePanelAdvice({ brands: [{ brand: 'Chromium', version: '' }] })).toBe('supported');
  });
});
