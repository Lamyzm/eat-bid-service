"""모듈 책임: 감시(check-expectations)가 코드에 적어 둔 클러스터 사실 — 읽기 권한, 정시 수집 schedule, cron 이름,
서버·웹 주소 — 이 운영 manifest와 어긋나지 않는지 고정한다."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from conftest import ManifestSet
from eatbid.monitoring.cluster_explanations import CRON_IMPACTS
from eatbid.monitoring.expectations import EXPECTATIONS, REPLAY_DEADLINE
from eatbid.monitoring.report_schedule import (
    POLL_OPEN_EVERY_MINUTES,
    POLL_OPEN_SCHEDULE,
    WATCH_SCHEDULE,
)
from eatbid.monitoring.status_cluster import (
    DATABASE_VOLUME,
    NAMESPACE,
    WORKLOADS,
)

MONITORING_SUBJECT = {
    "kind": "ServiceAccount",
    "name": "eatbid-dataplane",
    "namespace": "eatbid",
}


def _name(document: Mapping[str, Any]) -> str:
    return str(document["metadata"]["name"])


def _monitoring_roles(manifests: ManifestSet) -> list[Mapping[str, Any]]:
    return [
        role
        for kind in ("Role", "ClusterRole")
        for role in manifests.of_kind(kind)
        if _name(role).startswith("eatbid-monitoring-")
    ]


def test_감시_권한은_읽기_동사만_갖고_Secret을_읽지_않는다(
    manifests: ManifestSet,
) -> None:
    """왜: 감시는 사람에게 말할 뿐 고치지 않는다. 쓰기 동사가 생기면 언젠가 자동 복구가 여기에 들어오고, Secret을
    읽으면 감시 파드 하나가 모든 비밀을 쥔다(monitoring-rbac.yaml)."""
    roles = _monitoring_roles(manifests)
    assert roles, "감시 Role이 렌더에 없다"
    for role in roles:
        for rule in role["rules"]:
            assert set(rule["verbs"]) <= {"get", "list"}, (_name(role), rule)
            assert "secrets" not in rule["resources"], (_name(role), rule)
            assert "*" not in rule["resources"], (_name(role), rule)


def test_상태_보고가_읽는_작업_객체를_eatbid_namespace_안에서만_읽을_수_있다(
    manifests: ManifestSet,
) -> None:
    """왜: 권한이 빠지면 보고의 백엔드·웹·DB 구획이 매번 "확인 못 함"이 되고, 그것은 오류가 아니라 조용한 공백이다.
    넓히더라도 ClusterRole이 아니라 namespace 안 Role이어야 한다(EAT-299)."""
    role = manifests.named("Role", "eatbid-monitoring-read-workloads")
    assert role["metadata"]["namespace"] == NAMESPACE
    granted = {
        (group, resource)
        for rule in role["rules"]
        for group in rule["apiGroups"]
        for resource in rule["resources"]
    }
    assert granted == {
        ("apps", "deployments"),
        ("", "pods"),
        ("", "persistentvolumeclaims"),
    }
    binding = manifests.named("RoleBinding", "eatbid-monitoring-read-workloads")
    assert binding["roleRef"]["name"] == "eatbid-monitoring-read-workloads"
    assert binding["subjects"] == [MONITORING_SUBJECT]


def test_정시_수집_계획_수는_manifest의_schedule과_같은_규칙으로_센다(
    manifests: ManifestSet,
) -> None:
    """왜: 건너뛴 예약 수는 "계획 − 실행"이다. 주기를 바꾼 커밋이 이 상수를 놓치면 보고가 매일 틀린 수를 말한다."""
    poll_open = manifests.named("CronWorkflow", "eatbid-poll-open")
    assert poll_open["spec"]["schedules"] == [POLL_OPEN_SCHEDULE]
    assert poll_open["spec"]["timezone"] == "Asia/Seoul"
    # 계획 수는 요일과 시각을 가리지 않고 센다. 예약이 다시 좁아지면 이 줄이 먼저 깨진다(ADR 0133).
    assert POLL_OPEN_SCHEDULE == f"*/{POLL_OPEN_EVERY_MINUTES} * * * *"


def test_감시_줄_계획_수는_manifest의_schedule과_같은_규칙으로_센다(
    manifests: ManifestSet,
) -> None:
    """왜: 보고의 "줄 없음"은 "계획 − 기록"이다. 감시 주기를 바꾼 커밋이 상수를 놓치면 매 보고가 빈 회차를 지어낸다."""
    watch = manifests.named("CronWorkflow", "eatbid-watch")
    assert watch["spec"]["schedules"] == [WATCH_SCHEDULE]
    assert WATCH_SCHEDULE.split()[0] == "1-59/2"


def test_감시_줄_경보_기대는_운영에서_감시_예약이_켜진_뒤에만_있다(prod_manifests: ManifestSet) -> None:
    """왜: 감시 줄은 `suspend: true`로 들이고, 첫 켜기는 suspend를 푸는 커밋 하나다(ADR 0115 결정 3, #636). 꺼진 동안
    `watch-tick-gap` 같은 기대가 평가되면 회차가 없다는 이유로 25분마다 긴급 경보가 난다. 감시 기대를 더하는 커밋(#638)은
    운영 manifest의 suspend를 함께 풀거나, 이 검사를 suspend 상태를 읽어 평가를 건너뛰는 꼴로 바꿔야 한다."""
    watch = prod_manifests.named("CronWorkflow", "eatbid-watch")
    if watch["spec"]["suspend"] is False:
        return
    assert [item.key for item in EXPECTATIONS if item.key.startswith("watch-")] == []


def test_학습_맞춤_값_지연_기대의_회차_시각은_값_예약과_같다(
    manifests: ManifestSet,
) -> None:
    """왜: 기대는 "가장 최근에 지난 회차"를 질의 안의 시각 목록으로 센다. 예약 시각만 옮기면 기대가 없는 회차를
    기다리며 매일 울리거나, 실제 회차의 실패를 못 본다. 여유 2시간은 그 workflow의 실행 상한과 같다."""
    cron = manifests.named("CronWorkflow", "eatbid-learned-pick-values")
    assert cron["spec"]["timezone"] == "Asia/Seoul"
    # 매시 :54 회차는 실사용자 인계 전 한시 조치다(#633, ADR 0115 결정 ③). 저녁 회차가 그대로 돌므로 기대는 저녁
    # 회차만 본다 — :54 회차가 실패해도 다음 저녁 회차가 같은 입력을 다시 보고, 그 회차가 놓치면 기대가 연다.
    # 저녁 회차를 걷는 #645가 이 기대의 기준도 함께 옮긴다.
    evening = [item for item in cron["spec"]["schedules"] if item != "54 7-22 * * *"]
    ((schedule,),) = [evening]
    minute, hours, day, month, weekday = schedule.split()
    assert (day, month, weekday) == ("*", "*", "*")
    expected = [f"{int(hour)} hours {int(minute)} minutes" for hour in hours.split(",")]
    lag = next(item for item in EXPECTATIONS if item.key == "learned-pick-value-lag")
    assert lag.parameters["slot_times"] == expected
    assert lag.parameters["grace"] == "2 hours"
    assert cron["spec"]["workflowSpec"]["activeDeadlineSeconds"] == 2 * 60 * 60


def test_마감_임박_값_없음_기대의_회차_시각은_값_예약_전체와_같다(
    manifests: ManifestSet,
) -> None:
    """왜: 이 기대는 직전 정규 회차가 다뤘어야 하는 공고만 센다. 예약에서 시각을 빼고 기대에 남기면 돌지 않은 회차를 기다려
    값이 없는 것이 정상인 공고를 알린다. 밤에 올라온 공고가 그 경우다(#1535)."""
    cron = manifests.named("CronWorkflow", "eatbid-learned-pick-values")
    assert cron["spec"]["timezone"] == "Asia/Seoul"
    scheduled = set()
    for schedule in cron["spec"]["schedules"]:
        minute, hours, day, month, weekday = schedule.split()
        assert (day, month, weekday) == ("*", "*", "*")
        for part in hours.split(","):
            first, _, last = part.partition("-")
            scheduled |= {
                f"{hour} hours {int(minute)} minutes"
                for hour in range(int(first), int(last or first) + 1)
            }
    pending = next(item for item in EXPECTATIONS if item.key == "value-pending-near-deadline")
    assert set(pending.parameters["slot_times"]) == scheduled
    assert pending.severity == "normal"


def test_학습_맞춤_값_지연_기대가_믿는_replay_실행_상한은_replay_예약의_상한과_같다(
    manifests: ManifestSet,
) -> None:
    """왜: replay 발행 시각은 시작 시각이라, 기대는 상한보다 앞선 replay만 "회차 때 보였다"고 본다(#388). replay 상한을
    늘리고 이 값을 두면 커밋 전 replay를 다시 기대해 거짓 경보가 돌아온다."""
    cron = manifests.named("CronWorkflow", "eatbid-replay-advance")
    hours = cron["spec"]["workflowSpec"]["activeDeadlineSeconds"] / 3600
    assert REPLAY_DEADLINE == f"{hours:g} hours"
    lag = next(item for item in EXPECTATIONS if item.key == "learned-pick-value-lag")
    assert lag.parameters["replay_deadline"] == REPLAY_DEADLINE


def test_그달_모형_없음_기대의_마감은_학습_예약과_실행_상한_뒤다(
    manifests: ManifestSet,
) -> None:
    """왜: 기대는 "그달 3일 03:10 학습 + 실행 상한" 뒤에야 모형을 기다릴 수 있다. 예약을 옮기거나 상한을 늘리고 기대 마감을
    두면 아직 도는 학습을 실패로 읽어 울린다(ADR 0076 결정 4, #284)."""
    cron = manifests.named("CronWorkflow", "eatbid-learned-pick-train")
    assert cron["spec"]["timezone"] == "Asia/Seoul"
    ((schedule,),) = [cron["spec"]["schedules"]]
    minute, hour, day, month, weekday = schedule.split()
    assert (month, weekday) == ("*", "*")
    started_hours = (int(day) - 1) * 24 + int(hour) + int(minute) / 60
    deadline_hours = cron["spec"]["workflowSpec"]["activeDeadlineSeconds"] / 3600
    missing = next(item for item in EXPECTATIONS if item.key == "learned-pick-model-missing")
    days, _, hours, _ = str(missing.parameters["due"]).split()
    due_hours = int(days) * 24 + int(hours)
    assert started_hours + deadline_hours <= due_hours


def test_모든_CronWorkflow는_실패했을_때_사람에게_할_영향_문장을_갖는다(
    manifests: ManifestSet,
) -> None:
    """왜: 새 cron을 더하고 문장을 빠뜨리면 그 cron의 실패 알림이 "영향: 확인 못 함"으로 나간다."""
    names = {_name(cron) for cron in manifests.of_kind("CronWorkflow")}
    assert names <= set(CRON_IMPACTS), sorted(names - set(CRON_IMPACTS))


def test_상태_보고가_묻는_서버_웹_주소는_Service와_readinessProbe_경로와_같다(
    manifests: ManifestSet,
) -> None:
    """왜: 주소나 경로가 어긋나면 보고가 매번 "응답 없음"을 말하고, 사람은 곧 그 줄을 무시하게 된다."""
    for name, url in WORKLOADS:
        service = manifests.named("Service", name)
        assert service["metadata"]["namespace"] == NAMESPACE
        assert [port["port"] for port in service["spec"]["ports"]] == [80]
        deployment = manifests.named("Deployment", name)
        container = deployment["spec"]["template"]["spec"]["containers"][0]
        path = container["readinessProbe"]["httpGet"]["path"]
        assert url == f"http://{name}.{NAMESPACE}.svc{path}"


def test_DB_볼륨_이름은_postgres가_쓰는_PVC와_같다(manifests: ManifestSet) -> None:
    claim = manifests.named("PersistentVolumeClaim", DATABASE_VOLUME)
    assert claim["metadata"]["namespace"] == NAMESPACE


def _env(container: Mapping[str, Any], name: str) -> str | None:
    for item in container.get("env", ()):
        if item.get("name") == name:
            return item.get("value")
    return None


def test_운영_알림_링크_주소는_그_환경_서버의_공개_주소와_같다(
    prod_manifests: ManifestSet, dev_manifests: ManifestSet
) -> None:
    """왜: 링크가 다른 환경을 가리키면 운영자가 텔레그램에서 연 고객 화면이 엉뚱한 DB의 고객이다. 그 사고는 화면이 열리니 조용하다
    (ADR 0089 결정 10)."""
    checked = 0
    for manifest_set in (prod_manifests, dev_manifests):
        crons = [
            cron
            for cron in manifest_set.of_kind("CronWorkflow")
            # dev는 감시를 멈춘다(infra/envs/dev). 멈춘 감시는 아무 링크도 보내지 않는다.
            if _name(cron) == "eatbid-expectation-check"
            and not cron["spec"].get("suspend", False)
        ]
        if not crons:
            continue
        server = manifest_set.named("Deployment", "server")
        server_url = _env(
            server["spec"]["template"]["spec"]["containers"][0], "BETTER_AUTH_URL"
        )
        container = crons[0]["spec"]["workflowSpec"]["templates"][0]["container"]
        assert _env(container, "EATBID_PUBLIC_WEB_ORIGIN") == server_url
        checked += 1
    assert checked, "돌아가는 감시가 한 환경에도 없다 — 이 검사가 무엇도 지키지 못한다"
