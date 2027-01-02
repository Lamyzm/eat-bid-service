/**
 * @module 책임: 탭 제목·설명·공유 카드·canonical을 짓는 유일한 함수와 제목 조립 규칙을 소유한다. 루트 layout과 모든 화면이 이 함수만
 * 부르고 `openGraph`·`twitter`를 손으로 짓지 않는다 — 화면마다 지으면 canonical과 공유 카드 주소의 호스트가 갈린다(가이드 P17, #569).
 */
import type { Metadata } from 'next';

import { SITE_URL } from './site-url';

export const SITE_NAME = 'eatbid';
/** 화면 제목 뒤에 사이트 이름을 붙이는 꼴이다. Next의 `title.template`과 `siteTitle`이 같은 상수를 써서 한 글자도 갈리지 않는다. */
export const TITLE_TEMPLATE = `%s | ${SITE_NAME}`;
const HOME_TITLE = 'eatbid - 학교급식 입찰 기록';
// 검색·공유에서 처음 보는 사람이 읽는 글이라 화면 안 이름(eatbid 값·넣을 값) 대신 업계 말(투찰가)로 하는 일을 쓴다.
// 사용자가 주어인 해요체다(토스증권 소개문 "더 큰 화면으로, 더 자세하게 거래해요." 꼴).
export const DESCRIPTION = '학교급식 공고의 투찰가와 개찰 결과를 한곳에서 확인해요.';

/** 탭에 보이는 제목이다. 화면 이름이 앞에 와야 탭 여럿을 띄웠을 때 잘린 제목으로도 구별된다. */
export function siteTitle(page?: string): string {
  return page === undefined ? HOME_TITLE : TITLE_TEMPLATE.replace('%s', page);
}

/** 파일로 그리는 공유 그림(`app/opengraph-image.tsx`)의 주소·크기·대체 글이다. 그림 파일과 화면 메타데이터가 같은 값을 읽는다. */
export const SHARE_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: SITE_NAME
} as const;

/**
 * 루트 layout 전용이다. 주소 기준·기본 제목·template과 기본 공유 카드를 낸다. 그림은 넣지 않는다 — 같은 segment의
 * `opengraph-image` 파일이 이 카드에 그림을 붙인다.
 */
export function constructRootMetadata(): Metadata {
  return {
    metadataBase: SITE_URL,
    applicationName: SITE_NAME,
    title: { default: HOME_TITLE, template: TITLE_TEMPLATE },
    description: DESCRIPTION,
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      siteName: SITE_NAME,
      title: HOME_TITLE,
      description: DESCRIPTION
    },
    twitter: { card: 'summary_large_image', title: HOME_TITLE, description: DESCRIPTION }
  };
}

type MetadataInput = (
  | {
      /** 화면 이름이다. 탭에는 `화면 이름 | eatbid`로 보인다. */
      readonly title: string;
      readonly absoluteTitle?: undefined;
    }
  | {
      /**
       * 사이트 이름을 뒤에 붙이지 않고 그대로 쓰는 제목이다. 첫 방문 랜딩처럼 제목 안에 이미 사이트 이름이 든 화면과, 받은 사람이 자기 업체 이름을 먼저 읽는
       * 투찰 기록(ADR 0163)만 쓴다.
       */
      readonly absoluteTitle: string;
      readonly title?: undefined;
    }
) & {
  readonly description?: string;
  /** 검색·공유에 실릴 공개 화면만 넘긴다. canonical과 공유 카드 주소가 같은 값에서 나온다. */
  readonly path?: `/${string}`;
  /**
   * 카카오톡 같은 곳에 주소를 보냈을 때 뜰 그림이다. 1200×630으로 그려 `public/share`에 둔다. 적지 않으면 사이트 그림(`SHARE_IMAGE`)이다. `path` 없이
   * 그림만 넘기면 공유 카드는 짓되 주소를 싣지 않는다. 주소를 아는 사람만 여는 화면이 쓰고, 제 그림이 없으면 `{}`를 넘겨 사이트 그림을 쓴다.
   */
  readonly image?: { readonly url?: `/share/${string}`; readonly alt?: string };
};

/**
 * 화면(page)용이다. 업무·운영·로그인 화면은 제목만 내고 공유 카드는 루트 것을 그대로 물려받는다.
 * 공개 화면(`path`)과 공유 그림을 넘긴 화면만 공유 카드를 새로 짓는데, Next는 자식의 `openGraph`를 부모 것과 합치지 않고 통째로 갈아 끼우고 파일 그림은
 * 루트 segment에만 붙으므로 그림(`SHARE_IMAGE`)을 함께 적는다 — 빠뜨리면 그 화면의 공유 카드에서 그림이 사라진다.
 */
export function constructMetadata({
  title,
  absoluteTitle,
  description,
  path,
  image
}: MetadataInput): Metadata {
  const pageTitle: Metadata['title'] =
    absoluteTitle === undefined ? title : { absolute: absoluteTitle };
  if (path === undefined && image === undefined)
    return description === undefined ? { title: pageTitle } : { title: pageTitle, description };
  const url = path === undefined ? undefined : new URL(path, SITE_URL).toString();
  const shareTitle = absoluteTitle ?? siteTitle(title);
  const shareDescription = description ?? DESCRIPTION;
  const shareImage = { ...SHARE_IMAGE, ...image };
  return {
    title: pageTitle,
    description: shareDescription,
    alternates: url === undefined ? undefined : { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      siteName: SITE_NAME,
      title: shareTitle,
      description: shareDescription,
      url,
      images: [shareImage]
    },
    twitter: {
      card: 'summary_large_image',
      title: shareTitle,
      description: shareDescription,
      images: [shareImage.url]
    }
  };
}
