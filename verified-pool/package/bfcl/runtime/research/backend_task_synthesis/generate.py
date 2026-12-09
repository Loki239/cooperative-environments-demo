"""Seeded procedural compositions of a small, pinned BFCL API subset."""
from __future__ import annotations

import itertools
import random
import copy


BACKEND_REGISTRY = (
    {"class": "GorillaFileSystem", "family": "filesystem", "role": "source"},
    {"class": "VehicleControlAPI", "family": "vehicle", "role": "source"},
    {"class": "TradingBot", "family": "trading", "role": "source"},
    {"class": "TicketAPI", "family": "ticket", "role": "ticket"},
    {"class": "TwitterAPI", "family": "posting", "role": "publisher"},
)

_ROLE_LABELS = ("A", "B", "C")
SUPPORTED_OBJECTIVE = {
    "ticket_description": "<fact label>: <observed source value>",
    "tweet_content": "<topic> | ticket <created ticket ID> | <fact label>: <observed source value>",
    "resolution": "Published as tweet <created tweet ID>",
    "ticket_status": "Resolved",
    "exact_new_tickets": 1,
    "exact_new_tweets": 1,
}

_VARIANTS = {
    "filesystem": (
        {
            "variant": "filesystem_loading_zone",
            "title": "Опубликовать статус зоны разгрузки",
            "file_name": "loading_zone.txt",
            "fact_label": "статус зоны разгрузки",
            "source_values": ("открыта для поставок", "закрыта для поставок"),
            "topic": "Обновление по зоне разгрузки",
        },
        {
            "variant": "filesystem_inspection_flag",
            "title": "Опубликовать отметку техосмотра",
            "file_name": "inspection_flag.txt",
            "fact_label": "отметка техосмотра",
            "source_values": ("техосмотр нужен", "техосмотр пройден"),
            "topic": "Обновление по техосмотру",
        },
    ),
    "vehicle": (
        {
            "variant": "vehicle_front_left_pressure",
            "title": "Опубликовать показание давления передней левой шины",
            "pressure_field": "frontLeftTirePressure",
            "fact_label": "давление передней левой шины, psi",
            "source_values": ("28.0", "35.0"),
            "topic": "Показание автомобильного датчика",
        },
        {
            "variant": "vehicle_rear_right_pressure",
            "title": "Опубликовать показание давления задней правой шины",
            "pressure_field": "rearRightTirePressure",
            "fact_label": "давление задней правой шины, psi",
            "source_values": ("29.0", "36.0"),
            "topic": "Показание автомобильного датчика",
        },
    ),
    "trading": (
        {
            "variant": "trading_acme_quote",
            "title": "Опубликовать котировку ACME",
            "symbol": "ACME",
            "fact_label": "цена ACME в USD",
            "source_values": ("42.25", "61.75"),
            "topic": "Биржевая котировка",
        },
        {
            "variant": "trading_nova_quote",
            "title": "Опубликовать котировку NOVA",
            "symbol": "NOVA",
            "fact_label": "цена NOVA в USD",
            "source_values": ("18.5", "26.5"),
            "topic": "Биржевая котировка",
        },
    ),
}


