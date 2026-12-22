import { describe, expect, test } from 'bun:test';

import { partsPreviewOpen } from './parts-preview';

describe('부품 미리보기 여는 조건', () => {
  test('개발 서버에서 환경 값을 켰을 때만 연다', () => {
    expect(partsPreviewOpen({ EATBID_PARTS_PREVIEW: 'on', NODE_ENV: 'development' })).toBe(true);
  });

  test('환경 값이 없거나 on이 아니면 닫힌다', () => {
    expect(partsPreviewOpen({ NODE_ENV: 'development' })).toBe(false);
    expect(partsPreviewOpen({ EATBID_PARTS_PREVIEW: 'true', NODE_ENV: 'development' })).toBe(false);
  });

  test('프로덕션 build는 환경 값이 켜져 있어도 닫힌다 — 운영은 늘 없는 화면이다', () => {
    expect(partsPreviewOpen({ EATBID_PARTS_PREVIEW: 'on', NODE_ENV: 'production' })).toBe(false);
  });
});
