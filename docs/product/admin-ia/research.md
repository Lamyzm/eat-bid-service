---
id: EVIDENCE-ADMIN-IA-RESEARCH
status: evidence
canonical_for: none
last_reviewed: 2026-12-10
review_trigger: none
---

# 어드민 정보 구조 참고 조사 (#558, 2026-12-10)

어드민 전체 설계([`README.md`](README.md))의 근거로 쓴 업계 사례다. 검색 결과 발췌를 읽고 정리했고, 페이지 전문을 다 읽지는 않았다.
확인하지 못한 주장은 "(미확인)"으로 적는다. 시사점은 우리 규모(고객 수십~수백 곳, 운영자 1~2명)에 맞춘 판단이다.

## 1. 고객 한 명 화면 — Stripe

- 고객 상세는 두 칸이다. 넓은 칸에 결제·청구서·구독처럼 **바뀌는 것**을 두고, 오른쪽 좁은 칸에 상세 정보와 메타데이터처럼 **안 바뀌는 것**을 둔다.
  끝난 구독도 기본으로 보인다. [Stripe: Updates to the customer detail page](https://support.stripe.com/questions/updates-to-the-customer-detail-page)
- 자주 하는 동작은 머리에 올리고 단축키를 단다. 내부 메모는 "최근 활동"에서 남기고, 자세한 이력은 이벤트 탭에서 본다.
  [Stripe: Manage a customer's information](https://support.stripe.com/questions/manage-a-customer-s-information-and-payments)
- 검색은 `email:` 같은 필터 문법을 받고, 검색 조건이 주소에 남아 북마크·공유가 된다. [Stripe: Dashboard search](https://docs.stripe.com/dashboard/search)
- 저장된 보기(saved view)가 있는지는 확인하지 못했다(미확인).

**시사점**: 우리 고객 화면(admin-area §6)이 이미 이 두 칸이다. 메모·연락 기록을 그 화면 안에서 바로 남기게 하면 된다. 저장된 보기는 만들지 않고 주소의 거르기로 대신한다.

## 2. 처리할 일을 한 곳에 — Linear Triage·Intercom·채널톡

- Linear Triage는 팀 밖에서 들어온 일을 한 곳에 모으고, 한 건마다 수락·거절·중복·보류 중 하나로 처리하면 큐에서 빠진다.
  [Linear Docs: Triage](https://linear.app/docs/triage)
- Intercom의 기본 보기는 전체·담당 없음·내 것이고, 직접 만든 보기는 저장된 거르기다.
  [Intercom: Custom views](https://www.intercom.com/help/en/articles/6588834-organize-your-inbox-with-custom-views-and-folders)
- 채널톡 수신함은 왼쪽에 전체·내 상담·안 읽음·담당자 없음 수를 두고, 보류는 정한 날에 저절로 다시 올라온다.
  [채널톡 도움말: 수신함](https://docs.channel.io/help/ko/articles/%EC%88%98%EC%8B%A0%ED%95%A8-c2d439c6)

**시사점**: 운영자가 아침에 여는 첫 화면은 "할 일" 한 목록이 낫다. 다만 우리에게는 사람이 넣는 일이 거의 없고 거의 다 **사실에서 생기는 일**(새 고객, 만료 7일 전, 지역 미정)이다.
그래서 큐 표를 따로 두지 않고, 사실이 바뀌면 저절로 빠지게 읽을 때 만든다. 담당 배정·순번은 운영자가 한두 명이라 두지 않는다.

## 3. 내부 도구 모범 사례 — 감사 기록·위험 조작

- 운영 일은 찾기·보기·하기·추적하기 넷이고, 밀리는 것은 "보기"와 "추적하기"다. 홈은 차트보다 검색과 최근 기록이 먼저다.
  [Kraftbase: Admin panel design](https://www.kraftbase.com/blog/admin-panel-design)
- 위험한 조작은 대상을 구체적으로 적은 확인 글을 쓰고, 가장 위험한 것만 이름을 쳐서 확인한다. 되돌릴 수 있는 것은 확인 없이 한다.
  [Airform: How to design an internal admin tool](https://airform.design/blog/how-to-design-an-internal-admin-tool)
- 감사 기록은 추가만 하고, 레코드 화면 안에 줄로 보여야 실제로 읽힌다.
  [Kehem: Building custom admin systems](https://kehem.com/blog/internal-tools-development-building-custom-admin-systems-that-scale),
  [Retool: Audit logs](https://docs.retool.com/org-users/guides/monitoring/audit-logs)
- 이 글들은 벤더·에이전시 블로그라 편향이 있을 수 있다.

**시사점**: 우리 이용권·연결 계정은 소유 표가 이미 추가 전용 이력과 처리자·사유를 남긴다(ADR 0089). 범용 감사 표(before/after JSON)를 하나 더 두면
같은 사실의 원천이 둘이 된다(AGENTS 1). 이력이 없는 넣을 지역·사업장 빼기는 소유 표에 이력을 더하고, 고객 화면의 기록 줄은 각 표의 이력을 읽을 때 합친다.
확인 창은 지금처럼 해지 하나만 둔다.

## 4. 계좌이체 입금 확인

- 가상계좌는 입금 때 웹훅이 오고 주문 금액과 입금액이 같아야 한다. 일부 은행은 입금 통보 뒤 취소 통보가 올 수 있다.
  [토스페이먼츠: 가상계좌](https://docs.tosspayments.com/resources/glossary/virtual-account)
- 가상계좌는 PG가 받아 나중에 정산하므로, 고객이 우리 계좌로 직접 보내는 무통장 입금과 다르다. [포트원: 가상계좌](https://help.portone.io/content/vbank-service-detail)
- 손 대조를 줄이는 길은 계좌 조회 API다. 팝빌 계좌조회는 빠른조회 계좌의 입출금을 읽기만 하고 과거 3개월까지 준다. 거래에 입금액과 입금자명 칸이 있다.
  [팝빌 계좌조회 FAQ](https://developers.popbill.com/guide/easyfinbank/faq/checklist), [바로빌 입출금 조회](https://dev.lp.barobill.co.kr/products/bank-account.html)
- 자동 대조는 입금자명·금액이 정확히 같아야 하고, 같은 이름·금액이 둘이면 자동 확인이 안 된다. [식스샵: 입금 자동 확인](https://help.pro.sixshop.com/orders/passbook)
- 세금계산서는 공급시기에 발급하고 월합계는 다음 달 10일까지다. 우리는 공급자라 정발행이다.
  [국세청](https://nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=12363&nttSn=1330704), [팝빌: 발행 유형](https://developers.popbill.com/guide/taxinvoice/introduction/issue-type)

**시사점**: 시범 규모에서는 운영자가 통장을 보고 이용권을 발급하는 지금 방식(사유 `입금`·입금자)이 곧 입금 확인이다. 금액·가상계좌·계좌 조회·세금계산서는
요금이 정해져야 의미가 있으므로 #559가 정한다. 어드민은 그 결과가 들어올 자리만 남긴다.

## 5. 영업 단계 — 경량 CRM

- HubSpot 무료판은 연락처와 거래 단계를 준다. 단계는 이름보다 "무엇이 참이어야 다음 단계인가"가 중요하다고 한다.
  [HubSpot: Set up pipelines](https://knowledge.hubspot.com/object-settings/set-up-and-customize-pipelines),
  [HubSpot: Design your sales process](https://blog.hubspot.com/customers/how-to-design-your-sales-process-in-hubspot-crm)
- 표준 단계와 몇 칸이면 사서 쓰고, 우리 고유 레코드·관계가 필요할 때만 만들라는 글이 있다. 앱 빌더 벤더의 글이라 편향이 있다.
  [Jet Admin: Best CRM for startups](https://www.jetadmin.io/blog/best-crm-for-startups)

**시사점**: 우리 영업 대상은 eaT 투찰 기록에서 나온 업체(`SupplierParty`)이고, 고객이 되면 사업자번호로 계정과 이어진다. 외부 CRM은 이 연결을 못 하고 두 번 적게 만든다.
단계는 사실로 셀 수 있는 것(고객·시범은 이용권에서 읽음)을 저장하지 않고, 사람이 아는 것(연락함·안 함·다시 연락할 날)만 남긴다.

## 6. 가입 신청 승인 — 대기 명단

- WorkOS는 항목마다 승인·거절하고, 거절은 알리지 않으며 나중에 승인할 수 있다. [WorkOS: Waitlist](https://workos.com/docs/authkit/waitlist)
- Superhuman은 대기 요청을 골라 한꺼번에 수락·거절한다. Discourse는 승인 대기가 쌓이면 운영진에게 알림을 보낸다.
  [Superhuman](https://help.superhuman.com/hc/en-us/articles/47178094964493-Let-new-members-discover-and-join-your-organization-s-account),
  [Discourse](https://meta.discourse.org/t/configuring-and-managing-the-sign-up-flow-with-user-approval/112128)

**시사점**: 우리는 이용권 발급이 곧 승인이다(ADR 0089, ui-words "가입 승인은 따로 없다"). 따로 신청 상태를 두면 `승인 대기` 같은 없는 말과 두 번째 상태 원천이 생긴다.
새 고객 한 건을 열면 같은 번호·같은 지역 고객이 함께 보이는 것으로 승인 판단 재료는 충분하다.

## 7. 화면 짜임 참고(Screenrove)

Screenrove 카탈로그에서 inbox·detail 꼴을 찾아봤지만 국내 B2B 운영 화면은 없었다. Twist·Plane의 Inbox(2026-10 캡처)는 왼쪽 묶음·가운데 목록·오른쪽 상세 세 칸이었고,
우리는 운영자 화면이 이미 왼쪽 메뉴 + 본문 두 칸(admin-area §4)이라 짜임만 맞춘다. 겉모양은 #240 토큰을 쓴다.
