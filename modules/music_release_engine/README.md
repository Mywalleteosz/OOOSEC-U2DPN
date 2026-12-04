# Music Release Engine (draft-only)

First implementation stage for the @C0mmitment Telegram music label.

## Safety boundary
This module only validates locally supplied audio and metadata and creates a release draft plus an artwork prompt. It does **not** call Upload-Post, Telegram, OpenAI, or any publishing endpoint. It never schedules or publishes content.

## Requirements
- Python 3.10+
- No third-party dependencies for the initial validation workflow

## Prepare a draft
```bash
python -m modules.music_release_engine.cli \
  --audio ./incoming/track.mp3 \
  --title "Track title" \
  --artist "Artist name" \
  --release-date 2026-12-05 \
  --output ./drafts
```

The command creates a JSON draft and a text prompt for a square Brutalist artwork. It does not create the image or upload the audio.

## Tests
```bash
python -m unittest discover -s modules/music_release_engine/tests -v
```

Audio must be supplied by the operator. Supported file extensions: mp3, wav, m4a, ogg, flac. File extension and non-zero size are checked; actual codec integrity and duration are not yet inspected.
