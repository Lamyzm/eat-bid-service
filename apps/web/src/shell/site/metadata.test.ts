import { describe, expect, it } from 'bun:test';

import {
  SHARE_IMAGE,
  SITE_NAME,
  TITLE_TEMPLATE,
  constructMetadata,
  constructRootMetadata,
  siteTitle
} from './metadata';

describe('탭 제목 조립', () => {
  it('화면 이름이 앞에 오고 사이트 이름이 뒤에 붙는다', () => {
    expect(siteTitle('넣을 공고')).toBe('넣을 공고 | eatbid');
  });

  it('Next template과 조립 함수가 같은 꼴을 쓴다', () => {
    expect(TITLE_TEMPLATE.replace('%s', '결과')).toBe(siteTitle('결과'));
    expect(TITLE_TEMPLATE.endsWith(SITE_NAME)).toBe(true);
  });
});

describe('메타데이터 함수', () => {
  it('루트는 기본 제목·template·주소 기준을 내고 그림은 파일 규칙에 맡긴다', () => {
    const metadata = constructRootMetadata();
    expect(metadata.title).toEqual({ default: siteTitle(), template: TITLE_TEMPLATE });
    expect(metadata.metadataBase?.toString()).toBe('https://eatbid.net/');
    expect(metadata.openGraph && 'images' in metadata.openGraph).toBe(false);
  });

  it('업무 화면은 제목만 내서 루트의 공유 카드와 그림을 그대로 물려받는다', () => {
    const metadata = constructMetadata({ title: '성적' });
    expect(metadata).toEqual({ title: '성적' });
  });

  it('공개 화면의 canonical과 공유 카드 주소는 같은 운영 주소다', () => {
    const metadata = constructMetadata({ title: '이용약관', path: '/terms' });
    expect(metadata.alternates?.canonical).toBe('https://eatbid.net/terms');
    expect(
      metadata.openGraph && 'url' in metadata.openGraph ? metadata.openGraph.url : undefined
    ).toBe('https://eatbid.net/terms');
    expect(metadata.openGraph?.title).toBe('이용약관 | eatbid');
  });

  it('공개 화면은 공유 카드를 새로 지으므로 루트의 그림을 직접 다시 적는다', () => {
    const metadata = constructMetadata({ title: '이용약관', path: '/terms' });
    expect(metadata.openGraph?.images).toEqual([SHARE_IMAGE]);
    expect(metadata.twitter?.images).toEqual([SHARE_IMAGE.url]);
  });

  it('화면이 넘긴 그림은 공유 카드 두 곳에 함께 실리고 크기는 사이트 그림과 같다', () => {
    const metadata = constructMetadata({
      title: '사용 설명서',
      path: '/guide',
      image: { url: '/share/guide.png', alt: 'eatbid 사용 설명서' }
    });
    expect(metadata.openGraph?.images).toEqual([
      { ...SHARE_IMAGE, url: '/share/guide.png', alt: 'eatbid 사용 설명서' }
    ]);
    expect(metadata.twitter?.images).toEqual(['/share/guide.png']);
  });

  it('그림만 넘긴 화면은 공유 카드를 짓되 어디에도 주소를 싣지 않는다', () => {
    const metadata = constructMetadata({
      absoluteTitle: '예시푸드 2026년 투찰 기록',
      image: { url: '/share/record.png', alt: 'eatbid 투찰 기록' }
    });
    expect(metadata.openGraph?.title).toBe('예시푸드 2026년 투찰 기록');
    expect(metadata.twitter?.images).toEqual(['/share/record.png']);
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.openGraph).toMatchObject({ url: undefined });
  });

  it('사이트 이름이 든 제목은 absolute로 내고 공유 카드에도 그대로 싣는다', () => {
    const metadata = constructMetadata({ absoluteTitle: 'eatbid — 첫 화면', path: '/' });
    expect(metadata.title).toEqual({ absolute: 'eatbid — 첫 화면' });
    expect(metadata.openGraph?.title).toBe('eatbid — 첫 화면');
    expect(metadata.alternates?.canonical).toBe('https://eatbid.net/');
    expect(metadata.openGraph?.images).toEqual([SHARE_IMAGE]);
  });
});
