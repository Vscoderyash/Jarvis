"""Unit checks for quick, machine-local JARVIS actions."""
import pathlib
import sys
import types
import unittest
from unittest.mock import patch

DESKTOP_ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(DESKTOP_ROOT / "jarvis_desktop"))

import tools as desktop_tools  # noqa: E402


class DesktopToolTests(unittest.TestCase):
    def test_windows_volume_uses_direct_percent_setter(self):
        device = types.SimpleNamespace(volume_percent=12, muted=False)
        fake_package = types.ModuleType("pycaw")
        fake_package.__path__ = []
        fake_pycaw = types.ModuleType("pycaw.pycaw")
        fake_pycaw.AudioUtilities = types.SimpleNamespace(GetSpeakers=lambda: device)
        assistant = desktop_tools.Tools(say=lambda _text: None, log=lambda _text: None)
        with patch.object(desktop_tools, "WIN", True), patch.dict(
            sys.modules, {"pycaw": fake_package, "pycaw.pycaw": fake_pycaw}
        ):
            result = assistant.execute("volume", {"op": "set", "n": 45})
        self.assertEqual(device.volume_percent, 45)
        self.assertEqual(result, "volume set to 45%")

    def test_malware_scan_runs_only_the_fixed_defender_quick_scan(self):
        assistant = desktop_tools.Tools(say=lambda _text: None, log=lambda _text: None)
        completed = types.SimpleNamespace(returncode=0, stdout="", stderr="")
        with patch.object(desktop_tools, "WIN", True), patch.object(
            desktop_tools.shutil, "which", return_value="powershell.exe"
        ), patch.object(desktop_tools.subprocess, "run", return_value=completed) as run:
            result = assistant.execute("malware_scan", {})
        self.assertIn("quick scan started", result)
        self.assertEqual(run.call_args.args[0][-2:], ["-Command", "Start-MpScan -ScanType QuickScan"])


if __name__ == "__main__":
    unittest.main()
