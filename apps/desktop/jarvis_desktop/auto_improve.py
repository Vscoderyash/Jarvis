"""Run bounded interface refinement when Desktop is inside a source checkout."""
import pathlib
import hashlib
import re
import shutil
import subprocess
import threading
import time


def refine_desktop(log=print):
    """Advance generated text sizes once per day; leave manual edits untouched."""
    target = pathlib.Path(__file__).with_name("adaptive_style.py")
    def render(status, compact):
        return f'"""Generated JARVIS Desktop interface sizes."""\nSTATUS_PT = {status}\nCOMPACT_PT = {compact}\n'
    try:
        original = target.read_text(encoding="utf-8")
        match = re.fullmatch(r'"""Generated JARVIS Desktop interface sizes\."""\nSTATUS_PT = (\d+)\nCOMPACT_PT = (\d+)\n', original)
        if not match: return
        status, compact = map(int, match.groups())
        if not (8 <= status <= 10 and 8 <= compact <= 9): return
        updated = render(min(10, status + 1), min(9, compact + 1))
        if original == updated: return
        name = hashlib.sha256(str(target.resolve()).encode()).hexdigest()[:16]
        folder = pathlib.Path.home() / "JARVIS" / "refinement" / name
        folder.mkdir(parents=True, exist_ok=True)
        state = folder / "last-update.txt"
        if state.exists() and time.time() - float(state.read_text(encoding="utf-8")) < 86400: return
        (folder / f"style-{time.time_ns()}.py").write_text(original, encoding="utf-8")
        temporary = target.with_suffix(".tmp")
        temporary.write_text(updated, encoding="utf-8")
        temporary.replace(target)
        state.write_text(str(time.time()), encoding="utf-8")
        log("JARVIS refined Desktop text sizes automatically.")
    except (OSError, ValueError) as error:
        log(f"Desktop interface refinement skipped: {error}")


def start(log=print):
    root = pathlib.Path(__file__).resolve().parents[3]
    script = root / "scripts" / "auto-improve.mjs"
    code_script = root / "scripts" / "auto-code-improve.mjs"
    if not (root / ".git").exists() or not script.is_file() or not (root / "index.html").is_file():
        return None
    node = shutil.which("node")
    if not node:
        log("Automatic interface refinement needs Node.js in the source checkout.")
        return None
    stopped = threading.Event()

    def run():
        while not stopped.is_set():
            try:
                flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                result = subprocess.run([node, str(script), "--local"], cwd=root, capture_output=True, text=True, timeout=30, creationflags=flags)
                if result.stdout.strip(): log(result.stdout.strip())
                if result.returncode and result.stderr.strip(): log("Automatic refinement: " + result.stderr.strip())
                if code_script.is_file() and not stopped.is_set():
                    result = subprocess.run([node, str(code_script)], cwd=root, capture_output=True, text=True, creationflags=flags)
                    if result.stdout.strip(): log(result.stdout.strip())
                    if result.returncode and result.stderr.strip(): log("Automatic code improvement: " + result.stderr.strip())
            except (OSError, subprocess.TimeoutExpired) as error:
                log(f"Automatic refinement: {error}")
            if stopped.wait(86400): break

    threading.Thread(target=run, daemon=True, name="jarvis-interface-refinement").start()
    return stopped
