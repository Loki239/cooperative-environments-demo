"""Public factory for the accepted CRIME001 shared-reward environment."""

import json
from pathlib import Path

from .vendor.native_runtime.communication_runtime import ChatWorld


PACKAGE = Path(__file__).resolve().parent


def _read_json(name):
    return json.loads((PACKAGE / name).read_text(encoding="utf-8"))


_WORLD = _read_json("world.json")
_COMMUNICATION = _read_json("communication.json")
_ENSEMBLE = _read_json("ensemble.json")
CASE_IDS = tuple(item["target_case"] for item in _ENSEMBLE)


def create_environment(case_id):
    """Return the pinned native ChatWorld for one documented case ID (C1-C6)."""
    if type(case_id) is not str or case_id not in CASE_IDS:
        raise ValueError("case_id must be one of C1, C2, C3, C4, C5, C6")
    return ChatWorld(_WORLD, _COMMUNICATION, {"target_case": case_id})
