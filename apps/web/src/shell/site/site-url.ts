/**
 * @module 책임: robots·sitemap·공유 카드·canonical이 쓰는 사이트의 공개 주소 하나를 정한다. 운영 주소를 코드 상수로 둔다 — 같은
 * 이미지를 dev와 운영에 함께 올리므로(ADR 0080) 빌드 때 환경 변수로 굽는 주소는 환경을 가려 주지 못하고, 기본값으로 떨어지는 env는
 * 설정이 빠져도 아무도 모른다(가이드 템플릿 §4-4-1 규칙 1, #569). 운영 도메인은 바깥 주소 모음(`external-urls`) 한 곳이 소유한다.
 */
import { PRODUCTION_SITE_ORIGIN } from '@/shared/lib/external-urls';

export const SITE_URL = new URL(PRODUCTION_SITE_ORIGIN);
