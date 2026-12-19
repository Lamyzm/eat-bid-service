/** @module 책임: 계정 use case와 HTTP controller를 인증·저장소 주입 토큰에 연결하는 Nest 조립만 담당한다. */
import { Module } from "@nestjs/common";
import { AUTH_TOKENS } from "../../platform/auth/auth.tokens";
import type { OperatorGrantReader } from "../../platform/auth/operator-grant-reader";
import type { PrincipalReader } from "../../platform/auth/principal-reader";
import type { SessionAuthenticator } from "../../platform/auth/session-authenticator";
import {
  ACCOUNT_REPOSITORY,
  CONTACT_REPOSITORY,
  READINESS_READER,
  FILTER_COMBINATION_REPOSITORY,
  OPERATOR_CUSTOMER_CHANGE_STORE,
  OPERATOR_NOTE_STORE,
  OPERATOR_CUSTOMER_READER,
  OPEN_AUCTION_FILTER_COUNTS_READER,
  REGION_PREFERENCE_REPOSITORY,
} from "../../platform/database/database.tokens";
import { CLOCK } from "../../platform/clock/clock.module";
import type { Clock } from "@eatbid/domain";
import {
  CountOpenAuctionsForFilters,
  type OpenAuctionFilterCountsReader,
} from "../procurement/application/count-open-auctions-for-filters";
import type { FilterCombinationRepository } from "./application/filter-combination-repository";
import { OperatorCustomerChanges, type OperatorCustomerChangeStore } from "./application/operator-customer-changes";
import { OperatorNotes, type OperatorNoteStore } from "./application/operator-notes";
import {
  DeleteMyFilterCombination,
  ListMyFilterCombinations,
  SaveMyFilterCombination,
} from "./application/manage-filter-combinations";
import { FilterCombinationController } from "./presentation/http/filter-combination.controller";
import type { AccountRepository } from "./application/account-repository";
import type { ContactRepository } from "./application/contact-repository";
import {
  GetMyContactPhone,
  GetMyOperatorContact,
  GetOperatorContactSetting,
  GetOperatorCustomerContactPhone,
  ReplaceMyContactPhone,
  ReplaceOperatorContactSetting,
} from "./application/manage-contacts";
import { MyContactController } from "./presentation/http/my-contact.controller";
import {
  GetMyMarketingConsent,
  GetMyWelcome,
  MarkWelcomed,
  ReplaceMyMarketingConsent,
} from "./application/manage-signup-consent";
import { MySignupConsentController } from "./presentation/http/my-signup-consent.controller";
import { GetMyReadiness } from "./application/get-my-readiness";
import type { ReadinessReader } from "./application/readiness-reader";
import { MyReadinessController } from "./presentation/http/my-readiness.controller";
import { OperatorContactSettingController } from "./presentation/http/operator-contact-setting.controller";
import { GetCurrentSession } from "./application/get-current-session";
import { InitializeCurrentAccount } from "./application/initialize-current-account";
import {
  ChangeMyBusinessLocation,
  ListMyBusinesses,
  RegisterMyBusiness,
  RevokeMyBusiness,
} from "./application/manage-my-businesses";
import { GetMyRegionPreference, ReplaceMyRegionPreference } from "./application/manage-region-preference";
import type { RegionPreferenceRepository } from "./application/region-preference-repository";
import { MeController } from "./presentation/http/me.controller";
import { RegionPreferenceController } from "./presentation/http/region-preference.controller";
import { SessionController } from "./presentation/http/session.controller";
import { BrowseOperatorCustomers } from "./application/browse-operator-customers";
import { RevokeOperatorCustomerBusiness } from "./application/revoke-operator-customer-business";
import type { OperatorCustomerReader } from "./application/operator-customer-reader";
import { OperatorCustomerController } from "./presentation/http/operator-customer.controller";
import { OperatorNoteController } from "./presentation/http/operator-note.controller";

const repositoryUseCase = <UseCase>(create: (repository: AccountRepository) => UseCase) => ({
  inject: [ACCOUNT_REPOSITORY],
  useFactory: create,
});

// 관심 지역은 등록 사업자와 다른 이유로 바뀌므로 저장 port를 따로 둔다(ADR 0045).
const regionPreferenceUseCase = <UseCase>(create: (repository: RegionPreferenceRepository) => UseCase) => ({
  inject: [REGION_PREFERENCE_REPOSITORY],
  useFactory: create,
});

// 조합 저장도 같은 이유로 따로다. 이쪽이 바뀌는 이유는 사용자가 이름 붙여 저장하는 조건 한 벌의 모양이다.
const filterCombinationUseCase = <UseCase>(create: (repository: FilterCombinationRepository) => UseCase) => ({
  inject: [FILTER_COMBINATION_REPOSITORY],
  useFactory: create,
});

// 연락처는 운영자와 고객이 서로 연락하는 길의 모양이 바뀔 때 바뀐다. 관심 지역·등록 사업자와 이유가 달라 port를 따로 둔다.
const contactUseCase = <UseCase>(create: (repository: ContactRepository) => UseCase) => ({
  inject: [CONTACT_REPOSITORY],
  useFactory: create,
});

