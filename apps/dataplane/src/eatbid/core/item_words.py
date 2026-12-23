"""모듈 책임: eaT 글에서 품목을 읽는 낱말 표 한 벌과 그 버전을 소유한다. 읽는 순서와 셈은 갖지 않는다.

표를 고치면 `ITEM_WORDS_VERSION`을 함께 올린다. 같은 버전 이름이 두 뜻을 가지면 화면의 품목이 어느 표로 읽은
것인지 되짚을 수 없다(AGENTS 7). 버전과 표의 짝은 `tests/unit/test_item_words.py`의 지문이 지킨다.

낱말을 고른 근거는 2023-09~2026-09 개찰 원문 238,308건 가운데 폴더 6개마다 하나(39,923건)이고, 정확도는 표를 만들 때
보지 않은 나머지 198,385건에서 쟀다(ADR 0135). 표본을 다시 재는 명령은 `scripts/measure_item_reading.py`다.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final, Literal

ITEM_WORDS_VERSION: Final = "item-words-1"

type Certainty = Literal["named", "possible"]
"""`named`는 글이 그 품목을 말했다는 뜻이고 `possible`은 묶음 이름이라 섞일 수 있다는 뜻이다."""


@dataclass(frozen=True, slots=True)
class WordClaim:
    """낱말 하나가 가리키는 품목 원자 하나다."""

    atom: str
    certainty: Certainty


def _words(text: str) -> tuple[str, ...]:
    """빈칸으로 적은 낱말 목록이다. 낱말을 하나씩 따옴표로 감싸면 표가 길어져 눈으로 검토하기 어렵다."""
    return tuple(text.split())


def _named(atom: str, words: str) -> dict[str, tuple[WordClaim, ...]]:
    return {word: (WordClaim(atom, "named"),) for word in _words(words)}


def _possible(atom: str, words: str) -> dict[str, tuple[WordClaim, ...]]:
    return {word: (WordClaim(atom, "possible"),) for word in _words(words)}


# `축산물`이라고만 적은 공고의 99%가 육류를 포함하고 41~50%가 가금류도 포함한다. `육류`라고만 적은 제목도 33%가
# 가금류를 포함하며 경남에서는 63%다. 가금류를 빼면 닭·오리를 파는 업체의 목록에서 그 공고가 사라지므로 "섞일 수
# 있음"으로 남긴다(ADR 0135 결정 4). `돼지고기`처럼 고기 이름을 댄 낱말은 육류만이다.
_LIVESTOCK: Final = (WordClaim("육류", "named"), WordClaim("가금류", "possible"))

LIVESTOCK_GROUP_WORDS: Final = frozenset(_words("축산물 축산품 축산 측산물 측산품 축 육류 식육 정육 육"))
"""괄호 안에 적힌 구체적인 품목으로 좁혀 읽는 묶음 낱말이다(`축산물(닭,오리)`는 가금류만이다)."""

ITEM_WORDS: Final[dict[str, tuple[WordClaim, ...]]] = {
    **_named("가공식품", "공산품 공산물 공산 공상품 가공식품 가공품 떡류 떡 빵류 빵 냉동식품 육가공품 수산가공품 농산가공품 양념류 과자류 음료류 빙과류 장류 두유"),
    **_named("육류", "돼지고기 쇠고기 소고기 한우 돈육 우육 돼지 소돼지 수육"),
    **_named("가금류", "가금류 가금 계육류 게육류 계육 육계 닭고기 오리고기 양계류 닭 오리"),
    **_named("수산물", "수산물 수산품 수산 생선 어류 어패류 패류 건어물 해조류 멸치"),
    **_named("농산물", "농산물 농산품 농산 채소 야채 청과 과일 농작물"),
    **_named("김치류", "김치류 김치"),
    **_named("곡류", "곡류 곡물 통곡물 양곡 미곡 일반미 백미 현미 찹쌀 쌀"),
    **_named("우유류", "우유류 우유 유제품 시유"),
    # `농수공잡곡`에 곡류가 실제로 들어 있던 공고는 59~66%다. `잡곡`이 밥쌀 옆의 소량 품목을 뜻할 때가 많다.
    **_possible("곡류", "잡곡 잡곡류"),
    # 알은 eaT에서 가금류로 적히는 일이 많지만(82~94%) 육류나 농산물로 적은 공고도 있다.
    **_possible("가금류", "난류 알류 달걀 계란"),
    **{word: _LIVESTOCK for word in LIVESTOCK_GROUP_WORDS if len(word) > 1},
}

ITEM_LETTERS: Final[dict[str, tuple[WordClaim, ...]]] = {
    **_named("농산물", "농"),
    **_named("수산물", "수"),
    **_named("가공식품", "공"),
    **_named("육류", "소"),
    **_named("김치류", "김"),
    **_named("곡류", "곡"),
    **_possible("곡류", "잡"),
    "축": _LIVESTOCK,
    "육": _LIVESTOCK,
}
"""`농수공잡곡`처럼 줄여 쓴 글자다. 다른 품목과 함께 적혔을 때만 읽는다(`12일(수)`의 `수`는 수요일이다)."""

STANDALONE_ONLY_LETTERS: Final = frozenset({"소"})
"""낱말 안에서는 줄임 글자로 읽지 않는 글자다. `소액`·`소수`의 `소`를 쇠고기로 읽지 않기 위해서다."""

ITEMLESS_WORDS: Final = frozenset(
    _words(
    "부식 식재료 색재료 식자재 식품 급식품 급식물품 물품 품목 종합 전체 전품목 총식품 전식품 식잡류 간식 특식 특별식 후식 "
    "재료 기타 과세품 면세품 육수"
    )
)
"""먹을거리를 말하지만 어느 품목인지는 말하지 않는 낱말이다. 읽지 못한 이유를 낱말 부족과 구분하는 데 쓴다."""

NEUTRAL_WORDS: Final = frozenset(
    _words(
    "류 군 품 등 용 외 건 및 육군 공군 해군 공용 상온 양념 학년도 년도 차 인이상 제한입찰 방과후 과정 와 과 의 를 을 에 월 월분 년 일 일부 일반 우수 지역 지역산 전남산 친환경 무항생제 저탄소 "
    "냉동 냉장 신선 국내산 신토불이 특산물 통합 포함 또는 업체 업체군 납품 납품업체 공급 공급업체 입찰 구입 구매 구매를 "
    "구입을 단가 계약 종합계약 공동 공동구매 견적 견적제출 견적서 전자견적 제출 요청 안내 공고 공고서 공고문 재공고 재입찰 "
    "긴급 소액 소액수의 수의 수의계약 수의견적 전자 전자입찰 급식 급식용 학교급식 학교급식용 학생급식 유치원급식 무상 무상급식 "
    "조식 중식 석식 중석식 조식용 중식용 석식용 간식용 기숙사 병사식당 가정배달 학기 학기분 분기 방학 기간 연간 상반기 하반기 "
    "인증 마크 지원 지원금 지원비 특식비 사업 교육청 도교육청 공공 전용 위한 관련 건명 선정 물 원료 제품 가공 일체 "
    "제외 제외한"
    )
)
"""품목 낱말에 붙어 다니지만 품목을 바꾸지 않는 낱말이다. 붙여 쓴 글(`급식용축산물구입`)을 빈틈없이 덮는 데 쓴다."""

EXCLUSION_WORDS: Final = frozenset({"제외", "제외한"})
"""앞에 적힌 품목을 빼라는 낱말이다."""

INSTITUTION_SUFFIXES: Final = tuple(
    sorted(
        _words(
        "초등학교 중학교 고등학교 여자중학교 학교 대학교 유치원 병설유치원 어린이집 분교 분교장 초등 교육원 연수원 진흥원 연구원 "
        "수련원 요양원 양로원 복지관 복지원 회관 센터 시장 협회 조합 농협 수협 축협 법인 병원 부대 사단 "
        "사관학교 교도소 재단 식당 초 중 고 유"
        ),
        key=lambda suffix: (-len(suffix), suffix),
    )
)
"""학교·기관 이름의 끝이다. 이 앞의 글자는 이름이라 품목으로 읽지 않는다(`수산초`, `공산초등학교`)."""

NAME_WORDS: Final = frozenset(_words("수산 공산 농산 축산 오리 수곡"))
"""학교 이름으로도 쓰이는 품목 낱말이다. 뒤에 `INSTITUTION_HEADS`가 띄어 오면 이름으로 본다(`공산 초등학교`)."""

INSTITUTION_HEADS: Final = frozenset(
    _words(
        "초등학교 중학교 고등학교 여자중학교 여자고등학교 초교 고교 대학교 유치원 병설유치원 초등학교병설유치원 어린이집 지역아동센터"
    )
)
"""`NAME_WORDS`와 띄어 써도 그 낱말을 이름으로 만드는 말이다. 한 글자(`중`)는 넣지 않는다.

원문 238,308건에서 품목 낱말 뒤에 띄어 쓴 `중`은 19건이고 모두 `공산 중,석식`이나 `농수축산물 중 …`이었다. 학교 이름은 없었다.
"""

LETTER_COMPANIONS: Final = frozenset(_words("일반 지역 친환경 우수 포함 등 류"))
"""줄임 글자 하나에 붙어도 줄임 글자로 읽게 두는 낱말이다(`일반농·공산품`의 `일반농`)."""
