"""Things JARVIS can do on the computer. Every tool returns a short text result the planner can reason about."""
import os, sys, time, subprocess, threading, shutil, webbrowser, datetime, pathlib, re

HOME = pathlib.Path.home()
WIN, MAC = sys.platform.startswith("win"), sys.platform == "darwin"
APPS = {  # spoken name -> (windows, mac, linux)
    "notepad": ("notepad", "TextEdit", "gedit"), "calculator": ("calc", "Calculator", "gnome-calculator"), "calc": ("calc", "Calculator", "gnome-calculator"),
    "file explorer": ("explorer", "Finder", "xdg-open ."), "explorer": ("explorer", "Finder", "xdg-open ."), "files": ("explorer", "Finder", "xdg-open ."),
    "chrome": ("chrome", "Google Chrome", "google-chrome"), "google chrome": ("chrome", "Google Chrome", "google-chrome"), "edge": ("msedge", "Microsoft Edge", "microsoft-edge"),
    "firefox": ("firefox", "Firefox", "firefox"), "word": ("winword", "Microsoft Word", "libreoffice --writer"), "excel": ("excel", "Microsoft Excel", "libreoffice --calc"),
    "powerpoint": ("powerpnt", "Microsoft PowerPoint", "libreoffice --impress"), "paint": ("mspaint", "Preview", "gimp"), "settings": ("ms-settings:", "System Settings", "gnome-control-center"),
    "task manager": ("taskmgr", "Activity Monitor", "gnome-system-monitor"), "terminal": ("wt", "Terminal", "gnome-terminal"), "command prompt": ("cmd", "Terminal", "gnome-terminal"),
    "vs code": ("code", "Visual Studio Code", "code"), "visual studio code": ("code", "Visual Studio Code", "code"), "code": ("code", "Visual Studio Code", "code"),
    "spotify": ("spotify", "Spotify", "spotify"), "camera": ("microsoft.windows.camera:", "Photo Booth", "cheese"), "snipping tool": ("snippingtool", "Screenshot", "gnome-screenshot"),
}
FOLDERS = {"downloads": "Downloads", "documents": "Documents", "desktop": "Desktop", "pictures": "Pictures", "music": "Music", "videos": "Videos", "home": ""}
BLOCKED_COMBOS = [{"ctrl", "alt", "delete"}, {"ctrl", "shift", "esc"}]
CONFIRM_COMBOS = [{"alt", "f4"}]

TOOL_DOC = """- open_app {"name"}: open an application (e.g. notepad, chrome, spotify, word).
- open_url {"url"}: open a website in the browser.
- search_web {"query"}: search Google.
- browser {"text"}: give a command to the browser extension (click X, next tab, scroll to Y, summarize this page, play the second video...).
- type_text {"text"}: type text into the focused window.
- press_keys {"keys":["ctrl","s"]}: press a key or shortcut.
- click_at {"x":0-1,"y":0-1,"label":"visible control","button":"left|right|middle"}: click a point in the shared screen image. Only use when a screen image is attached.
- move_mouse {"x":0-1,"y":0-1}: move the pointer to a normalized screen location, only when a screen image is attached.
- camera_label {"text":"short name or phrase"}: place a label above the face in the live JARVIS camera preview. This only changes the local preview, not the desktop or other apps. Use an empty string to remove it.
- scroll {"dir":"up|down"}
- media {"op":"playpause|next|prev"}
- volume {"op":"up|down|mute|set","n":0-100}
- screenshot {}
- lock_screen {}
- window {"op":"minimize|maximize|close|switch|desktop"}
- system_info {"what":"time|date|battery|cpu"}
- set_timer {"seconds":int,"label":"text"}
- take_note {"text"}
- find_file {"name"}
- open_folder {"name":"downloads|documents|desktop|pictures|music|videos|home"}
- clipboard_write {"text"}: put text on the clipboard.
- focus_window {"title"}: bring a window whose title contains this text to the front (Windows).
- list_windows {}: titles of open windows (Windows).
- open_file {"path"}: open a file inside the user's home folder.
- read_clipboard {}
- wait {"seconds":1-10}
- ask {"question"}: ask the user something and wait for the spoken answer.
- done {"summary"}: finish and tell the user the result."""