@Module({
  controllers: [
    MeController,
    RegionPreferenceController,
    FilterCombinationController,
    SessionController,
    MyContactController,
    MySignupConsentController,
    MyReadinessController,
    OperatorContactSettingController,
    OperatorCustomerController,
    OperatorNoteController,
  ],
  providers: [
    {
      provide: GetCurrentSession,
      inject: [AUTH_TOKENS.sessionAuthenticator, AUTH_TOKENS.principalReader, AUTH_TOKENS.operatorGrantReader],
      useFactory: (authenticator: SessionAuthenticator, reader: PrincipalReader, grants: OperatorGrantReader) =>
        new GetCurrentSession(authenticator, reader, grants),
    },
    { provide: InitializeCurrentAccount, ...repositoryUseCase((repository) => new InitializeCurrentAccount(repository)) },
    { provide: ListMyBusinesses, ...repositoryUseCase((repository) => new ListMyBusinesses(repository)) },
    { provide: RegisterMyBusiness, ...repositoryUseCase((repository) => new RegisterMyBusiness(repository)) },
    { provide: ChangeMyBusinessLocation, ...repositoryUseCase((repository) => new ChangeMyBusinessLocation(repository)) },
    { provide: RevokeMyBusiness, ...repositoryUseCase((repository) => new RevokeMyBusiness(repository)) },
    { provide: GetMyMarketingConsent, ...repositoryUseCase((repository) => new GetMyMarketingConsent(repository)) },
    { provide: ReplaceMyMarketingConsent, ...repositoryUseCase((repository) => new ReplaceMyMarketingConsent(repository)) },
    { provide: GetMyWelcome, ...repositoryUseCase((repository) => new GetMyWelcome(repository)) },
    { provide: MarkWelcomed, ...repositoryUseCase((repository) => new MarkWelcomed(repository)) },
    { provide: GetMyRegionPreference, ...regionPreferenceUseCase((repository) => new GetMyRegionPreference(repository)) },
    { provide: ReplaceMyRegionPreference, ...regionPreferenceUseCase((repository) => new ReplaceMyRegionPreference(repository)) },
    { provide: GetOperatorContactSetting, ...contactUseCase((repository) => new GetOperatorContactSetting(repository)) },
    { provide: ReplaceOperatorContactSetting, ...contactUseCase((repository) => new ReplaceOperatorContactSetting(repository)) },
    { provide: GetMyOperatorContact, ...contactUseCase((repository) => new GetMyOperatorContact(repository)) },
    { provide: GetMyContactPhone, ...contactUseCase((repository) => new GetMyContactPhone(repository)) },
    { provide: ReplaceMyContactPhone, ...contactUseCase((repository) => new ReplaceMyContactPhone(repository)) },
    { provide: GetOperatorCustomerContactPhone, ...contactUseCase((repository) => new GetOperatorCustomerContactPhone(repository)) },
    {
      // 준비 순서의 사실 읽기와 이용권 판정이다(ADR 0096 결정 1). 이용권 기간 규칙은 entitlement 도메인 함수를 그대로 쓴다.
      provide: GetMyReadiness,
      inject: [READINESS_READER, CLOCK],
      useFactory: (reader: ReadinessReader, clock: Clock) => new GetMyReadiness(reader, clock),
    },
    { provide: ListMyFilterCombinations, ...filterCombinationUseCase((repository) => new ListMyFilterCombinations(repository)) },
    { provide: SaveMyFilterCombination, ...filterCombinationUseCase((repository) => new SaveMyFilterCombination(repository)) },
    { provide: DeleteMyFilterCombination, ...filterCombinationUseCase((repository) => new DeleteMyFilterCombination(repository)) },
    {
      // 운영자 고객 조회다(#384). 이용권 상태는 entitlement의 이용권 규칙으로 정하고 시각은 주입된 Clock에서 읽는다.
      provide: BrowseOperatorCustomers,
      inject: [OPERATOR_CUSTOMER_READER, CLOCK],
      useFactory: (reader: OperatorCustomerReader, clock: Clock) => new BrowseOperatorCustomers(reader, clock),
    },
    {
      // 같은 번호를 보고 조치하는 길이다(#473). 저장 규칙은 고객이 스스로 빼는 것과 같고, 권한은 운영자 guard가 맡는다.
      provide: RevokeOperatorCustomerBusiness,
      inject: [ACCOUNT_REPOSITORY, BrowseOperatorCustomers],
      useFactory: (repository: AccountRepository, browse: BrowseOperatorCustomers) => new RevokeOperatorCustomerBusiness(repository, browse),
    },
    {
      // 고객 한 명의 계정 쪽 변경 기록과 `새 고객에서 빼기`다(ADR 0094 결정 1·4).
      provide: OperatorCustomerChanges,
      inject: [OPERATOR_CUSTOMER_CHANGE_STORE, CLOCK],
      useFactory: (store: OperatorCustomerChangeStore, clock: Clock) => new OperatorCustomerChanges(store, clock),
    },
    {
      // 운영자가 고객·업체에 남기는 연락 기록과 다시 연락할 날이다(ADR 0094 결정 2·3).
      provide: OperatorNotes,
      inject: [OPERATOR_NOTE_STORE, CLOCK],
      useFactory: (store: OperatorNoteStore, clock: Clock) => new OperatorNotes(store, clock),
    },
    {
      // 조합이 몇 건인지는 열린 공고를 세는 일이라 procurement의 use case를 그대로 쓴다. 같은 질문에 두
      // 구현을 두면 조합 옆의 수와 목록이 서로 다른 열림 판정을 쓰게 된다.
      provide: CountOpenAuctionsForFilters,
      inject: [OPEN_AUCTION_FILTER_COUNTS_READER, CLOCK],
      useFactory: (reader: OpenAuctionFilterCountsReader, clock: Clock) =>
        new CountOpenAuctionsForFilters(reader, clock),
    },
  ],
})
export class AccountModule {}
