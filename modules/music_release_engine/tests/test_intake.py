import tempfile
import unittest
from datetime import date
from pathlib import Path

from modules.music_release_engine.artwork_prompt import build_artwork_prompt
from modules.music_release_engine.intake import validate_release


class IntakeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.audio = Path(self.tmp.name) / "track.mp3"
        self.audio.write_bytes(b"test-audio-placeholder")

    def tearDown(self):
        self.tmp.cleanup()

    def test_valid_release(self):
        release = validate_release(str(self.audio), "Track", "Artist", "2026-12-05")
        self.assertEqual(release.title, "Track")
        self.assertEqual(release.release_date, date(2026, 12, 5))

    def test_missing_file_rejected(self):
        with self.assertRaises(ValueError):
            validate_release(str(self.audio) + ".missing", "Track", "Artist", "2026-12-05")

    def test_bad_date_rejected(self):
        with self.assertRaises(ValueError):
            validate_release(str(self.audio), "Track", "Artist", "tomorrow")

    def test_unsupported_extension_rejected(self):
        bad = Path(self.tmp.name) / "track.exe"
        bad.write_bytes(b"not audio")
        with self.assertRaises(ValueError):
            validate_release(str(bad), "Track", "Artist", "2026-12-05")

    def test_artwork_prompt_is_brutalist_and_square(self):
        prompt = build_artwork_prompt("Track", "Artist")
        self.assertIn("Brutalist", prompt)
        self.assertIn("1:1", prompt)


if __name__ == "__main__":
    unittest.main()