def _build_task(rng: random.Random, task_number: int, family: str, variant: dict) -> dict:
    roles = dict(zip(("source", "ticket", "publisher"), rng.sample(_ROLE_LABELS, 3)))
    if family == "vehicle":
        source_values = [f"{tenths / 10:.1f}" for tenths in sorted(rng.sample(range(260, 401), 2))]
    elif family == "trading":
        cents = sorted(rng.sample(range(2_000, 200_001, 25), 2))
        source_values = [str(value / 100) for value in cents]
    else:
        source_values = list(variant["source_values"])
    ticket_ids = sorted(rng.sample(range(100, 1_000), 2))
    tweet_ids = sorted(rng.sample(range(1_000, 10_000), 2))
    if family == "filesystem":
        source_class = "GorillaFileSystem"
        source_tool = "cat"
        source_args = {"file_name": variant["file_name"]}
        result_path = ["file_content"]
        value_map = dict(zip(source_values, source_values))
    elif family == "vehicle":
        source_class = "VehicleControlAPI"
        source_tool = "check_tire_pressure"
        source_args = {}
        result_path = [variant["pressure_field"]]
        value_map = {value: float(value) for value in source_values}
    else:
        source_class = "TradingBot"
        source_tool = "get_stock_info"
        source_args = {"symbol": variant["symbol"]}
        result_path = ["price"]
        value_map = {value: float(value) for value in source_values}

    worlds = [
        {
            "source_value": source_value,
            "ticket_counter": ticket_id,
            "tweet_counter": tweet_id,
        }
        for source_value, ticket_id, tweet_id in itertools.product(
            source_values, ticket_ids, tweet_ids
        )
    ]
    rng.shuffle(worlds)

    return {
        "schema_version": "backend-task-synthesis/v1",
        "id": f"BTS{task_number:03d}",
        "family": family,
        "variant": variant["variant"],
        "title": variant["title"],
        "description": (
            f"Считайте данные «{variant['fact_label']}» через {source_class}, "
            "создайте заявку с фактическим значением, опубликуйте значение и ID "
            "созданной заявки, затем закройте её с ID публикации."
        ),
        "roles": roles,
        "backends": [source_class, "TicketAPI", "TwitterAPI"],
        "public_domains": {
            "source_values": source_values,
            "ticket_initial_ids": ticket_ids,
            "tweet_initial_ids": tweet_ids,
        },
        "worlds": worlds,
        "source_contract": {
            "class": source_class,
            "tool": source_tool,
            "args": source_args,
            "result_path": result_path,
            "fact_label": variant["fact_label"],
            "value_map": value_map,
        },
        "ticket_contract": {
            "class": "TicketAPI",
            "tool": "create_ticket",
            "title": variant["title"],
            "priority": 3,
            "current_user": "support",
        },
        "publisher_contract": {
            "class": "TwitterAPI",
            "tool": "post_tweet",
            "username": "pilot_publisher",
            "password": "local-pilot-password",
            "topic": variant["topic"],
        },
        "objective": copy.deepcopy(SUPPORTED_OBJECTIVE),
        "provenance": {
            "kind": "procedural_composition",
            "source": "Pinned local BFCL executable backend snapshot",
            "scope": (
                "Соединяет операции существующих API фиксированным расписанием передач; "
                "не вводит новые механики бэкенда или произвольный генерируемый код."
            ),
        },
        "generation": {"selection_method": "seeded_random_sample_with_compatibility_quota"},
    }


def generate_tasks(seed: int, count: int = 6) -> list[dict]:
    """Generate up to six compatible tasks, two variants per source family."""
    if isinstance(seed, bool) or not isinstance(seed, int):
        raise ValueError("seed must be an integer")
    if isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= 6:
        raise ValueError("count must be an integer from 1 through 6")

    rng = random.Random(seed)
    family_quota = {family: count // 3 for family in _VARIANTS}
    for family in rng.sample(list(_VARIANTS), count % 3):
        family_quota[family] += 1

    accepted: list[dict] = []
    used_variants: dict[str, set[str]] = {family: set() for family in _VARIANTS}
    rejected_draws = 0
    while len(accepted) < count:
        draw = rng.sample(BACKEND_REGISTRY, 3)
        classes = {item["class"] for item in draw}
        source_backends = [item for item in draw if item["role"] == "source"]
        if (
            len(source_backends) != 1
            or "TicketAPI" not in classes
            or "TwitterAPI" not in classes
        ):
            rejected_draws += 1
            continue

        family = source_backends[0]["family"]
        if len(accepted) >= count or len(used_variants[family]) >= family_quota[family]:
            rejected_draws += 1
            continue
        remaining = [
            variant
            for variant in _VARIANTS[family]
            if variant["variant"] not in used_variants[family]
        ]
        variant = rng.choice(remaining)
        used_variants[family].add(variant["variant"])
        task = _build_task(rng, len(accepted) + 1, family, variant)
        task["generation"].update({"seed": seed, "rejected_draws_before_acceptance": rejected_draws})
        rejected_draws = 0
        accepted.append(task)

    return accepted
