"""Prepare a daily proposal when Desktop runs in a source checkout."""
import pathlib
import shutil
import subprocess
import sys
import os
import threading


def start(log=print):
    root = pathlib.Path(__file__).resolve().parents[3]
    script = root / "scripts" / "auto-code-improve.mjs"
    if not (root / ".git").exists() or not script.is_file() or not (root / "index.html").is_file():
        return None
    node = shutil.which("node")
    if not node:
        log("Daily improvements need Node.js in the source checkout.")
        return None
    stopped = threading.Event()

    def run():
        while not stopped.is_set():
            try:
                flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                result = subprocess.run([node, str(script), "generate"], cwd=root, capture_output=True, text=True, creationflags=flags, env={**os.environ, "JARVIS_PYTHON": sys.executable})
                if result.stdout.strip(): log(result.stdout.strip())
                if result.returncode and result.stderr.strip(): log("Daily improvement: " + result.stderr.strip())
            except OSError as error:
                log(f"Daily improvement: {error}")
            if stopped.wait(86400): break

    threading.Thread(target=run, daemon=True, name="jarvis-daily-improvements").start()
    return stopped
