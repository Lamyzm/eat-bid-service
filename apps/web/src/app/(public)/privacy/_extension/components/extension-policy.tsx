/**
 * @module 책임: eatbid 크롬 확장이 읽고 보내고 남기는 값을 방침의 한 절로 소유한다(크롬 웹 스토어 심사, ADR 0079 결정 6).
 *
 * 문장은 확장이 실제로 읽고 보내는 값과 한 줄씩 맞아야 한다(`apps/extension/README.md`의 #270·#272 절, ADR 0077). 확장이 읽거나
 * 보내는 값을 바꾸는 변경은 이 절과 `apps/extension/STORE.md`의 데이터 사용 공개를 같이 고친다.
 *
 * 시행일마다 다른 문장은 `_utils/policy-editions`에서 받는다. 여기 있는 문장을 고치면 이미 시행한 방침의 글도 바뀌므로, 바꿀 문장은 먼저
 * 그 목록으로 옮기고 새 방침에서 바꾼다.
 */
import type { PolicyEdition } from '@/app/(public)/privacy/_utils/policy-editions';
import { LegalList, LegalSection } from '@/shared/ui/legal-document';

export function ExtensionPolicy({ edition }: { readonly edition: PolicyEdition }) {
  return (
    <LegalSection id='privacy-extension' title='12. 크롬 확장'>
      <p>
        eatbid 크롬 확장 프로그램(이하 확장)은 eaT 공고 화면 옆 사이드 패널에 eatbid 값을 띄우고,
        사용자가 누를 때 eaT 입찰금액 칸에 그 값을 넣습니다. 확장이 다루는 값은 아래와 같습니다.
      </p>
      <div className='grid gap-6 pt-2'>
        <LegalSection level={3} id='privacy-read' title='확장이 eaT 화면에서 읽는 값'>
          <p>
            eaT가 공고 화면을 열 때 이미 불러 둔 값만 읽습니다. 값을 읽으려고 eaT에 요청을 더 보내지
            않습니다.
          </p>
          <LegalList>
            <li>공고번호와 차수</li>
            <li>eaT에 로그인한 업체의 이름과 사업자번호</li>
            <li>eaT가 알려 주는 넣을 수 있는지와 그 사유</li>
            <li>공고의 기초가격</li>
            <li>입찰금액 칸의 값과 그 옆 투찰률 표시</li>
            <li>그 업체가 eaT에 이미 넣은 입찰금액</li>
          </LegalList>
        </LegalSection>

        <LegalSection level={3} id='privacy-send' title='eatbid 서버로 보내는 값'>
          <LegalList>
            <li>
              eatbid 사이트 로그인 쿠키. 브라우저가 eatbid.net으로 가는 요청에 싣습니다. 확장은
              쿠키를 읽거나 따로 저장하지 않습니다.
            </li>
            <li>eatbid 값을 받을 때: 공고번호와 eatbid에 등록한 사업장의 번호</li>
            <li>
              eaT 화면을 읽은 뒤 한 번: 공고번호, eaT가 알려 준 넣을 수 있는지와 그 사유, eaT에 이미
              넣은 입찰금액(안 넣었으면 없음)
            </li>
            {edition.extensionSentValues.map((value) => (
              <li key={value}>{value}</li>
            ))}
          </LegalList>
        </LegalSection>

        <LegalSection level={3} id='privacy-not-send' title='보내지 않는 값'>
          <LegalList>
            <li>
              사업자번호와 업체 이름. 확장 안에서 eatbid에 등록한 사업장과 맞추는 데만 씁니다.
            </li>
            <li>eaT 응답 원문, 서명과 보증서 칸</li>
            <li>입찰금액 칸에 치고 있는, 아직 eaT에 내지 않은 값</li>
            <li>eaT 로그인 정보와 eaT 쿠키</li>
          </LegalList>
        </LegalSection>

        <LegalSection level={3} id='privacy-keep' title='eatbid 서버에 남는 값과 쓰는 곳'>
          <LegalList>
            <li>사이드 패널에 띄운 eatbid 값(사업장과 공고별)</li>
            <li>eaT에서 읽어 보낸 넣을 수 있는지, 그 사유, 넣은 입찰금액(사업장과 공고별)</li>
          </LegalList>
          <p>
            남은 값은 그 사업장이 넣은 금액과 eatbid 값을 견주는 사이트 화면과 eatbid 값을 고치는 데
            씁니다. 그 사업장을 등록한 계정과 eatbid 운영자만 봅니다. 팔거나 광고에 쓰지 않습니다.
          </p>
        </LegalSection>

        <LegalSection level={3} id='privacy-eat' title='eaT에서 하는 일'>
          <p>
            사용자가 사이드 패널의 금액 칸에 넣기를 누를 때만 eaT 입찰금액 칸 하나에 값을 넣습니다.
            입찰서를 내거나 서명하지 않고 eaT 저장 주소를 부르지 않습니다. 입찰서 제출과 서명은
            사용자가 eaT에서 합니다.
          </p>
          {edition.extensionOpenInEat.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </LegalSection>

        <LegalSection level={3} id='privacy-browser' title='브라우저에 남는 값'>
          <p>
            확장은 브라우저 저장소에 값을 두지 않습니다. 복사를 누르면 eatbid 값(원 금액)을
            클립보드에 넣습니다.
          </p>
        </LegalSection>

        <LegalSection level={3} id='privacy-permissions' title='확장이 쓰는 권한'>
          <LegalList>
            <li>사이드 패널: eaT 화면 옆에 패널을 엽니다.</li>
            <li>메뉴: 확장 단추의 오른쪽 클릭 메뉴에 연습 화면을 둡니다.</li>
            <li>eatbid.net 접근: 로그인한 계정으로 eatbid 값을 받고 위의 값을 남깁니다.</li>
            <li>{edition.extensionEatPermission}</li>
          </LegalList>
        </LegalSection>

        <LegalSection level={3} id='privacy-cws' title='크롬 웹 스토어 사용자 데이터 정책'>
          <p>
            확장이 받은 정보의 사용은 제한적 사용 요건을 포함한 크롬 웹 스토어 사용자 데이터 정책을
            따릅니다. 위에 적은 목적 밖으로 쓰거나 남에게 넘기지 않습니다.
          </p>
        </LegalSection>
      </div>
    </LegalSection>
  );
}
