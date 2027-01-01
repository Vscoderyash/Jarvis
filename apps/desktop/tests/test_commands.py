"""Golden checks for voice commands that execute on JARVIS Desktop."""
import json
import pathlib
import sys
import unittest

DESKTOP_ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(DESKTOP_ROOT / "jarvis_desktop"))

from commands import parse  # noqa: E402


class DesktopCommandGoldenTests(unittest.TestCase):
    def test_golden_commands(self):
        fixture = pathlib.Path(__file__).with_name("commands-golden.json")
        for case in json.loads(fixture.read_text(encoding="utf-8")):
            with self.subTest(text=case["text"]):
                self.assertEqual(parse(case["text"]), case["expected"])


if __name__ == "__main__":
    unittest.main()
