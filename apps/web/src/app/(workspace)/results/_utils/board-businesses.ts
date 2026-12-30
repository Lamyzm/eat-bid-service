/** @module 책임: 결과 화면이 쓰는 이름으로 등록 사업장의 공용 규칙(`entities/business`)을 다시 내보낸다. 규칙은 그쪽에서만 고친다. */
export {
  businessFirmsOf,
  businessNamesOf,
  presentAccountBusinesses as presentBoardBusinesses,
  type AccountBusiness as BoardBusiness,
  type BusinessFirms,
  type BusinessNames
} from '@/entities/business/utils/account-businesses';
