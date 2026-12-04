"""CLI for creating a local, unpublished music-release draft."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

from .artwork_prompt import build_artwork_prompt
from .intake import validate_release


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate audio and prepare an unpublished release draft")
    parser.add_argument("--audio", required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--artist", required=True)
    parser.add_argument("--release-date", required=True, help="YYYY-MM-DD")
    parser.add_argument("--output", default="./drafts")
    args = parser.parse_args()

    release = validate_release(args.audio, args.title, args.artist, args.release_date)
    output = Path(args.output).expanduser().resolve()
    output.mkdir(parents=True, exist_ok=True)
    slug = "-".join(release.title.lower().split())[:60] or "untitled"
    draft = {
        "status": "draft",
        "published": False,
        "publishing_enabled": False,
        "profile": "@C0mmitment",
        "platform": "telegram",
        "format": "audio",
        "style": "Brutalist",
        "scheduled_local_time": "11:11",
        "timezone": None,
        "title": release.title,
        "artist": release.artist,
        "release_date": release.release_date.isoformat(),
        "audio_path": str(release.audio_path),
        "audio_size_bytes": release.audio_path.stat().st_size,
        "artwork": {"status": "not_generated", "aspect_ratio": "1:1"},
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
    }
    json_path = output / f"{slug}.release.json"
    prompt_path = output / f"{slug}.artwork-prompt.txt"
    json_path.write_text(json.dumps(draft, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
    prompt_path.write_text(build_artwork_prompt(release.title, release.artist) + "\\n", encoding="utf-8")
    print(f"Draft created: {json_path}")
    print(f"Artwork prompt created: {prompt_path}")
    print("SAFE MODE: no image generation, network requests, scheduling, or publishing performed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
