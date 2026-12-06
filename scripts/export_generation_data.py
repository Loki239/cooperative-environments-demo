#!/usr/bin/env python3
"""Export source-grounded current B2 pipeline data and selected saved evidence."""

import argparse
import hashlib
import json
import os
from pathlib import Path


SITE = Path(__file__).resolve().parents[1]
DATA = SITE / "generation" / "data"
CURRENT_PREPARED = SITE / "scripts" / "fixtures" / "current-prepared"
SERIES = "output/sol_a_vs_staged_strategy8_20261206"
E046 = f"{SERIES}/chains/A_E046"
E027 = f"{SERIES}/chains/A_E027"
E044 = f"{SERIES}/chains/A_E044"


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    return json.loads(path.read_bytes())


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def export(research_root):
    research_root = research_root.resolve()
    artifacts_root = DATA / "artifacts"
    artifacts_root.mkdir(parents=True, exist_ok=True)
    for path in artifacts_root.iterdir():
        if path.is_file():
            path.unlink()

    def artifact(name, source_path, *, label, status, fmt="text", content=None, provenance=None):
        source_path = Path(source_path).resolve()
        if content is None:
            content = source_path.read_bytes()
        target = artifacts_root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        source_ref = provenance or os.path.relpath(source_path, research_root)
        return {
            "label": label,
            "path": f"data/artifacts/{name}",
            "format": fmt,
            "provenance": source_ref,
            "status": status,
            "sourceSha256": sha256(source_path.read_bytes()),
            "sha256": sha256(content),
        }

    def rpath(relative):
        path = (research_root / relative).resolve()
        if not path.is_file():
            raise FileNotFoundError(path)
        return path

    def copy_artifact(name, relative, *, label, status, fmt="text"):
        return artifact(name, rpath(relative), label=label, status=status, fmt=fmt)

    def derived_artifact(name, relative, value, *, label, status, fmt="json"):
        return artifact(name, rpath(relative), label=label, status=status, fmt=fmt,
                        content=json_bytes(value))

    def prepared_artifact(name, relative, *, label, fmt):
        path = (CURRENT_PREPARED / relative).resolve()
        if not path.is_file():
            raise FileNotFoundError(path)
        return artifact(name, path, label=label, status="current-unsent", fmt=fmt,
                        provenance=f"site:{path.relative_to(SITE)}")

    def source_artifact(name, relative, *, label):
        return copy_artifact(name, relative, label=label, status="source", fmt="json")

    source_packet = f"{E046}/source_packet.json"
    historical_generator_prompt = f"{SERIES}/parallel/A_E046/jobs/SolPair8_A_E046_r0_generator_000/run"
    historical_review_prompt = f"{SERIES}/parallel/A_E046/jobs/SolPair8_A_E046_r0_review_000/run"
    current_generator_request = prepared_artifact(
        "current-generator-request.json", "generator-request.json",
        label="Текущий запрос генератора из B2-кода, собран офлайн", fmt="json")
    current_generator_schema = prepared_artifact(
        "current-generator-schema.json", "generator-response-schema.json",
        label="Схема ответа текущего запроса", fmt="json")
    current_review_request = prepared_artifact(
        "current-review-request.json", "review-request.json",
        label="Текущий запрос критика по сохранённому кандидату, собран офлайн", fmt="json")
    current_review_prompt = prepared_artifact(
        "current-review-prompt.txt", "review-prompt.txt",
        label="Полный текущий шаблон запроса критика с транспортной обёрткой", fmt="text")
    current_review_schema = prepared_artifact(
        "current-review-schema.json", "review-response-schema.json",
        label="Схема ответа текущего запроса критика", fmt="json")

    e046_source = source_artifact("e046-source-packet.json", source_packet,
                                  label="Пакет источника E046 (мост с приватными временами)")
    e046_generator_prompt = copy_artifact(
        "e046-generator-prompt.txt", f"{historical_generator_prompt}/prompt.txt",
        label="Отправленный полный запрос генератора", status="sent")
    e046_generator_schema = copy_artifact(
        "e046-generator-schema.json", f"{historical_generator_prompt}/response_schema.json",
        label="Схема отправленного запроса генератора", status="sent", fmt="json")
    e046_generator_response = copy_artifact(
        "e046-generator-response.json",
        f"{historical_generator_prompt}/response_raw.txt",
        label="Финальный JSON-ответ генератора: среда и TEAM-стратегия", status="response", fmt="json")
    e046_team_source = f"{E046}/r0/verification/team/0.result.json"
    e046_team_raw = read_json(rpath(e046_team_source))
    team = e046_team_raw["proof"]
    e046_team_evidence = derived_artifact(
        "e046-team-replay.json", e046_team_source,
        {
            "kind": e046_team_raw["kind"],
            "outcome": team["outcome"],
            "successCount": team["success_count"],
            "worlds": team["worlds"],
            "horizon": team["horizon"],
            "informationPolicy": "Перед каждым ACT идеальная TEAM-команда объединяет законно доступные наблюдения всех ролей и сохраняет их в памяти. Это сертификат разрешимости, а не прогон LLM-диалога.",
        },
        label="Сводка реального TEAM replay без полного дампа скрытых состояний", status="cpu")
    e046_no_text_source = f"{E046}/r0/verification/no_text/0.result.json"
    e046_no_text_raw = read_json(rpath(e046_no_text_source))
    no_text = e046_no_text_raw["proof"]
    e046_no_text_evidence = derived_artifact(
        "e046-no-text-proof.json", e046_no_text_source,
        {
            "kind": e046_no_text_raw["kind"],
            "outcome": no_text["outcome"],
            "worlds": no_text["worlds"],
            "minimumWinsChecked": no_text["minimum_wins"],
            "requestedSeconds": no_text["requested_seconds"],
            "result": "UNSAT для 3 из 8 побед; максимальная доля, совместимая с доказательством, — 2/8 (не выше 1/4).",
        },
        label="Сводка реального no_text сертификата", status="cpu")
    e046_review_prompt = copy_artifact(
        "e046-critic-prompt.txt", f"{historical_review_prompt}/prompt.txt",
        label="Отправленный полный запрос независимого критика", status="sent")
    e046_review_schema = copy_artifact(
        "e046-critic-schema.json", f"{historical_review_prompt}/response_schema.json",
        label="Схема отправленного запроса критика", status="sent", fmt="json")
    e046_review_source = f"{E046}/r0/reviews/000/check.json"
    e046_review_raw = read_json(rpath(e046_review_source))
    e046_review = e046_review_raw["review"]
    e046_review_summary = derived_artifact(
        "e046-critic-result.json", e046_review_source,
        {
            "status": e046_review_raw["status"],
            "verdict": e046_review["verdict"],
            "requirementResults": e046_review["requirements"],
            "planningAdequate": e046_review["planning"]["adequate"],
            "distinctActions": len(e046_review["planning"]["actions"]),
            "note": "Опубликована структурированная проверка; свободный текст рассуждений критика не включён.",
        },
        label="Структурированная сводка результата критика без свободного текста", status="cpu")

    behavior_report = "output/b2_behavior_admission_20261206/verification.json"
    behavior_raw = read_json(rpath(behavior_report))
    behavior_summary = derived_artifact(
        "current-behavior-gate-summary.json", behavior_report,
        {
            "observedAt": behavior_raw["recorded_at_msk"],
            "implementationStatus": behavior_raw["status"],
            "protocol": behavior_raw["protocol"],
            "policy": behavior_raw["behavior_policy"],
            "savedPropertiesPassed": behavior_raw["saved_properties_passed"],
            "savedReplayCpuSeconds": round(behavior_raw["saved_replay_cpu_seconds"], 3),
            "savedReplayScope": "Переиграны ранее сохранённые пять кандидатов Sol A; это производная программная проверка с сохранённой неразрешённой частью покрытия, не новая приёмка.",
            "newFullModelRun": False,
            "newExperimentalCalls": behavior_raw["new_experimental_calls"],
            "limitations": behavior_raw["limitations"],
        },
        label="Производная сводка реализации и CPU-проверки нового шлюза", status="cpu")
    e046_behavior_source = "output/b2_behavior_admission_20261206/saved_replay/E046/summary.json"
    e046_behavior_raw = read_json(rpath(e046_behavior_source))
    e046_behavior_summary = derived_artifact(
        "e046-behavior-replay.json", e046_behavior_source,
        {
            "scope": "Только сохранённые данные E046 (мост с приватными временами)",
            "summary": {key: value for key, value in e046_behavior_raw.items()
                        if key in {"status", "checks", "passed", "unknown", "findings"}
                        and not isinstance(value, (dict, list))},
            "note": "Производное воспроизведение сохранённых данных; не новая приёмка по B2-minimal-v2.",
        },
        label="Сводка производного воспроизведения source-behavior для E046 (мост с приватными временами)", status="cpu")

    e046_manifest = read_json(rpath(f"{E046}/manifest.json"))
    e046_final = read_json(rpath(f"{SERIES}/summary.json"))["states"]["A_E046"]
    accepted_summary = derived_artifact(
        "e046-historical-acceptance.json", f"{SERIES}/summary.json",
        {
            "environment": "E046 (мост с приватными временами)",
            "historicalStatus": e046_final.get("status"),
            "historicalReviewContract": e046_manifest.get("review_contract_version"),
            "historicalBehaviorPolicy": e046_manifest.get("behavior_policy"),
            "currentPathStatus": "E046 (мост с приватными временами) принят по историческому reviewer contract v1 до добавления этапа проверки поведения; этот статус не является приёмкой по обновлённому контракту проверки поведения.",
        },
        label="Исторический статус E046 (мост с приватными временами) и версия использованного контракта", status="source")

    e027_timeout_prompt = copy_artifact(
        "e027-timeout-review-prompt.txt",
        f"{SERIES}/parallel/A_E027/jobs/SolPair8_A_E027_r0_timeout-review_000/run/prompt.txt",
        label="Отправленный timeout-review для E027 (Mario Bros., приватный сигнал о противнике)",
        status="sent")
    e027_timeout_schema = copy_artifact(
        "e027-timeout-review-schema.json",
        f"{SERIES}/parallel/A_E027/jobs/SolPair8_A_E027_r0_timeout-review_000/run/response_schema.json",
        label="Схема отправленного timeout-review E027 (Mario Bros., приватный сигнал о противнике)", status="sent", fmt="json")
    e027_timeout_check_source = f"{E027}/r0/timeout_reviews/000/check.json"
    e027_timeout_check = read_json(rpath(e027_timeout_check_source))
    e027_repair_result = derived_artifact(
        "e027-proven-repair-finding.json", e027_timeout_check_source,
        {
            "status": e027_timeout_check["status"],
            "verdict": e027_timeout_check["review"]["verdict"],
            "sourceRequirement": e027_timeout_check["assertions"][0]["requirement_id"],
            "candidateField": e027_timeout_check["assertions"][0]["pointer"],
            "reproduced": [{
                "status": row["binding_status"],
                "requirement": row["assertion"]["requirement_id"],
                "field": row["resolved_pointer"],
                "expected": row["assertion"]["expected"],
                "actual": row["actual"],
                "matched": row["passed"],
            } for row in e027_timeout_check["reproduced"]],
            "finding": "В E027 (Mario Bros., приватный сигнал о противнике) действие C bump_right теряло собственное показание: обновление раунда заменяло его значением flip, хотя исходник требует раскрыть тип противника при первом ударе.",
            "note": "Переделка вызвана воспроизведённым нарушением источника. Сам тайм-аут CPU не расходует ремонт.",
        },
        label="Структурированное доказательство ошибки, после которого разрешён ремонт", status="cpu")
    e027_repair_prompt_root = f"{SERIES}/parallel/A_E027/jobs/SolPair8_A_E027_r1_generator_000/run"
    e027_repair_prompt = copy_artifact(
        "e027-repair-prompt.txt", f"{e027_repair_prompt_root}/prompt.txt",
        label="Отправленный генератору запрос r1 с доказанным feedback", status="sent")
    e027_repair_schema = copy_artifact(
        "e027-repair-schema.json", f"{e027_repair_prompt_root}/response_schema.json",
        label="Схема ответа запроса r1", status="sent", fmt="json")
    e027_repair_response = copy_artifact(
        "e027-repair-response.json", f"{e027_repair_prompt_root}/response_raw.txt",
        label="Финальный JSON-ответ генератора r1", status="response", fmt="json")
    e027_r1_acceptance = read_json(rpath(f"{E027}/r1/reviews/000/check.json"))
    e027_r1_team = read_json(rpath(f"{E027}/r1/verification/team/0.result.json"))["proof"]
    e027_r1_repair_done = derived_artifact(
        "e027-r1-check-summary.json", f"{E027}/r1/reviews/000/check.json",
        {
            "semanticStatus": e027_r1_acceptance["status"],
            "teamOutcome": e027_r1_team["outcome"],
            "teamSuccesses": e027_r1_team["success_count"],
            "teamWorlds": e027_r1_team["worlds"],
            "note": "Это история одной исправленной ревизии; сохраняется глобальный предел до пяти ремонтов.",
        },
        label="Итог проверок E027 (Mario Bros., приватный сигнал о противнике) после одной исправленной ревизии", status="cpu")

    e044_timeout_prompt_root = f"{SERIES}/parallel/A_E044/jobs/SolPair8_A_E044_r0_timeout-review_000/run"
    e044_timeout_prompt = copy_artifact(
        "e044-timeout-review-prompt.txt", f"{e044_timeout_prompt_root}/prompt.txt",
        label="Отправленный timeout-review E044 (капсульная почта с запасным картриджем)", status="sent")
    e044_timeout_schema = copy_artifact(
        "e044-timeout-review-schema.json", f"{e044_timeout_prompt_root}/response_schema.json",
        label="Схема отправленного timeout-review E044 (капсульная почта с запасным картриджем)", status="sent", fmt="json")
    e044_no_text_results = [
        read_json(rpath(f"{E044}/r0/verification/no_text/{index}.result.json"))
        for index in range(3)
    ]
    e044_timeout_check_source = f"{E044}/r0/timeout_reviews/000/check.json"
    e044_timeout_check = read_json(rpath(e044_timeout_check_source))
    e044_waiting_summary = derived_artifact(
        "e044-timeout-waiting.json", e044_timeout_check_source,
        {
            "status": e044_timeout_check["status"],
            "verdict": e044_timeout_check["review"]["verdict"],
            "noTextAttempts": [20, 60, 180],
            "cpuOutcomes": [item["proof"]["outcome"] for item in e044_no_text_results],
            "generatorRepairRequired": False,
            "result": "E044 (капсульная почта с запасным картриджем) осталась WAITING_VERIFICATION_BUDGET: без отрицательного доказательства нельзя объявить прохождение и нет основания запускать ремонт.",
            "note": "Исторический timeout-review в B2-minimal-v2 до добавления новой политики проверки поведения; не прогон нового поведения.",
        },
        label="Историческое решение после исчерпания CPU-бюджета без доказанного дефекта", status="cpu")

    nodes = [
        {
            "id": "source", "title": "Карточка и требования источника", "role": "source",
            "summary": "Зафиксировать задачу, роли и исходные ограничения.",
            "description": [
                "Сначала собирается пакет источника: текст задачи и требования с постоянными идентификаторами. В нём зафиксированы цель, роли, предметы, допустимые действия и порядок появления информации.",
                "Новая версия протокола не дописывается в карточку задним числом: выбранные требования генерации фиксируются отдельно и указываются в манифесте.",
            ],
            "inputs": ["Карточка выбранной среды", "Число ролей и конфигураций"],
            "outputs": ["source_packet.json с исходными требованиями и их ID"],
            "transitions": ["Пакет источника передаётся запросу генератора без ручной подмены текста."],
            "prompt": {"note": "Карточка — вход запроса генератору, а не отдельный модельный вызов.", "artifacts": [e046_source]},
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "Побайтная копия source_packet.json из сохранённой цепочки Sol A.",
                "steps": [
                    {"label": "Вход", "text": "Карточка E046 (мост с приватными временами) описывает переправу через мост с фонарём и приватными значениями времени у участников."},
                    {"label": "Результат", "text": "Сохранены роли, условия переправы, цель и требования к информации в пакете источника."},
                ],
                "artifacts": [e046_source],
            },
        },
        {
            "id": "generator", "title": "Создать среду и стратегию команды", "role": "generator",
            "summary": "Генератор возвращает мир и план, исполняемый общей командой.",
            "description": [
                "Текущий B2-minimal запрашивает полный кандидат на языке таблиц и конечный автомат общей TEAM-стратегии. Кандидат не принимается на основании одного текста: стратегия должна исполняться на всех объявленных конфигурациях. Ошибка схемы/стратегии возвращается на ремонт; candidate=null/incompatibility сначала разбирает независимый критик, отказ не означает автоматический конфликт с источником.",
                "Текущий запрос собран из кода без вызова модели. Рядом доступны полный запрос и схема ответа из реального запуска E046 (мост с приватными временами); в нём ещё не было нового этапа проверки поведения.",
            ],
            "inputs": ["source_packet", "Профиль генерации", "Требования к результату и справочник синтаксиса", "Схема ответа"],
            "outputs": ["Кандидат мира", "team_strategy или отказ с incompatibility"],
            "transitions": ["Валидные candidate + strategy идут в TEAM replay. Исправимая ошибка схемы/стратегии уходит на ремонт; candidate=null/incompatibility — на независимую сверку, после которой возможен STOP_SOURCE_CONFLICT."],
            "prompt": {
                "note": "Сначала показан подготовленный текущим кодом запрос (current-unsent), который ещё не отправлялся. Ниже — полный текст фактически отправленного запроса (sent) E046 (мост с приватными временами) вместе с дополнительными инструкциями отправки.",
                "artifacts": [current_generator_request, current_generator_schema, e046_generator_prompt, e046_generator_schema],
            },
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "Исторический SENT запуск внутри B2-minimal-v2: gpt-6.2-sol вернул среду и TEAM-стратегию. Его последующий critic contract был minimal-review-contract-v1, до добавления этапа проверки поведения.",
                "steps": [
                    {"label": "Вход", "text": "Пакет source E046 (мост с приватными временами) и инструкция со схемой кандидата/стратегии."},
                    {"label": "Вызов", "text": "Фактический отправленный prompt включает полную транспортную обёртку и вложенный запрос; сохранены prompt.txt и response_schema.json."},
                    {"label": "Результат", "text": "Сохранён финальный JSON-ответ с candidate и team_strategy; служебные ID ответа не публикуются."},
                ],
                "artifacts": [e046_generator_prompt, e046_generator_schema, e046_generator_response],
            },
        },
        {
            "id": "team", "title": "Проверить общую стратегию", "role": "cpu",
            "summary": "Проверить, что одна законная общая политика выигрывает все случаи.",
            "description": [
                "Контроллер исполняет предоставленную стратегию на всех конфигурациях полного горизонта, затем независимо проигрывает её без скрытого номера случая. Каждый раунд перед действием TEAM объединяет законные наблюдения ролей с полной памятью.",
                "Это свидетельство разрешимости при идеальном обмене доступной информацией. Оно не доказывает успех при ровно одном сообщении и не предсказывает качество LLM-диалогов (диалогов языковых моделей).",
            ],
            "inputs": ["Кандидат мира", "Предоставленная стратегия", "Полный набор конфигураций"],
            "outputs": ["Результат исполнения на всех конфигурациях и число ходов"],
            "transitions": ["TEAM witness PASS ведёт к no_text; конкретное нарушение или недействительная стратегия возвращается на ремонт."],
            "prompt": {"note": "Это исполняемая CPU-проверка; модельный вызов не выполняется.", "artifacts": []},
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "В сохранённой проверке одна и та же стратегия выиграла 8 из 8 случаев при горизонте 18 ходов.",
                "steps": [
                    {"label": "Действие", "text": "CPU запускает сохранённую TEAM-стратегию на полном наборе конфигураций."},
                    {"label": "Результат", "text": "8/8 побед; стратегия делится законно доступными наблюдениями перед каждым ACT."},
                ],
                "artifacts": [e046_team_evidence],
            },
        },
        {
            "id": "no-text", "title": "Проверить игру без сообщений", "role": "cpu",
            "summary": "Доказать, что даже идеальная стратегия без сообщений не решает больше 1/4 случаев на выбранной сетке.",
            "description": [
                "Полный конечный поиск проверяет политику без доставки сообщений на исходном домене и горизонте. Для восьми равновероятных миров поиск на отсутствие стратегии, выигрывающей хотя бы три случая, подтверждает верхнюю границу 2/8.",
                "Тайм-аут — UNKNOWN, не доказательство недостижимости. Для назначенного бюджета 20/60/180 секунд повторяются только незавершённые попытки; подтверждённая причина дефекта должна быть отдельно доказана до ремонта.",
            ],
            "inputs": ["Кандидат и сертификаты TEAM/no_text, привязанные к его версии", "Все конфигурации, горизонт игры и предел поиска"],
            "outputs": ["Bounded UNSAT для ≥3/8 и граница ≤1/4; SAT/FAIL_NO_TEXT при успехе выше порога; UNKNOWN с сохранёнными попытками"],
            "transitions": ["Bounded UNSAT и верхняя граница ≤1/4 ведут к критику. SAT/FAIL_NO_TEXT доказывает превышение порога и возвращается на ремонт. UNKNOWN ждёт разрешённый retry либо timeout review."],
            "prompt": {"note": "Это конечный поиск программой на CPU; модельный вызов не выполняется.", "artifacts": []},
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "Одна реальная попытка 20 секунд завершилась bounded UNSAT для порога 3 из 8; получен верхний предел 2/8.",
                "steps": [
                    {"label": "Проверка", "text": "Ищется любая no_text-политика с тремя или более победами на полном наборе восьми миров."},
                    {"label": "Результат", "text": "Bounded UNSAT: такая политика не найдена в точном конечном поиске; это доказывает верхний предел не выше 1/4."},
                ],
                "artifacts": [e046_no_text_evidence],
            },
        },
        {
            "id": "critic", "title": "Сверить задачу и план действий", "role": "critic",
            "summary": "Сверить кандидата с карточкой и связностью плана, затем определить проверяемые требования.",
            "description": [
                "Критик получает полный источник, кандидата, TEAM/no_text доказательства, интерфейсные ограничения и ответную схему. Он проверяет все требования источника, роли и действия, физическую причинность и содержательный план.",
                "В текущем B2-minimal-v2 ответ PASS ещё обязательно задаёт source-bound behavior_contract для требований с проверяемыми показаниями или порядком доступа. Недостающая/неясная привязка возвращает уточнение критику. Доказанное противоречие исходнику останавливается как STOP_SOURCE_CONFLICT, без автоматического ремонта. Candidate=null/incompatibility также требует независимой сверки; только доказанное и исправимое нарушение возвращается генератору.",
                "Историческая проверка E046 (мост с приватными временами) использовала minimal-review-contract-v1 и не содержит позднее добавленных проверок поведения. Текущий review запрос и транспортный prompt ниже собраны офлайн и не отправлялись.",
            ],
            "inputs": ["Источник и кандидат", "TEAM/no_text доказательства", "Профиль и контракт критика"],
            "outputs": ["PASS / repair / unresolved / source conflict", "При PASS — контракт требований поведения"],
            "transitions": ["PASS ведёт к source-behavior CPU gate; только доказанная ошибка разрешает ремонт (не более пяти). Поддержанный конфликт или неразрешимая несовместимость дают STOP_SOURCE_CONFLICT; отказ без подтверждения не означает авто-ремонт."],
            "prompt": {
                "note": "Текущая версия критика собрана офлайн из сохранённых данных E046 (мост с приватными временами), но не отправлялась. Исторический полный отправленный E046 (мост с приватными временами) prompt сохранён отдельно.",
                "artifacts": [current_review_request, current_review_prompt, current_review_schema, e046_review_prompt, e046_review_schema],
            },
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "Историческая отправка завершилась SEMANTIC_PASS по шести требованиям; свободный текст критика не публикуется. Reviewer contract v1 не включал позднее добавленный этап проверки поведения.",
                "steps": [
                    {"label": "Вход", "text": "Независимый gpt-6.2-astra получил полный источник, кандидата и CPU-следы 8/8 TEAM + no_text ≤2/8."},
                    {"label": "Вызов", "text": "Исторический полный prompt/schema отправлен; текущий шаблон v2 отдельно собран офлайн без model call."},
                    {"label": "Результат", "text": "Структурированная проверка: SEMANTIC_PASS, шесть требований pass, план adequate. Reviewer contract v1 не включал позднее добавленный этап проверки поведения."},
                ],
                "artifacts": [e046_review_prompt, e046_review_schema, e046_review_summary, current_review_request, current_review_prompt, current_review_schema],
            },
        },
        {
            "id": "source-behavior", "title": "Проверить показания и доступ", "role": "cpu",
            "summary": "Исполнить требования, которые независимый критик связал с исходником.",
            "description": [
                "После критика программа переводит сформулированные им требования в безопасные проверки на кандидате. Проверяются точность наблюдений, начальная видимость и требуемый источником порядок получения информации/доступа.",
                "Каждая проверка запускается с лимитами 20/60/180 секунд. Найденный и воспроизведённый контрпример к требованию источника разрешает обычный ремонт с тем же общим пределом ≤5; тайм-аут ремонта не расходует. NOT_APPLICABLE/PARTIAL_SCOPE или неоднозначная привязка возвращаются критику без ремонта. После трёх подтверждённых тайм-аутов критик получает сохранённые результаты; без доказанного дефекта цепочка остаётся WAITING_BEHAVIOR_BUDGET.",
                "Политика minimal-source-behavior-admission-v1 добавлена 06.12.2026 в 20:46 МСК. Нового полного модельного прогона по точному текущему gate нет.",
            ],
            "inputs": ["Требования источника", "Кандидат и роли/действия", "Контракт независимого критика"],
            "outputs": ["PASS_SCOPED / FINDING / UNKNOWN и сохранённые проверочные артефакты"],
            "transitions": ["PASS ведёт к принятию; воспроизведённый дефект — в ремонт; после трёх тайм-аутов сохранённые результаты идут в timeout review; неясная привязка — обратно к критику без ремонта."],
            "prompt": {"note": "Это программная проверка на CPU; модельный вызов не выполняется. Проверяемые требования задаёт независимый критик на предыдущем этапе.", "artifacts": []},
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "Нет нового полного модельного прогона с этим этапом. Производная проверка сохранённых данных Sol A подтвердила 68 свойств пяти кандидатов; часть вопросов о полноте охвата осталась открытой.",
                "steps": [
                    {"label": "Проверка", "text": "Обновлённая программа проверила свойства исходной задачи на сохранённых кандидатах E002 (расселение по комнатам), E027 (Mario Bros., приватный сигнал о противнике), E046 (мост с приватными временами), E081 (подземелье с ключами и зельем) и E094 (строительство стен и передача деталей). Это производная проверка, не новая генерация и не новая приёмка."},
                    {"label": "Результат", "text": "68 свойств прошли replay за 27,236 CPU-секунды; неразрешённые части покрытия остались явно отмечены. Полного модельного цикла по новому критик-контракту не было."},
                ],
                "artifacts": [behavior_summary, e046_behavior_summary],
            },
        },
        {
            "id": "accepted", "title": "Принятие", "role": "cpu",
            "summary": "Принять только после всех обязательных проверок текущего контракта.",
            "description": [
                "Принятие — вычисляемый статус контроллера, а не отдельное мнение модели. Текущий новый путь требует завершённого TEAM, подтверждённой границы no_text, semantic/source review и PASS source-behavior для всех применимых проверок.",
                "Сохранённый E046 (мост с приватными временами) был принят по reviewer contract v1 до появления behavior gate. Его статус остаётся верным для исторической проверки, но не переносится на обновлённый контракт проверки поведения.",
            ],
            "inputs": ["Успешные сертификаты CPU", "Независимый PASS и закрытые применимые source-behavior проверки"],
            "outputs": ["ACCEPTED или незавершённый/отклонённый статус с причиной"],
            "transitions": ["Только текущая полная цепочка становится кандидатом для приёмки; UNKNOWN не считается отказом или успехом."],
            "prompt": {"note": "Статус вычисляет контроллер; модельный вызов не выполняется.", "artifacts": []},
            "example": {
                "title": "E046 (мост с приватными временами)",
                "note": "Исторический ACCEPTED в Sol A по контракту minimal-review-contract-v1 без политики проверки поведения; это не приёмка по обновлённому контракту проверки поведения.",
                "steps": [
                    {"label": "Исторический статус", "text": "A_E046 получила ACCEPTED после TEAM/no_text и независимого semantic PASS."},
                    {"label": "Текущая граница", "text": "Эта цепочка была завершена до внедрения minimal-source-behavior-admission-v1, поэтому её нельзя показывать как зелёный полный путь по обновлённому контракту проверки поведения."},
                ],
                "artifacts": [accepted_summary],
            },
        },
        {
            "id": "repair", "title": "Исправить подтверждённую ошибку", "role": "generator", "lane": "side",
            "summary": "Передать генератору только подтверждённую ошибку. На цепочку — ≤5 ремонтов.",
            "description": [
                "Ремонт не запускается из-за одного UNKNOWN или тайм-аута. Нужно воспроизведённое нарушение правила источника, структуры или поведения; критик указывает связанную причину и сохраняемое требование. Один генераторный ответ может чинить несколько связанных дефектов.",
                "Текущий B2-minimal считает максимум пять ремонтов на всю цепочку. CPU-повтор и уточнение привязки у критика не тратят этот счётчик.",
            ],
            "inputs": ["Точная предыдущая модельная ревизия", "Воспроизведённая ошибка и исходное требование", "Схема полного исправленного ответа"],
            "outputs": ["Полная исправленная версия мира и стратегии"],
            "transitions": ["Новая ревизия возвращается к TEAM и проходит проверки заново; накопленный предел ремонтов сохраняется."],
            "prompt": {"note": "Здесь показан реальный отправленный запрос r1; это исторический ремонт, не дополнительный запуск.", "artifacts": [e027_repair_prompt, e027_repair_schema]},
            "example": {
                "title": "E027 (Mario Bros., приватный сигнал о противнике)",
                "note": "После разбора таймаута был подтверждён дефект, нарушающий требование карточки; для E027 (Mario Bros., приватный сигнал о противнике) получена одна исправленная версия r1.",
                "steps": [
                    {"label": "Ошибка доказана", "text": "C теряла собственное показание bump_right: обновление заменяло сигнал на flip, хотя первый удар должен раскрыть тип противника."},
                    {"label": "Обратная связь", "text": "В запрос r1 вошли привязка к e027_information и поле /world/round_effects/8/expression."},
                    {"label": "Результат", "text": "r1 получила semantic PASS и TEAM witness 8/8; в цепочке использован один из допустимых максимум пяти ремонтов."},
                ],
                "artifacts": [e027_timeout_prompt, e027_timeout_schema, e027_repair_result, e027_repair_prompt, e027_repair_schema, e027_repair_response, e027_r1_repair_done],
            },
        },
        {
            "id": "timeout-review", "title": "Разобрать таймаут проверки", "role": "critic", "lane": "side",
            "summary": "Отделить неполный бюджет поиска от доказанной ошибки.",
            "description": [
                "После подтверждённых тайм-аутов на уровнях 20/60/180 секунды независимый критик получает полный сохранённый результат. Он может установить source defect только при отдельном доказательстве; отсутствие такого дефекта возвращает ожидание бюджета, а не ремонт.",
                "Повтор незавершённого CPU-поиска и разбор его таймаута критиком — разные действия. Сами по себе они не означают, что модель ошиблась.",
            ],
            "inputs": ["Неизменённый кандидат", "Все запросы и результаты 20/60/180", "Источник и требования к ответу критика"],
            "outputs": ["REPAIR_REQUIRED только с воспроизведённым дефектом; иначе WAITING/UNKNOWN"],
            "transitions": ["Доказанный дефект ведёт к ремонту. При ответе no_defect или исчерпанном бюджете без результата цепочка остаётся в ожидании."],
            "prompt": {"note": "Здесь точная историческая отправка E044 (капсульная почта с запасным картриджем) под тем же B2-minimal-v2, но до новой политики проверки поведения. Она показывает timeout review, а не вызов CPU-поиска.", "artifacts": [e044_timeout_prompt, e044_timeout_schema]},
            "example": {
                "title": "E044 (капсульная почта с запасным картриджем)",
                "note": "Исторически no_text timeout-review после 20/60/180 секунд вынес no_defect; он не дал основания для ремонта. Это пример до запуска новой политики проверки поведения, не прогон её timeout review.",
                "steps": [
                    {"label": "CPU timeout", "text": "Три полных уровня поиска no_text завершились тайм-аутом."},
                    {"label": "Критик", "text": "Отдельный сохранённый timeout-review проверил доказательства и вернул no_defect."},
                    {"label": "Результат", "text": "Статус остался WAITING_VERIFICATION_BUDGET; автоматического ремонта нет."},
                ],
                "artifacts": [e044_timeout_prompt, e044_timeout_schema, e044_waiting_summary],
            },
        },
        {
            "id": "waiting", "title": "Дождаться достаточной проверки", "role": "cpu", "lane": "side",
            "summary": "Оставить UNKNOWN незавершённым, пока не появились достаточные данные.",
            "description": [
                "WAITING_VERIFICATION_BUDGET и WAITING_BEHAVIOR_BUDGET — не принятие и не предметное поражение. Выполняется только разрешённый следующий CPU уровень для того же теста/кандидата; завершённые попытки не повторяются.",
                "Если проверка не связана с требованием источника или не проверяет его по существу, критик должен уточнить её. Это не расходует ремонт генератора. Если после трёх подтверждённых таймаутов отдельный разбор не доказал дефект, цепочка остаётся в ожидании.",
            ],
            "inputs": ["Незавершённое CPU доказательство или неясный контракт"],
            "outputs": ["Сохранённый UNKNOWN с точным следующим действием"],
            "transitions": ["Неразрешённая incompatibility возвращается к независимой сверке; завершённый доказанный PASS продолжает принятие; source-bound нарушение отдельно разрешает ремонт."],
            "prompt": {"note": "Это состояние ожидания; модельный вызов не выполняется. Timeout-review в этой ветке — отдельный этап.", "artifacts": []},
            "example": {
                "title": "E044 (капсульная почта с запасным картриджем)",
                "note": "Реальный финал ветки без доказанного дефекта: WAITING_VERIFICATION_BUDGET и ноль ремонтов.",
                "steps": [
                    {"label": "Остаток", "text": "Поиск no_text дошёл до 20/60/180 секунд и всё ещё не завершился сертификатом."},
                    {"label": "Обратная связь", "text": "Timeout reviewer не подтвердил ошибку исходника/кандидата."},
                    {"label": "Результат", "text": "Цепочка ожидает; UNKNOWN не превращён в отказ или автоматическую переделку."},
                ],
                "artifacts": [e044_waiting_summary],
            },
        },
    ]

    conflict_source = f"{SERIES}/chains/A_AUTHORED_VOLLEYBALL/r0/reviews/000/check.json"
    conflict_check = read_json(rpath(conflict_source))
    conflict_evidence = derived_artifact(
        "volleyball-source-conflict.json", conflict_source,
        {"status": conflict_check["status"],
         "reviewVerdict": conflict_check["review"]["verdict"],
         "reviewExplanation": conflict_check["review"]["reason"],
         "evidenceScope": "Решение по заявлению о несовместимости. Независимый CPU-сертификат не получен; кандидат не проверялся CPU."},
        label="Выдержка из сохранённого решения о конфликте требований", status="cpu")
    nodes.append({
        "id": "stopped", "title": "Остановить цепочку", "role": "cpu", "lane": "side",
        "summary": "Подтверждена несовместимость требований или исчерпан лимит ремонтов.",
        "description": [
            "Если генератор считает требования несовместимыми, его заявление отдельно рассматривает независимый критик. Поддержанное заявление завершает цепочку со статусом STOP_SOURCE_CONFLICT. Это отличается от ожидания CPU-бюджета.",
            "Если требуется ещё одно исправление, но пять ремонтов уже использованы, контроллер останавливает цепочку. Счётчик не сбрасывается, источник не переписывается ради приёмки."
        ],
        "inputs": ["Проверенное заявление о несовместимости либо исчерпанный лимит ремонтов"],
        "outputs": ["STOP_SOURCE_CONFLICT или остановка по лимиту ремонтов; кандидат не принят"],
        "transitions": ["Автоматического продолжения нет. Изменение требований или бюджета требует отдельного решения."],
        "prompt": {"note": "Статус вычисляет контроллер; модельный вызов не выполняется. Независимое рассмотрение заявления показано в блоке критика.", "artifacts": []},
        "example": {
            "title": "Авторский волейбол",
            "note": "Реальная цепочка Sol A остановлена с STOP_SOURCE_CONFLICT. Критик поддержал аналитический довод генератора; независимый CPU-сертификат не получен.",
            "steps": [
                {"label": "Вход", "text": "Генератор заявил, что сохранение правил источника несовместимо с требуемой границей успеха без сообщений."},
                {"label": "Проверка", "text": "Независимый критик поддержал заявление. Сохранённое объяснение прямо указывает, что кандидат не проверялся CPU."},
                {"label": "Результат", "text": "Цепочка завершилась со статусом STOP_SOURCE_CONFLICT; среда не принята."}
            ],
            "artifacts": [conflict_evidence]
        }
    })

    edges = [
        {"from": "source", "to": "generator", "label": "Зафиксированный пакет источника", "kind": "normal"},
        {"from": "generator", "to": "team", "label": "Кандидат + стратегия", "kind": "normal"},
        {"from": "generator", "to": "repair", "label": "Ошибочная схема / стратегия требует исправления", "kind": "repair"},
        {"from": "generator", "to": "critic", "label": "Генератор заявил несовместимость требований", "kind": "waiting"},
        {"from": "team", "to": "no-text", "label": "Стратегия прошла все случаи", "kind": "normal"},
        {"from": "team", "to": "repair", "label": "Стратегия не прошла проверку", "kind": "repair"},
        {"from": "no-text", "to": "critic", "label": "Подтверждена верхняя граница ≤1/4", "kind": "normal"},
        {"from": "no-text", "to": "repair", "label": "SAT / FAIL_NO_TEXT: доказано >1/4", "kind": "repair"},
        {"from": "no-text", "to": "timeout-review", "label": "Три попытки исчерпали время", "kind": "waiting"},
        {"from": "timeout-review", "to": "repair", "label": "Независимо доказан дефект", "kind": "repair"},
        {"from": "timeout-review", "to": "waiting", "label": "Дефект не доказан", "kind": "waiting"},
        {"from": "critic", "to": "source-behavior", "label": "Требования разобраны; проверки сформулированы", "kind": "normal"},
        {"from": "critic", "to": "repair", "label": "Подтверждённая исправимая ошибка", "kind": "repair"},
        {"from": "source-behavior", "to": "accepted", "label": "Все применимые проверки PASS_SCOPED", "kind": "normal"},
        {"from": "source-behavior", "to": "repair", "label": "Воспроизведено нарушение требования", "kind": "repair"},
        {"from": "source-behavior", "to": "critic", "label": "Уточнить привязку", "kind": "waiting"},
        {"from": "source-behavior", "to": "timeout-review", "label": "Три таймаута: разобрать сохранённые результаты", "kind": "waiting"},
        {"from": "source-behavior", "to": "waiting", "label": "Проверка пока не завершена", "kind": "waiting"},
        {"from": "repair", "to": "generator", "label": "Исправленная версия; прежний лимит ремонтов", "kind": "repair"},
    ]
    source_snapshot_paths = [
        "research/world_synthesis_prototype/minimal_pipeline.py",
        "research/world_synthesis_prototype/minimal_behavior_admission.py",
        "research/world_synthesis_prototype/minimal_review_contract.py",
        "data/skills/generate-with-critic/references/b2-minimal.md",
        "data/skills/generate-with-critic/references/b2-behavior-diagnostics.md",
    ]
    source_snapshots = [
        {"relativePath": path, "sha256": sha256(rpath(path).read_bytes())}
        for path in source_snapshot_paths
    ]
    edges.extend([
        {"from": "critic", "to": "stopped", "label": "Поддержано заявление о несовместимости", "kind": "waiting"},
        {"from": "repair", "to": "stopped", "label": "Исчерпаны пять ремонтов", "kind": "waiting"},
    ])
    model_by_role = {"generator": "sol", "critic": "astra", "cpu": "cpu", "source": "system"}
    models = [
        {"id": "sol", "label": "Sol 6.2", "providerId": "gpt-6.2-sol", "color": "#2563eb", "fill": "#e8efff", "role": "Генерация и ремонт"},
        {"id": "astra", "label": "Astra 6.2", "providerId": "gpt-6.2-astra", "color": "#9333ea", "fill": "#f2e7ff", "role": "Независимый критик"},
        {"id": "cpu", "label": "CPU", "color": "#546478", "fill": "#edf1f5", "role": "Программные проверки"},
        {"id": "system", "label": "Данные / статус", "color": "#687580", "fill": "#f8fafc", "role": "Вход и решения контроллера"},
    ]
    model_labels = {item["id"]: item["label"] for item in models}
    short_titles = {
        "source": "Исходная карточка", "generator": "Генерация среды", "team": "Стратегия команды",
        "no-text": "Игра без сообщений", "critic": "Смысловая проверка", "source-behavior": "Показания и доступ",
        "accepted": "Среда принята", "repair": "Исправление", "timeout-review": "Разбор таймаута",
        "waiting": "Ожидание проверки", "stopped": "Цепочка остановлена",
    }
    for node in nodes:
        node["model"] = "system" if node["id"] in {"source", "accepted", "waiting", "stopped"} else model_by_role[node["role"]]
        node["modelLabel"] = model_labels[node["model"]]
        node["shortTitle"] = short_titles[node["id"]]

    payload = {
        "title": "Как мы генерируем среды",
        "version": "B2-minimal-v2 · срез кода на 06.12.2026, 20:46 МСК",
        "observedAt": behavior_raw["recorded_at_msk"],
        "intro": "От исходной задачи до проверенной среды. Выберите блок, чтобы прочитать описание, запрос и пример.",
        "scopeNote": "Примеры взяты из запусков до обновления проверки поведения. Новый этап показан по текущему коду; полного модельного прогона с ним ещё нет. Подготовленные и отправленные запросы отмечены отдельно.",
        "roles": [
            {"id": "source", "title": "Источник", "description": "Карточка и её исходные требования; задают границы допустимой среды."},
            {"id": "generator", "title": "Генератор", "description": "Строит кандидата среды и исполнимую стратегию."},
            {"id": "critic", "title": "Независимый критик", "description": "Сверяет исходник, модель мира, план и проверяемые требования."},
            {"id": "cpu", "title": "Программа проверки", "description": "Выполняет стратегию и конечный поиск на CPU, сохраняет результаты и статус."},
        ],
        "models": models,
        "modelScope": "Цвета моделей относятся к реальным примерам Sol A: Sol 6.2 генерирует и исправляет, Astra 6.2 рецензирует. Выбор модели в другом запуске может отличаться.",
        "sourceSnapshots": source_snapshots,
        "nodes": nodes,
        "edges": edges,
    }
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "pipeline.json").write_bytes(json_bytes(payload))
    print(f"Exported {len(nodes)} stages and {len(edges)} transitions to {DATA / 'pipeline.json'}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--research-root", type=Path, required=True,
                        help="Maintained multi-agent-communication-envs checkout (read-only)")
    args = parser.parse_args()
    export(args.research_root)


if __name__ == "__main__":
    main()
