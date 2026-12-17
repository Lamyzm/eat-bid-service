"""모듈 책임: 감시 줄(ADR 0115 결정 3, #636)의 운영 manifest — 예약·회차 파드·끝 처리·스위치 entrypoint — 가 CLI와 결정의 숫자에서
어긋나지 않는지 고정한다."""

from __future__ import annotations

from collections.abc import Mapping
from datetime import timedelta

from conftest import ManifestSet
from eatbid.cli import build_parser
from eatbid.ingest.postgres_watch import ABANDONED_AFTER
from eatbid.monitoring.stuck_locks import LINE_STUCK_GRACE
from test_workflow_contract import (
    SAMPLE_STAGE_ENV,
    SHELL_VARIABLE,
    _mapping,
    _render_shell_argv,
    _sequence,
    _spec,
    _templates,
)

WATCH_CRON = "eatbid-watch"


def _watch_spec(manifests: ManifestSet) -> Mapping[str, object]:
    return _mapping(_spec(manifests.named("CronWorkflow", WATCH_CRON))["workflowSpec"])


def test_감시_예약은_Forbid로_겹치지_않고_15분_상한과_끝_처리를_갖는다(manifests: ManifestSet) -> None:
    """왜: Forbid 줄에서 끝나지 않는 회차 하나는 그 뒤 회차를 모두 지운다. 상한이 끊고, 끝 처리가 열린 run을 닫는다."""
    spec = _spec(manifests.named("CronWorkflow", WATCH_CRON))
    assert spec["concurrencyPolicy"] == "Forbid"
    assert spec["startingDeadlineSeconds"] == 120
    workflow_spec = _watch_spec(manifests)
    assert workflow_spec["onExit"] == "watch-exit"
    assert workflow_spec["activeDeadlineSeconds"] == 900


def test_다음_회차의_정리_기준은_회차_상한보다_길다(manifests: ManifestSet) -> None:
    """왜: 정리 기준이 상한보다 짧으면 아직 도는 회차의 run을 다음 회차가 실패로 닫는다. 상한을 늘리면 기준도 함께 늘린다."""
    deadline = timedelta(seconds=int(str(_watch_spec(manifests)["activeDeadlineSeconds"])))
    assert ABANDONED_AFTER > deadline


def test_죽은_보유_풀기는_감시_예약_이름으로_3분_유예를_쓴다(manifests: ManifestSet) -> None:
    """왜: 유예는 cron 이름으로 고른다. 예약 이름이 바뀌고 표가 그대로면 감시 줄이 10분 유예로 돌아가 다섯 회차를 잃는다."""
    manifests.named("CronWorkflow", WATCH_CRON)
    assert LINE_STUCK_GRACE[WATCH_CRON] == timedelta(minutes=3)


def test_감시_회차는_전용_source_key_하나만_잡고_발행_mutex를_잡지_않는다(manifests: ManifestSet) -> None:
    templates = _templates(manifests.workflow_template("eatbid-dataplane"))
    synchronization = _mapping(templates["watch-pipeline"]["synchronization"])
    assert "mutexes" not in synchronization
    semaphores = [_mapping(item) for item in _sequence(synchronization["semaphores"])]
    assert semaphores == [
        {"configMapKeyRef": {"name": "eatbid-workflow-limits", "key": "eatbid-source-watch"}}
    ]


def test_감시_템플릿은_어떤_수집_DAG의_task도_아니다(manifests: ManifestSet) -> None:
    """왜: 감시 회차는 파드 하나가 정시 수집과 같은 명령을 잇는다. DAG가 이 템플릿을 부르면 같은 공고를 두 경로가 부른다."""
    templates = _templates(manifests.workflow_template("eatbid-dataplane"))
    for template in templates.values():
        dag = template.get("dag")
        if dag is None:
            continue
        called = {str(_mapping(task)["template"]) for task in _sequence(_mapping(dag)["tasks"])}
        assert called.isdisjoint({"watch-pipeline", "watch-close", "watch-pause"})


def test_감시_회차와_끝_처리의_argv는_CLI_parser를_통과한다(manifests: ManifestSet) -> None:
    templates = _templates(manifests.workflow_template("eatbid-dataplane"))
    environment = {**SAMPLE_STAGE_ENV, "EATBID_WORKFLOW_NAME": "eatbid-watch-1765422060"}
    for name, command_name in (("watch-pipeline", "watch-tick"), ("watch-close", "watch-close")):
        container = _mapping(templates[name]["container"])
        command = str(_sequence(container["args"])[0])
        argv = _render_shell_argv(command, environment)
        assert argv[0:2] == ["eatbid", command_name]
        parsed = build_parser().parse_args(argv[1:])
        assert str(parsed.workflow_uid) == environment["EATBID_RUN_ID"]
        declared = {
            str(item["name"]) for item in _sequence(container["env"]) if isinstance(item, Mapping)
        }
        assert set(SHELL_VARIABLE.findall(command)) - {"BUILD_SHA"} <= declared, name


def test_끝_처리는_실패한_회차에서만_돌고_짧은_상한을_갖는다(manifests: ManifestSet) -> None:
    templates = _templates(manifests.workflow_template("eatbid-dataplane"))
    ((step,),) = [_sequence(item) for item in _sequence(templates["watch-exit"]["steps"])]
    assert _mapping(step)["template"] == "watch-close"
    assert _mapping(step)["when"] == "{{workflow.status}} != Succeeded"
    assert 0 < int(str(templates["watch-close"]["activeDeadlineSeconds"])) <= 300
    assert 0 < int(str(templates["watch-pause"]["activeDeadlineSeconds"])) <= 300


def test_감시_바깥_heartbeat는_비밀이_없어도_파드를_막지_않는다(manifests: ManifestSet) -> None:
    """왜: check를 만들기 전에 배포해도 회차는 돌아야 한다. 그동안 빈자리는 `watch-tick-gap` 기대가 잡는다."""
    templates = _templates(manifests.workflow_template("eatbid-dataplane"))
    container = _mapping(templates["watch-pipeline"]["container"])
    (heartbeat,) = [
        _mapping(item)
        for item in _sequence(container["env"])
        if isinstance(item, Mapping) and item.get("name") == "EATBID_WATCH_HEARTBEAT_URL"
    ]
    reference = _mapping(_mapping(heartbeat["valueFrom"])["secretKeyRef"])
    assert reference == {"name": "eatbid-alerting", "key": "WATCH_HEARTBEAT_URL", "optional": True}
