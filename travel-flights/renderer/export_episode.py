#!/usr/bin/env python3
"""Export a local replay HTML page to GIF or MP4 without running the model."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
from urllib.parse import quote, urlsplit


class ExportError(Exception):
    """An actionable input, renderer, browser, or encoder error."""


def frame_times(duration_ms: float, fps: float, hold_final: float) -> list[float]:
    """Sample [0, duration), then hold the exact final state for at least one frame."""
    if not math.isfinite(duration_ms) or duration_ms < 0:
        raise ExportError("durationMs must be a finite nonnegative number.")
    if not math.isfinite(fps) or not 0 < fps <= 120:
        raise ExportError("--fps must be greater than zero and at most 120.")
    if not math.isfinite(hold_final) or hold_final < 0:
        raise ExportError("--hold-final must be finite and nonnegative.")
    count = math.ceil(duration_ms * fps / 1000)
    final_count = max(1, math.ceil(hold_final * fps))
    return [min(i * 1000 / fps, duration_ms) for i in range(count)] + [duration_ms] * final_count


def sidecar_path(output: Path) -> Path:
    return output.with_name(output.name + ".export.json")


def validate_args(args: argparse.Namespace) -> None:
    args.html = args.html.expanduser().resolve()
    args.output = args.output.expanduser().resolve()
    if not args.html.is_file() or args.html.suffix.lower() not in {".html", ".htm"}:
        raise ExportError("--html must name an existing local .html or .htm file.")
    if args.output.suffix.lower() not in {".gif", ".mp4"}:
        raise ExportError("--output must end in .gif or .mp4.")
    if args.episode:
        args.episode = args.episode.expanduser().resolve()
        if not args.episode.is_file():
            raise ExportError("--episode must name an existing JSON file.")
    inputs = {args.html, args.episode} - {None}
    if args.output in inputs or sidecar_path(args.output) in inputs:
        raise ExportError("An output path would replace an input file.")
    for path in (args.output, sidecar_path(args.output)):
        if path.exists() and (not args.overwrite or not path.is_file()):
            raise ExportError(f"Output already exists: {path}. Choose another name or use --overwrite.")
    if not 1 <= args.width <= 8192 or not 1 <= args.height <= 8192:
        raise ExportError("--width and --height must be between 1 and 8192 pixels.")
    if args.timeout_ms <= 0:
        raise ExportError("--timeout-ms must be a positive integer.")
    frame_times(0, args.fps, args.hold_final)
    if args.output.suffix.lower() == ".gif" and args.fps > 100:
        raise ExportError("GIF supports centisecond timing; use --fps at most 100.")


def find_ffmpeg(explicit: str | None) -> str:
    if explicit:
        candidate = shutil.which(explicit) or str(Path(explicit).expanduser().resolve())
        if Path(candidate).is_file():
            return candidate
        raise ExportError(f"FFmpeg executable not found: {explicit}")
    if executable := shutil.which("ffmpeg"):
        return executable
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError) as exc:
        raise ExportError("Install requirements.txt, put ffmpeg on PATH, or pass --ffmpeg PATH.") from exc


@contextmanager
def serve(directory: Path):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(directory), **kwargs)

        def log_message(self, *args):
            pass

        def do_GET(self):
            if urlsplit(self.path).path == "/favicon.ico":
                self.send_response(204)
                self.end_headers()
            else:
                super().do_GET()

        def list_directory(self, path):
            self.send_error(403, "Directory listing is disabled")
            return None

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()
        worker.join()


def capture(args, directory: Path) -> tuple[list[float], float]:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise ExportError("Install requirements.txt, then run: python -m playwright install chromium") from exc
    data = json.loads(args.episode.read_text(encoding="utf-8-sig")) if args.episode else None
    errors: list[str] = []
    with serve(args.html.parent) as origin, sync_playwright() as playwright:
        options = {"headless": True, "timeout": args.timeout_ms}
        if args.browser_executable:
            options["executable_path"] = str(Path(args.browser_executable).expanduser().resolve())
        browser = playwright.chromium.launch(**options)
        try:
            page = browser.new_page(viewport={"width": args.width, "height": args.height}, device_scale_factor=1)
            page.set_default_timeout(args.timeout_ms)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            page.on("requestfailed", lambda req: errors.append(f"Request failed: {req.url}"))
            page.goto(f"{origin}/{quote(args.html.name)}?export=1", wait_until="load")
            page.wait_for_function("typeof window.episodeReplay === 'object' && window.episodeReplay !== null")
            await_renderer(page, "ready", None, args.timeout_ms)
            if args.episode:
                await_renderer(page, "loadEpisode", data, args.timeout_ms)
            duration = page.evaluate("""() => {
                const replay = window.episodeReplay;
                if (typeof replay.seek !== 'function') throw new Error('episodeReplay.seek(timeMs) is missing.');
                if (typeof replay.durationMs !== 'number' || !Number.isFinite(replay.durationMs) || replay.durationMs < 0)
                    throw new Error('episodeReplay.durationMs must be a finite nonnegative number.');
                return replay.durationMs;
            }""")
            times = frame_times(duration, args.fps, args.hold_final)
            for i, time_ms in enumerate(times):
                await_renderer(page, "seek", time_ms, args.timeout_ms)
                if errors:
                    raise ExportError("Renderer error: " + " | ".join(errors[:5]))
                page.screenshot(path=str(directory / f"{i:08d}.png"), type="png", caret="hide")
            if errors:
                raise ExportError("Renderer error: " + " | ".join(errors[:5]))
            return times, duration
        except Exception as exc:
            if errors and not isinstance(exc, ExportError):
                raise ExportError("Renderer error: " + " | ".join(errors[:5])) from exc
            raise
        finally:
            browser.close()


def await_renderer(page, operation: str, value, timeout_ms: int) -> None:
    # Playwright's default timeout does not cover promises returned by evaluate().
    page.evaluate("""async ({operation, value, timeoutMs}) => {
        let timer;
        try {
            await Promise.race([
                (async () => {
                    const replay = window.episodeReplay;
                    if (operation === 'ready') await replay.ready;
                    else {
                        if (typeof replay[operation] !== 'function')
                            throw new Error('episodeReplay.' + operation + '(...) is missing.');
                        await replay[operation](value);
                    }
                    await document.fonts.ready;
                    if (operation === 'seek')
                        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                })(),
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error('Renderer ' + operation + ' timed out after ' + timeoutMs + ' ms.')), timeoutMs);
                })
            ]);
        } finally { clearTimeout(timer); }
    }""", {"operation": operation, "value": value, "timeoutMs": timeout_ms})


def encoder_command(ffmpeg: str, frames: Path, target: Path, fps: float) -> list[str]:
    command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-framerate", str(fps), "-i", str(frames / "%08d.png")]
    if target.suffix.lower() == ".gif":
        command += ["-filter_complex", "[0:v]split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a", "-loop", "0"]
    else:
        command += ["-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart"]
    return command + [str(target)]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def publish(media: Path, metadata: Path, output: Path, overwrite: bool) -> None:
    sidecar = sidecar_path(output)
    if overwrite:
        # Two paths cannot be replaced as one atomic filesystem transaction.
        # Keep backups so failure publishing the second file restores the first.
        pairs = ((media, output), (metadata, sidecar))
        backups = {}
        for index, (_, target) in enumerate(pairs):
            if target.exists():
                backup = media.parent / f"previous-{index}"
                shutil.copy2(target, backup)
                backups[target] = backup
        replaced = []
        try:
            for source, target in pairs:
                os.replace(source, target)
                replaced.append(target)
        except OSError:
            for target in reversed(replaced):
                if target in backups:
                    os.replace(backups[target], target)
                else:
                    target.unlink(missing_ok=True)
            raise
    else:
        # Exclusive creation is portable, including filesystems without hard-link support.
        def copy_exclusive(source: Path, target: Path) -> None:
            with target.open("xb") as destination:
                try:
                    with source.open("rb") as stream:
                        shutil.copyfileobj(stream, destination)
                except OSError:
                    destination.close()
                    target.unlink(missing_ok=True)
                    raise

        copy_exclusive(media, output)
        try:
            copy_exclusive(metadata, sidecar)
        except OSError:
            output.unlink()
            raise


def export(args) -> dict:
    validate_args(args)
    ffmpeg = find_ffmpeg(args.ffmpeg)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".episode-export-", dir=args.output.parent) as temporary:
        directory = Path(temporary)
        times, duration = capture(args, directory)
        media = directory / ("encoded" + args.output.suffix.lower())
        completed = subprocess.run(encoder_command(ffmpeg, directory, media, args.fps), capture_output=True, text=True, check=False)
        if completed.returncode or not media.is_file() or media.stat().st_size == 0:
            raise ExportError("FFmpeg encoding failed: " + completed.stderr[-4000:])
        mp4 = args.output.suffix.lower() == ".mp4"
        metadata = {
            "format": "episode-export-v1", "output": args.output.name,
            "html": {"path": args.html.name, "sha256": sha256(args.html)},
            "episode": {"path": args.episode.name, "sha256": sha256(args.episode)} if args.episode else None,
            "replay_duration_ms": duration, "requested_fps": args.fps,
            "frame_count": len(times), "nominal_media_duration_seconds": len(times) / args.fps,
            "viewport": {"width": args.width, "height": args.height},
            "encoded_size": {"width": args.width + (args.width % 2 if mp4 else 0), "height": args.height + (args.height % 2 if mp4 else 0)},
            "hold_final_seconds": args.hold_final, "final_state_included": True,
            "codec": "h264/yuv420p" if mp4 else "gif/palette", "audio": False,
            "media_sha256": sha256(media),
            "timing_note": "Frames sample recorded replay time; the exact endpoint is held for at least one frame. GIF timing is quantized to centiseconds.",
        }
        metadata_file = directory / "export.json"
        metadata_file.write_text(json.dumps(metadata, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        publish(media, metadata_file, args.output, args.overwrite)
        return metadata


def parser() -> argparse.ArgumentParser:
    result = argparse.ArgumentParser(description=__doc__)
    result.add_argument("--html", required=True, type=Path, help="Standalone replay HTML; exports with ?export=1.")
    result.add_argument("--output", required=True, type=Path, help="Destination .gif or .mp4; writes an .export.json sidecar.")
    result.add_argument("--episode", type=Path, help="Optional JSON passed to episodeReplay.loadEpisode(data).")
    result.add_argument("--fps", type=float, default=20)
    result.add_argument("--width", type=int, default=720, help="Output width (default: 720 for the square slide format).")
    result.add_argument("--height", type=int, default=720, help="Output height (default: 720 for the square slide format).")
    result.add_argument("--hold-final", type=float, default=1, help="Seconds to hold the final state (default: 1; always at least one frame).")
    result.add_argument("--browser-executable", help="Optional Chromium/Chrome/Edge executable instead of Playwright's browser.")
    result.add_argument("--ffmpeg", help="FFmpeg executable; otherwise PATH or imageio-ffmpeg is used.")
    result.add_argument("--timeout-ms", type=int, default=30000, help="Timeout for browser operations and renderer promises (default: 30000).")
    result.add_argument("--overwrite", action="store_true", help="Replace existing media and metadata after successful encoding.")
    return result


def main() -> int:
    args = parser().parse_args()
    try:
        metadata = export(args)
    except Exception as exc:
        print(f"Export failed: {exc}", file=sys.stderr)
        return 1
    print(f"Created {args.output} ({metadata['frame_count']} frames)")
    print(f"Metadata: {sidecar_path(args.output)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
