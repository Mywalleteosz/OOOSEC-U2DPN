"""Local audio intake and metadata validation. No network or publishing calls."""
from dataclasses import dataclass
from datetime import date
from pathlib import Path

SUPPORTED_AUDIO = {".mp3", ".wav", ".m4a", ".ogg", ".flac"}
MAX_AUDIO_BYTES = 200 * 1024 * 1024


@dataclass(frozen=True)
class ReleaseInput:
    audio_path: Path
    title: str
    artist: str
    release_date: date


def validate_release(audio_path: str, title: str, artist: str, release_date: str) -> ReleaseInput:
    path = Path(audio_path).expanduser().resolve()
    if not path.exists() or not path.is_file():
        raise ValueError(f"Audio file not found: {path}")
    if path.suffix.lower() not in SUPPORTED_AUDIO:
        raise ValueError(f"Unsupported audio extension: {path.suffix}")
    size = path.stat().st_size
    if size <= 0:
        raise ValueError("Audio file is empty")
    if size > MAX_AUDIO_BYTES:
        raise ValueError("Audio file exceeds the 200 MiB initial limit")
    clean_title, clean_artist = title.strip(), artist.strip()
    if not clean_title or len(clean_title) > 120:
        raise ValueError("Title must contain 1–120 characters")
    if not clean_artist or len(clean_artist) > 120:
        raise ValueError("Artist must contain 1–120 characters")
    try:
        parsed_date = date.fromisoformat(release_date)
    except ValueError as exc:
        raise ValueError("Release date must use YYYY-MM-DD") from exc
    return ReleaseInput(path, clean_title, clean_artist, parsed_date)
