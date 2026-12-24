/**
 * @module 책임: 공고 상세 주소가 갖는 화면 상태(기준 사업장)의 이름과 읽는 법을 소유한다. 다른 화면에서 여러 곳을 골라 왔으면 처음 고른 곳이 기준이다. 열린
 * 칸(`open`)은 펼침판 부품이 스스로 읽고 쓴다.
 */
import { BUSINESS_IDS_SEARCH_KEY, businessIdsParser } from '@/shared/lib/business-ids-search';

export const auctionSearchParsers = {
  [BUSINESS_IDS_SEARCH_KEY]: businessIdsParser.withDefault([])
};
