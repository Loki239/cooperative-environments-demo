import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from output_files import ensure_new_files, write_text_new


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text())
    tasks = {task["id"]: task for task in manifest["tasks"]}
    parser = argparse.ArgumentParser(description="Replay a selected task with its saved/local CPU policy; output is controller-only.")
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--task", choices=tasks)
    parser.add_argument("--mode", choices=("distance", "relay"), default="distance", help="Graph tasks only")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.list:
        for task in tasks.values():
            print(f'{task["id"]} ({task["title_ru"]})')
        return
    if not args.task:
        parser.error("provide --list or --task")
    if args.out:
        ensure_new_files([args.out])
    if tasks[args.task]["engine"] == "anonymous_graph_boards":
        from graph.runner import run_case
        result = run_case(args.task, args.mode)
    else:
        if args.mode != "distance":
            parser.error("--mode relay applies only to graph tasks")
        from bfcl.adapter import replay_task
        result = replay_task(args.task)
    serialized = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.out:
        write_text_new(args.out, serialized)
        print(args.out)
    else:
        print(serialized, end="")


if __name__ == "__main__":
    main()
