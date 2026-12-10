/**
 * @module 책임: robots·sitemap·공유 카드가 쓰는 사이트의 공개 주소 하나를 정한다. 빌드 환경의 `NEXT_PUBLIC_APP_URL`이 권위이고,
 * 비어 있으면 운영 도메인으로 둔다 — 검색엔진에 localhost 주소가 실리는 것보다 운영 주소가 실리는 편이 해가 없다.
 */
import { PRODUCTION_SITE_ORIGIN } from '@/shared/lib/external-urls';

export const SITE_URL = new URL(process.env.NEXT_PUBLIC_APP_URL ?? PRODUCTION_SITE_ORIGIN);
