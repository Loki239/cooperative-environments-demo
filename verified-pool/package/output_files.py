from pathlib import Path


RECORD_NAMES = tuple(f"{name}.json" for name in ("BTS001", "BTS003", "LBG003", "LBG104", "LBG107")) + tuple(
    f"{name}_{mode}.json" for name in ("GRAPH_STAR", "GRAPH_PATH") for mode in ("distance", "relay")
)


def ensure_new_files(paths):
    seen = set()
    for path in map(Path, paths):
        resolved = path.resolve()
        if resolved in seen:
            raise ValueError(f"duplicate output path: {path}")
        seen.add(resolved)
        if path.exists() or path.is_symlink():
            raise FileExistsError(f"refusing to overwrite existing output: {path}")


def write_text_new(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8") as stream:
        stream.write(text)
