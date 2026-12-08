#!/usr/bin/env python3
"""Prepare a portable recorded player and optionally export it; no model calls."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

SUPPORTED = {"CODE003", "CODE006", "E011", "E049", "E075", "E107", "E118", "E119", "NG012", "MAIL003"}
BOUNDS = {
    'CODE003':('V2',['docs_owner','developer']),
    'CODE006':('base',['convolution_owner','format_owner']),
    'E011':('V3',['observer','operator']),
    'E049':('V3',['A','B','C','D']),
    'E075':('V3',['customer','buyer']),
    'E107':('V2',['users','orders','products','wallet']),
    'E118':('V3',['QuoteOwner','FundingOwner']),
    'E119':('V3',['preparer','publisher']),
    'NG012':('checkpoint',['Documents','Evaluator','OfferManager']),
    'MAIL003':('L256',['actor_0','actor_1','actor_2','actor_3']),
}

def prepare(source, output):
    root = Path(__file__).resolve().parent
    raw = source.read_bytes()
    record = json.loads(raw)
    if record.get("schema") != "curated-ten-native-v1" or record.get("environment") not in SUPPORTED:
        raise ValueError("Expected curated-ten-native-v1 and one of: " + ", ".join(sorted(SUPPORTED)))
    if not record.get("steps") or not 2 <= len(record.get("actors", [])) <= 4:
        raise ValueError("A full native record with 2–4 actors and nonempty steps is required")
    variant, actors = BOUNDS[record['environment']]
    if record.get('variant') != variant or record.get('actors') != actors:
        raise ValueError(f"Unsupported variant or role order; expected {variant}, {actors}")
    expected_kind = 'event_mail' if record['environment']=='MAIL003' else 'finite'
    if record.get('kind') != expected_kind:
        raise ValueError('Unsupported native kind: expected '+expected_kind)
    if record['environment']=='MAIL003':
        cfg=record.get('config',{})
        if any(cfg.get(k)!=v for k,v in {'agents':4,'address_bits':256,'d_min':128,'max_bit_flips':63,'contacts_per_agent':16}.items()):
            raise ValueError('MAIL003 supports the selected L256 configuration only')
    if record['environment']=='E011':
        cameras=next(t['parameters']['camera'] for t in record['steps'][0]['observations']['operator']['tools'] if t['id']=='transfer_surveillance')
        if cameras != [f'camera_{i:02}' for i in range(1,17)]:
            raise ValueError('E011 requires its selected ordered 16-camera configuration')
    for step in record["steps"]:
        for key in ("before", "after", "observations", "next_observations", "calls", "sent", "delivered"):
            if key not in step:
                raise ValueError("Incomplete native step: missing " + key)
    if output.exists() and any(output.iterdir()):
        raise ValueError("Output must be empty; choose a new directory to preserve previous results")
    output.mkdir(parents=True, exist_ok=True)
    (output / "record.json").write_bytes(raw)
    for name in ("player.css", "player.js"):
        shutil.copyfile(root / name, output / name)
    shutil.copyfile(root / "player.template.html", output / "index.html")
    shutil.copytree(root / "assets", output / "assets")
    shutil.copyfile(root / "cards" / record["environment"] / "environment-card.md", output / "environment-card.md")
    (output / "episode-data.js").write_text("window.EPISODE = " + json.dumps(record, ensure_ascii=False).replace("<", "\\u003c") + ";\n")
    manifest = {"schema":"curated-ten-player-build-v1", "input":source.name, "input_sha256":hashlib.sha256(raw).hexdigest(), "record_id":record["id"], "environment":record["environment"], "kind":record["kind"], "assets":{}}
    for p in sorted(output.rglob("*")):
        if p.is_file():
            manifest["assets"][p.relative_to(output).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()
    (output / "prepare-manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    return root

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--formats", default="gif", choices=("html", "gif", "mp4", "gif,mp4"))
    args = parser.parse_args()
    root = prepare(args.input, args.output)
    if args.formats != "html":
        for extension in args.formats.split(","):
            subprocess.run([sys.executable, str(root / "export_episode.py"), "--html", str(args.output / "index.html"), "--output", str(args.output / ("episode." + extension)), "--width", "720", "--height", "720", "--fps", "20", "--hold-final", "1"], check=True)
    print(json.dumps({"record": args.input.name, "output":args.output.name, "formats":args.formats}))

if __name__ == "__main__":
    main()
