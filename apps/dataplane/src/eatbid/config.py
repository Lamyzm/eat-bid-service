"""모듈 책임: dataplane production 설정을 bounded 값으로 검증하고 비밀 표현을 차단한다."""

from __future__ import annotations

from urllib.parse import urlsplit

from pydantic import AnyHttpUrl, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from eatbid.core.postgres_projection_progress import (
    DEFAULT_PUBLICATION_PROJECTION_BATCH_SIZE,
)
from eatbid.source.policy import (
    RETRY_BACKOFF_MULTIPLIER,
    RETRY_INITIAL_BACKOFF,
    RETRY_MAX_ATTEMPTS,
    RETRY_MAX_TOTAL_BACKOFF,
    SOURCE_CONNECT_TIMEOUT,
    SOURCE_POOL_TIMEOUT,
    SOURCE_READ_TIMEOUT,
    SOURCE_WRITE_TIMEOUT,
    whole_seconds,
)


class ApplicationSettings(BaseSettings):
    model_config = SettingsConfigDict(
        frozen=True,
        extra="ignore",
        hide_input_in_errors=True,
        populate_by_name=True,
    )

    database_url: SecretStr = Field(validation_alias="DATABASE_URL", repr=False)
    r2_endpoint_url: AnyHttpUrl = Field(validation_alias="R2_ENDPOINT_URL", repr=False)
    r2_bucket: str = Field(
        validation_alias="R2_BUCKET",
        min_length=3,
        max_length=63,
        pattern=r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])$",
    )
    r2_access_key_id: SecretStr = Field(
        validation_alias="R2_ACCESS_KEY_ID", min_length=1, repr=False
    )
    r2_secret_access_key: SecretStr = Field(
        validation_alias="R2_SECRET_ACCESS_KEY", min_length=1, repr=False
    )
    # 왜 둘 다 선택인가: 무효화는 발행이 끝난 뒤의 알림이고, 설정이 없으면 조용히 건너뛴다.
    # 필수로 만들면 web을 아직 세우지 않은 환경에서 수집 자체가 기동하지 못한다(ADR 0036-3).
    # 클러스터 내부 Service URL이라 터널·Ingress를 지나지 않는다.
    web_internal_url: AnyHttpUrl | None = Field(
        None, validation_alias="EATBID_WEB_INTERNAL_URL"
    )
    cache_revalidate_token: SecretStr | None = Field(
        None, validation_alias="EATBID_CACHE_REVALIDATE_TOKEN", repr=False
    )
    source_connect_timeout_seconds: int = Field(
        whole_seconds(SOURCE_CONNECT_TIMEOUT),
        validation_alias="SOURCE_CONNECT_TIMEOUT_SECONDS",
        ge=1,
        le=300,
    )
    source_read_timeout_seconds: int = Field(
        whole_seconds(SOURCE_READ_TIMEOUT),
        validation_alias="SOURCE_READ_TIMEOUT_SECONDS",
        ge=1,
        le=300,
    )
    source_write_timeout_seconds: int = Field(
        whole_seconds(SOURCE_WRITE_TIMEOUT),
        validation_alias="SOURCE_WRITE_TIMEOUT_SECONDS",
        ge=1,
        le=300,
    )
    source_pool_timeout_seconds: int = Field(
        whole_seconds(SOURCE_POOL_TIMEOUT),
        validation_alias="SOURCE_POOL_TIMEOUT_SECONDS",
        ge=1,
        le=300,
    )
    source_page_budget: int = Field(
        100, validation_alias="SOURCE_PAGE_BUDGET", ge=1, le=10_000
    )
    # 발행 하나를 core에 반영할 때 거래 하나가 커밋하는 공고 회차 수(ADR 0084 결정 1). 0은 발행 하나를 거래 하나로
    # 반영하는 옛 동작이며 되돌리기 스위치다. 기본값의 근거는 `postgres_projection_progress`에 있다.
    publication_projection_batch_size: int = Field(
        DEFAULT_PUBLICATION_PROJECTION_BATCH_SIZE,
        validation_alias="PUBLICATION_PROJECTION_BATCH_SIZE",
        ge=0,
        le=100_000,
    )
    # 왜: 재시도 상한은 manifest가 아니라 설정이 소유한다. 한 pod가 소스를 붙잡는 시간이 늘어나면
    # source semaphore 뒤의 다른 실행이 밀리므로 횟수와 총 대기 시간을 함께 bounded로 둔다.
    # 기본값과 그 근거(EAT-122)는 `eatbid.source.policy`가 소유한다. 여기서는 운영 덮어쓰기의 범위만 정한다.
    source_retry_max_attempts: int = Field(
        RETRY_MAX_ATTEMPTS, validation_alias="SOURCE_RETRY_MAX_ATTEMPTS", ge=1, le=10
    )
    source_retry_initial_backoff_seconds: int = Field(
        whole_seconds(RETRY_INITIAL_BACKOFF),
        validation_alias="SOURCE_RETRY_INITIAL_BACKOFF_SECONDS",
        ge=0,
        le=60,
    )
    source_retry_backoff_multiplier: int = Field(
        RETRY_BACKOFF_MULTIPLIER,
        validation_alias="SOURCE_RETRY_BACKOFF_MULTIPLIER",
        ge=1,
        le=10,
    )
    source_retry_max_total_backoff_seconds: int = Field(
        whole_seconds(RETRY_MAX_TOTAL_BACKOFF),
        validation_alias="SOURCE_RETRY_MAX_TOTAL_BACKOFF_SECONDS",
        ge=0,
        le=600,
    )
    # 감시(check-expectations)만 쓰는 값이다. 왜 선택인가: 수집 pod는 이 값 없이 떠야 한다. 필수로
    # 만들면 알림 설정이 빠진 환경에서 수집 자체가 기동하지 못한다(cache 무효화와 같은 이유, ADR 0036-3).
    # 알림 대상이 없으면 감시 명령이 그 사실을 밝히고 실패한다. 조용히 건너뛰면 알림이 안 가는 상태가
    # 정상으로 보인다.
    environment_name: str = Field(
        "unknown", validation_alias="EATBID_ENVIRONMENT", min_length=1, max_length=32
    )
    telegram_bot_token: SecretStr | None = Field(
        None, validation_alias="TELEGRAM_BOT_TOKEN", repr=False
    )
    telegram_chat_id: str | None = Field(None, validation_alias="TELEGRAM_CHAT_ID")
    # `owner/repo`. 비어 있으면 CI·발행 기대를 아예 평가하지 않는다. 배포 파이프라인을 보는 눈은 prod
    # 클러스터 하나면 충분하고, dev까지 같은 저장소를 보면 같은 사고를 두 번 알린다.
    github_repository: str | None = Field(
        None, validation_alias="EATBID_GITHUB_REPOSITORY"
    )
    # 클러스터 밖 dead man's switch의 핑 URL. 경로에 토큰이 들어 있어 사실상 쓰기 자격이므로 SecretStr이다.
    # 선택인 이유는 텔레그램과 같다 — 수집 파드는 이 값 없이 떠야 한다. 감시 회차가 끝까지 끝난 뒤에만
    # 친다(monitoring/heartbeat.py).
    heartbeat_url: SecretStr | None = Field(
        None, validation_alias="EATBID_HEARTBEAT_URL", repr=False
    )
    # 감시 줄(ADR 0115 결정 3) 바깥 heartbeat다. 정시 감시와 문턱이 달라(25분) 다른 check다. 감시 회차가 실패 없이 끝난 뒤에만
    # 친다 — 평가기와 무관하게 먼저 알리려는 것이다(ADR 0115 결정 9).
    watch_heartbeat_url: SecretStr | None = Field(
        None, validation_alias="EATBID_WATCH_HEARTBEAT_URL", repr=False
    )

    # 운영 알림(새 고객·아침 한 통)의 링크가 가리키는 공개 web 주소다(ADR 0089 결정 10). 감시만 쓰며, 비어 있으면 링크 줄 없이 보낸다 — 링크가
    # 없다고 알림을 막으면 새 고객을 모르는 쪽이 더 나쁘다.
    public_web_origin: AnyHttpUrl | None = Field(
        None, validation_alias="EATBID_PUBLIC_WEB_ORIGIN"
    )

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: SecretStr) -> SecretStr:
        try:
            parsed = urlsplit(value.get_secret_value())
        except ValueError:
            raise ValueError("DATABASE_URL must be a PostgreSQL DSN") from None
        if (
            parsed.scheme not in {"postgresql", "postgres"}
            or parsed.hostname is None
            or not parsed.path.strip("/")
        ):
            raise ValueError("DATABASE_URL must be a PostgreSQL DSN")
        return value
