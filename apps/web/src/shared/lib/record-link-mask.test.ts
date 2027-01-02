import { describe, expect, it } from 'bun:test';

import { maskRecordLinks, withoutRecordLinks } from './record-link-mask';

const TOKEN = 'a'.repeat(26);

describe('오류 보고에서 기록 링크 가리기', () => {
  it('화면 주소와 조회 주소의 값만 가리고 나머지 글은 그대로 둔다', () => {
    expect(maskRecordLinks(`GET https://eatbid.example/r/${TOKEN}?_rsc=1`)).toBe(
      'GET https://eatbid.example/r/[가림]?_rsc=1'
    );
    expect(maskRecordLinks(`/api/v1/firm-records/${TOKEN}`)).toBe('/api/v1/firm-records/[가림]');
    expect(maskRecordLinks(`next=%2Fr%2F${TOKEN}`)).toBe('next=%2Fr%2F[가림]');
    expect(maskRecordLinks('/results/2026-12 /r/[token]')).toBe('/results/2026-12 /r/[token]');
  });

  it('깊이 들어 있는 주소까지 가리고 SDK의 내부 칸은 그대로 넘긴다', () => {
    const scope = { address: `/r/${TOKEN}` };
    const report = {
      request: { url: `/r/${TOKEN}` },
      spans: [{ description: `GET /firm-records/${TOKEN}`, data: { 'http.status_code': 404 } }],
      sdkProcessingMetadata: scope
    };
    const sent = withoutRecordLinks(report);
    expect(sent.request.url).toBe('/r/[가림]');
    expect(sent.spans).toEqual([
      { description: 'GET /firm-records/[가림]', data: { 'http.status_code': 404 } }
    ]);
    expect(sent.sdkProcessingMetadata).toBe(scope);
    expect(report.request.url).toBe(`/r/${TOKEN}`);
  });

  it('자기를 가리키는 보고도 끝난다', () => {
    const report: Record<string, unknown> = { url: `/r/${TOKEN}` };
    report.self = report;
    const sent = withoutRecordLinks(report);
    expect(sent.url).toBe('/r/[가림]');
    expect(sent.self).toBe(sent);
  });
});
