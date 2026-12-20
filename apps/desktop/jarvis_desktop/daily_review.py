"""Desktop review window for daily JARVIS proposals."""
import difflib
import json
import pathlib
import shutil
import subprocess
import os
import sys
import threading


def open_review(ui):
    tk = ui.tk
    root = pathlib.Path(__file__).resolve().parents[3]
    script = root / "scripts" / "auto-code-improve.mjs"
    pending = root / ".jarvis-proposals" / "daily" / "pending.json"
    win = tk.Toplevel(ui.root)
    win.title("JARVIS Admin · Daily improvements")
    win.geometry("720x500")
    win.configure(bg="#202123")
    win.attributes("-topmost", True)
    tk.Label(win, text="Daily improvements", bg="#202123", fg="#ededed", font=("Segoe UI", 15, "bold")).pack(anchor="w", padx=14, pady=(14, 3))
    status = tk.Label(win, bg="#202123", fg="#b7c8ff", anchor="w", justify="left", wraplength=680)
    status.pack(fill="x", padx=14, pady=(0, 8))
    area = tk.Frame(win, bg="#202123")
    area.pack(fill="both", expand=True, padx=14)
    preview = tk.Text(area, wrap="none", bg="#151619", fg="#ededed", font=("Consolas", 10), relief="flat")
    vertical = tk.Scrollbar(area, command=preview.yview)
    horizontal = tk.Scrollbar(area, orient="horizontal", command=preview.xview)
    preview.configure(yscrollcommand=vertical.set, xscrollcommand=horizontal.set)
    vertical.pack(side="right", fill="y")
    horizontal.pack(side="bottom", fill="x")
    preview.pack(side="left", fill="both", expand=True)
    bar = tk.Frame(win, bg="#202123")
    bar.pack(fill="x", padx=14, pady=12)
    busy = False
    reviewed_at = None

    def refresh():
        nonlocal reviewed_at
        if busy: return
        reviewed_at = None
        preview.configure(state="normal")
        preview.delete("1.0", "end")
        ready = False
        if not script.is_file() or not (root / ".git").exists():
            message = "Daily review is available when Desktop runs from the JARVIS source checkout."
        else:
            try:
                proposal = json.loads(pending.read_text(encoding="utf-8"))
                diff = "".join(difflib.unified_diff(proposal["source"].splitlines(True), proposal["candidate"].splitlines(True), fromfile=proposal["file"], tofile=proposal["file"] + " (proposed)"))
                preview.insert("1.0", diff or "No differences.")
                message = "Review the change below. Approval checks, commits and pushes it to main."
                ready = bool(diff)
                reviewed_at = proposal["createdAt"]
            except FileNotFoundError:
                message = "No proposal yet. Desktop checks GitHub once a day while running."
            except (ValueError, KeyError, OSError):
                message = "The proposal could not be read."
        preview.configure(state="disabled")
        status.configure(text=message)
        approve.configure(state="normal" if ready else "disabled")
        reject.configure(state="normal" if ready else "disabled")

    def act(action):
        nonlocal busy
        if busy or not reviewed_at: return
        node = shutil.which("node")
        if not node:
            status.configure(text="Node.js is required to process this proposal.")
            return
        busy = True
        approve.configure(state="disabled")
        reject.configure(state="disabled")
        reload_button.configure(state="disabled")
        status.configure(text="Processing approval…" if action == "approve" else "Rejecting proposal…")
        version = reviewed_at

        def work():
            try:
                flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                result = subprocess.run([node, str(script), action, version], cwd=root, capture_output=True, text=True, creationflags=flags, env={**os.environ, "JARVIS_PYTHON": sys.executable})
                message = (result.stdout if result.returncode == 0 else result.stderr).strip() or "Operation finished."
            except OSError as error:
                message = str(error)

            def finish():
                nonlocal busy
                busy = False
                if not win.winfo_exists(): return
                refresh()
                status.configure(text=message)
                reload_button.configure(state="normal")
            ui.q.put(("admin_callback", finish))
        threading.Thread(target=work, daemon=True).start()

    approve = ui._button(bar, "Approve & push to main", lambda: act("approve"), primary=True)
    approve.pack(side="left")
    reject = ui._button(bar, "Reject", lambda: act("reject"))
    reject.pack(side="left", padx=6)
    reload_button = ui._button(bar, "Refresh", refresh)
    reload_button.pack(side="right")
    win.protocol("WM_DELETE_WINDOW", lambda: win.destroy() if not busy else None)
    refresh()