class Tools:
    def __init__(self, say, bridge=None, confirm=None, log=print, on_target=None, on_camera_label=None):
        self.say, self.bridge, self.confirm, self.log = say, bridge, confirm or (lambda q: False), log
        self.on_target = on_target
        self.on_camera_label = on_camera_label
        self._pg = None
        self._vision_input_tick = None
        self._vision_cursor = None

    @property
    def pg(self):
        if self._pg is None:
            import pyautogui
            pyautogui.FAILSAFE = True          # slam the mouse into a screen corner to abort any automation
            pyautogui.PAUSE = 0.05
            self._pg = pyautogui
        return self._pg

    def execute(self, tool, args):
        fn = getattr(self, "t_" + str(tool), None)
        if not fn:
            return f"unknown tool '{tool}'"
        try:
            return str(fn(**(args or {})))
        except TypeError as e:
            return f"bad arguments for {tool}: {e}"
        except Exception as e:  # never crash the assistant
            return f"{tool} failed: {e}"

    # ---- apps / web ----
    def t_open_app(self, name):
        key = name.lower().strip()
        spec = APPS.get(key)
        idx = 0 if WIN else 1 if MAC else 2
        if spec:
            target = spec[idx]
            if WIN:
                try: os.startfile(target); return f"opened {name}"
                except OSError: subprocess.Popen(["cmd", "/c", "start", "", target], shell=False); return f"opened {name}"
            if MAC: subprocess.Popen(["open", "-a", target]); return f"opened {name}"
            subprocess.Popen(target.split()); return f"opened {name}"
        if WIN:   # unknown app: use the Start menu search, like a person would
            self.pg.press("win"); time.sleep(0.6); self.pg.write(name, interval=0.02); time.sleep(0.8); self.pg.press("enter")
            return f"asked Windows to open '{name}'"
        if MAC: subprocess.Popen(["open", "-a", name]); return f"opened {name}"
        exe = shutil.which(name.replace(" ", "-")) or shutil.which(name)
        if exe: subprocess.Popen([exe]); return f"opened {name}"
        return f"I could not find an app called {name}"

    def t_open_url(self, url, new_tab=False):
        if not re.match(r"^https?://", url): url = "https://" + url.strip().replace(" ", "")
        if self.bridge and self.bridge.connected:
            command = f"open {url} in a new tab" if new_tab else "go to " + url
            return self.bridge.send_command(command) or "sent to the browser extension"
        if new_tab:
            webbrowser.open_new_tab(url)
            return f"opened {url} in a new tab"
        webbrowser.open(url); return f"opened {url}"

    def t_search_web(self, query):
        from urllib.parse import quote_plus
        return self.t_open_url("https://www.google.com/search?q=" + quote_plus(query))

    def t_browser(self, text):
        if self.bridge and self.bridge.connected: return self.bridge.send_command(text) or "sent to the browser extension"
        return "The browser extension is not connected. Open Chrome with the JARVIS extension, then try again."

    # ---- input ----
    def t_type_text(self, text):
        try:
            import pyperclip
            old = None
            try: old = pyperclip.paste()
            except Exception: pass
            pyperclip.copy(text); time.sleep(0.05); self.pg.hotkey("command" if MAC else "ctrl", "v"); time.sleep(0.1)
            if old is not None: pyperclip.copy(old)
        except Exception:
            self.pg.write(text, interval=0.01)
        return f"typed {len(text)} characters"

    def t_press_keys(self, keys):
        ks = [str(k).lower() for k in keys]
        combo = set(ks)
        if any(b <= combo for b in BLOCKED_COMBOS): return "that shortcut is blocked for safety"
        if any(c <= combo for c in CONFIRM_COMBOS) and not self.confirm("That will close the current window. Shall I go ahead?"): return "cancelled by the user"
        self.pg.hotkey(*ks) if len(ks) > 1 else self.pg.press(ks[0]); return "pressed " + "+".join(ks)

    @staticmethod
    def _last_user_input_tick():
        if not WIN: return None
        try:
            import ctypes

            class LastInputInfo(ctypes.Structure):
                _fields_ = [("cbSize", ctypes.c_uint), ("dwTime", ctypes.c_uint)]

            info = LastInputInfo()
            info.cbSize = ctypes.sizeof(info)
            return int(info.dwTime) if ctypes.windll.user32.GetLastInputInfo(ctypes.byref(info)) else None
        except Exception:
            return None

    def capture_screen_for_vision(self):
        """Capture a temporary, compressed screen image for a visual model request."""
        import base64
        from io import BytesIO

        self._vision_input_tick = self._last_user_input_tick()
        self._vision_cursor = tuple(self.pg.position())
        image = self.pg.screenshot()
        image.thumbnail((1600, 1000))
        image = image.convert("RGB")
        encoded = None
        for size, quality in (((1600, 1000), 68), ((1280, 800), 52), ((960, 600), 40)):
            if image.size[0] > size[0] or image.size[1] > size[1]:
                preview = image.copy()
                preview.thumbnail(size)
            else:
                preview = image
            buffer = BytesIO()
            preview.save(buffer, format="JPEG", quality=quality, optimize=True)
            if len(buffer.getvalue()) <= 2_600_000:
                encoded = buffer.getvalue()
                break
        if encoded is None:
            raise RuntimeError("The screen image is too large to send safely. Lower your display resolution and retry.")
        return base64.b64encode(encoded).decode("ascii")

    def user_took_control(self):
        """Detect physical input made after the screenshot and before the next agent action."""
        baseline = self._vision_input_tick
        current = self._last_user_input_tick()
        if baseline is not None and current is not None and current != baseline:
            return True
        if self._vision_cursor is not None:
            try:
                x, y = tuple(self.pg.position())
                old_x, old_y = self._vision_cursor
                if abs(x - old_x) + abs(y - old_y) > 18:
                    return True
            except Exception:
                pass
        return False

    def t_click_at(self, x, y, label="", button="left"):
        try:
            nx, ny = float(x), float(y)
        except (TypeError, ValueError):
            return "invalid screen coordinates"
        if not (0 <= nx <= 1 and 0 <= ny <= 1) or button not in ("left", "right", "middle"):
            return "invalid screen click"
        label = str(label or "the selected screen control")[:100]
        if re.search(r"\b(buy|purchase|pay|checkout|delete|remove|send|submit|book|transfer|subscribe|publish|post)\b", label, re.I):
            if not self.confirm(f"Click {label}? This may send, publish, purchase, or delete something."):
                return "cancelled by the user"
        width, height = self.pg.size()
        px, py = round(nx * (width - 1)), round(ny * (height - 1))
        self.pg.moveTo(px, py, duration=0.08)
        self.pg.click(px, py, button=button)
        if self.on_target: self.on_target(nx, ny, label)
        return f"clicked {label} at screen position {nx:.3f}, {ny:.3f}"

    def t_move_mouse(self, x, y):
        try:
            nx, ny = float(x), float(y)
        except (TypeError, ValueError):
            return "invalid screen coordinates"
        if not (0 <= nx <= 1 and 0 <= ny <= 1): return "invalid screen coordinates"
        width, height = self.pg.size()
        self.pg.moveTo(round(nx * (width - 1)), round(ny * (height - 1)), duration=0.12)
        return "moved pointer to the requested screen location"

    def t_camera_label(self, text=""):
        if not self.on_camera_label:
            return "The live camera preview is unavailable. Start Virtual Reality camera control first."
        value = re.sub(r"\s+", " ", str(text or "")).strip()[:48]
        return self.on_camera_label(value)

    def t_scroll(self, dir="down"):
        self.pg.scroll(-600 if dir == "down" else 600); return f"scrolled {dir}"

    def t_media(self, op):
        self.pg.press({"playpause": "playpause", "next": "nexttrack", "prev": "prevtrack"}[op]); return f"media {op}"

    def t_volume(self, op, n=None):
        if WIN:
            try:
                from pycaw.pycaw import AudioUtilities
                device = AudioUtilities.GetSpeakers()
                if op == "mute":
                    device.muted = not device.muted
                    return "muted" if device.muted else "unmuted"
                if op == "set":
                    target = max(0, min(100, int(n or 0)))
                    device.volume_percent = target
                    return f"volume set to {target}%"
                if op in ("up", "down"):
                    current = int(round(device.volume_percent))
                    target = max(0, min(100, current + (10 if op == "up" else -10)))
                    device.volume_percent = target
                    return f"volume set to {target}%"
            except Exception as error:
                self.log(f"Direct Windows volume control unavailable; using media keys ({error})")
        if op == "mute": self.pg.press("volumemute"); return "toggled mute"
        if op == "set":   # keys move ~2% per press: go to zero, then up
            for _ in range(50): self.pg.press("volumedown")
            for _ in range(int((n or 0) / 2)): self.pg.press("volumeup")
            return f"volume about {n}%"
        for _ in range(5): self.pg.press("volumeup" if op == "up" else "volumedown")
        return f"volume {op}"

    def t_window(self, op):
        mod = "command" if MAC else "alt"
        if op == "close":
            if not self.confirm("Shall I close this window?"): return "cancelled by the user"
            self.pg.hotkey("command", "w") if MAC else self.pg.hotkey("alt", "f4"); return "closed the window"
        if op == "switch": self.pg.hotkey("command" if MAC else "alt", "tab"); return "switched window"
        if op == "desktop": self.pg.hotkey("command", "f3") if MAC else self.pg.hotkey("win", "d"); return "showed the desktop"
        if op == "minimize": self.pg.hotkey("command", "m") if MAC else self.pg.hotkey("win", "down"); return "minimized"
        if op == "maximize": self.pg.hotkey("ctrl", "command", "f") if MAC else self.pg.hotkey("win", "up"); return "maximized"
        return "unknown window action"

    def t_screenshot(self):
        d = HOME / "Pictures" / "JARVIS"; d.mkdir(parents=True, exist_ok=True)
        p = d / datetime.datetime.now().strftime("screenshot_%Y%m%d_%H%M%S.png"); self.pg.screenshot(str(p)); return f"saved screenshot to {p}"

    def t_lock_screen(self):
        if WIN: subprocess.Popen(["rundll32.exe", "user32.dll,LockWorkStation"])
        elif MAC: subprocess.Popen(["pmset", "displaysleepnow"])
        else: subprocess.Popen(["loginctl", "lock-session"])
        return "locked"

    # ---- information / memory ----
    def t_system_info(self, what):
        n = datetime.datetime.now()
        if what == "time": return n.strftime("It is %I:%M %p.").lstrip("0")
        if what == "date": return n.strftime("Today is %A, %d %B %Y.")
        import psutil
        if what == "battery":
            b = psutil.sensors_battery(); return "No battery found." if not b else f"Battery is at {int(b.percent)} percent, {'charging' if b.power_plugged else 'not charging'}."
        return f"CPU is at {psutil.cpu_percent(interval=0.5)} percent and memory is at {psutil.virtual_memory().percent} percent."

    def t_malware_scan(self):
        """Ask Microsoft Defender to run a quick scan without executing user-supplied commands."""
        if not WIN:
            return "The built-in malware scan command is available on Windows with Microsoft Defender."
        powershell = shutil.which("powershell.exe") or shutil.which("powershell")
        if not powershell:
            return "I could not find Windows PowerShell to start the Defender scan."
        try:
            result = subprocess.run(
                [powershell, "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", "Start-MpScan -ScanType QuickScan"],
                capture_output=True, text=True, timeout=25,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        except subprocess.TimeoutExpired:
            return "The Microsoft Defender quick scan was requested and may still be starting. Check Windows Security for its result."
        except OSError as error:
            return f"I could not start Microsoft Defender: {error}"
        if result.returncode:
            detail = re.sub(r"\s+", " ", result.stderr or result.stdout or "").strip()[:240]
            return "Microsoft Defender could not start the quick scan." + (f" {detail}" if detail else "")
        return "Microsoft Defender quick scan started. Check Windows Security for the result; I will not call the laptop clean until the scan finishes."

    def t_set_timer(self, seconds, label="Timer"):
        seconds = max(1, int(seconds))
        threading.Timer(seconds, lambda: self.say(f"{label} is up." if label.lower() == "timer" else f"Reminder: {label}.")).start()
        return f"timer set for {seconds} seconds"

    def t_take_note(self, text):
        d = HOME / "JARVIS"; d.mkdir(exist_ok=True)
        with open(d / "notes.txt", "a", encoding="utf-8") as f: f.write(f"[{datetime.datetime.now():%Y-%m-%d %H:%M}] {text}\n")
        return "note saved"

    def t_read_clipboard(self):
        import pyperclip; return pyperclip.paste()[:500] or "the clipboard is empty"

    def t_find_file(self, name):
        name = name.lower().strip(); t0 = time.time(); hits = []
        for root, dirs, files in os.walk(HOME):
            dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("AppData", "node_modules", "Library")]
            hits += [os.path.join(root, f) for f in files if name in f.lower()]
            if len(hits) >= 5 or time.time() - t0 > 8: break
        if not hits: return f"no file matching '{name}' found"
        folder = os.path.dirname(hits[0])
        try: os.startfile(folder) if WIN else subprocess.Popen(["open" if MAC else "xdg-open", folder])
        except Exception: pass
        return "found: " + "; ".join(hits[:3])

    def t_open_folder(self, name):
        p = HOME / FOLDERS.get(name.lower(), name)
        os.startfile(p) if WIN else subprocess.Popen(["open" if MAC else "xdg-open", str(p)]); return f"opened {p.name or 'home'} folder"

    def t_clipboard_write(self, text):
        import pyperclip; pyperclip.copy(str(text)); return "copied to the clipboard"

    def t_list_windows(self):
        if not WIN: return "listing windows is only supported on Windows"
        import pygetwindow as gw
        return "; ".join(t for t in dict.fromkeys(w.title for w in gw.getAllWindows() if w.title.strip()))[:600] or "no windows found"

    def t_focus_window(self, title):
        if not WIN: return "focusing windows by title is only supported on Windows"
        import pygetwindow as gw
        ws = gw.getWindowsWithTitle(title)
        if not ws: return f"no window with '{title}' in its title"
        w = ws[0]
        try:
            if w.isMinimized: w.restore()
            w.activate()
        except Exception as e:
            self.pg.press("alt"); w.activate()
        return f"focused {w.title}"

    def t_open_file(self, path):
        p = pathlib.Path(os.path.expanduser(str(path))).resolve()
        if HOME.resolve() not in p.parents and p != HOME.resolve(): return "I only open files inside your home folder"
        if not p.exists(): return f"{p.name} does not exist"
        os.startfile(p) if WIN else subprocess.Popen(["open" if MAC else "xdg-open", str(p)]); return f"opened {p.name}"

    def t_wait(self, seconds=1):
        time.sleep(min(10, max(0, float(seconds)))); return "waited"
