"""JARVIS Desktop: hears you anywhere on your computer, thinks, acts, and answers in a natural male voice."""
import json, os, queue, re, sys, threading, time, pathlib

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
def _check_deps():
    import importlib.util
    need = {"requests": "requests", "websockets": "websockets", "numpy": "numpy", "sounddevice": "sounddevice",
            "pyautogui": "pyautogui", "pyperclip": "pyperclip", "psutil": "psutil"}
    missing = [pkg for mod, pkg in need.items() if importlib.util.find_spec(mod) is None]
    if importlib.util.find_spec("faster_whisper") is None and importlib.util.find_spec("vosk") is None: missing.append("vosk")
    if missing:
        print("\nJARVIS is missing these packages: " + ", ".join(missing))
        print("Fix: double-click install_windows.bat (Windows) or run install_mac_linux.sh, then start JARVIS again.")
        print("(If you did run the installer, start JARVIS with start_jarvis.bat, not by running main.py directly.)")
        input("\nPress Enter to close...")
        raise SystemExit(1)


if __name__ == "__main__" and "--skip-check" not in sys.argv:
    _check_deps()

from commands import parse, split, norm            # noqa: E402
from tools import Tools                            # noqa: E402
from brain import Brain                            # noqa: E402
from mouth import Mouth                            # noqa: E402
from bridge import Bridge                          # noqa: E402
from memory import Memory                          # noqa: E402
from handcontrol import HandController              # noqa: E402
from auto_improve import start as start_auto_improve  # noqa: E402

DEFAULTS = {"api_url": "https://jarvisv02.vercel.app/api/chat", "address": "sir", "voice": "en-GB-RyanNeural", "speak": True, "speech_rate": "+0%", "system_speech_rate": 165, "whisper_model": "small",
            "language": "auto", "wake_word": "jarvis", "wake_required": True, "active_seconds": 12, "mic_device": None, "bridge_port": 8765, "ui_scale": 1.0, "max_steps": 12, "brain": "fast",
            "brain_backend": "remote", "local_llm_url": "http://127.0.0.1:9931/v1/chat/completions", "local_model_id": "gemma-3-1b-it-qat-Q4_0", "local_llm_max_tokens": 384, "local_llm_timeout": 180,
            "vr_response": 0.4, "vr_deadzone": 0.003, "vr_scroll_speed": 1.0, "vr_pinch_press_ratio": 0.30, "vr_pinch_release_ratio": 0.48, "vr_stable_frames": 2, "vr_detection_confidence": 0.55, "vr_presence_confidence": 0.5, "vr_tracking_confidence": 0.5}
WAKE_WORDS = ["jarvis", "jarvas", "jarves", "jervis", "javis", "jar vis", "jar this", "jar is", "garvis", "gar vis", "charvis", "travis", "service", "java is", "jarvic"]


def make_wake(cfg):
    words = sorted(set(WAKE_WORDS + [cfg.get("wake_word", "jarvis").lower()] + [w.lower() for w in cfg.get("wake_aliases", [])]), key=len, reverse=True)
    return re.compile(r"^\W*(?:hey |ok |okay )?(?:" + "|".join(re.escape(w) for w in words) + r")\b[\s,.:!?-]*", re.I)
YES = re.compile(r"\b(yes|yeah|yep|sure|go ahead|do it|confirm|proceed|okay|ok)\b", re.I)
ACK = {"volume", "media", "scroll", "press_keys", "type_text", "window", "open_app", "open_url", "search_web", "lock_screen", "browser", "take_note", "set_timer", "open_folder"}


def load_cfg():
    cfg = dict(DEFAULTS)
    p = HERE / "config.json"
    if p.exists():
        try: cfg.update(json.loads(p.read_text(encoding="utf-8")))
        except ValueError: print("config.json is not valid JSON; using defaults")
    return cfg


class App:
    def __init__(self, use_ui=True):
        self.cfg = load_cfg()
        self.running, self.active_until = True, 0.0
        self.screen_sharing = False
        self.camera_sharing = False
        self.voice_conversation = False
        self.auto_improve_stop = None
        self.pending_tasks = queue.Queue()
        self.asking_user = threading.Event()
        self.command_lock = threading.Lock()
        self.mic_lock = threading.Lock()
        self.wake = make_wake(self.cfg)
        self.ui = None
        self.mouth = Mouth(self.cfg, self.log)
        self.bridge = Bridge(self.cfg["bridge_port"], on_say=self.mouth.say, log=self.log)
        self.hand_control = HandController(
            on_state=self.on_hand_state,
            log=self.log,
            camera_index=self.cfg.get("camera_index", 0),
            settings=self.cfg,
            on_frame=self.on_camera_frame,
        )
        self.tools = Tools(say=self.say, bridge=self.bridge, confirm=self.confirm, log=self.log, on_camera_label=self.hand_control.set_face_label)
        self.memory = Memory()
        self.brain = Brain(
            self.cfg, self.tools, self.say, self.ask_user, self.log, memory=self.memory,
            screen_capture=self.capture_screen_for_vision, screen_enabled=lambda: self.screen_sharing,
            camera_capture=self.hand_control.latest_frame_base64, camera_enabled=lambda: self.camera_sharing,
        )
        self.awaiting_lesson, self.hints = False, 0
        self.ears = None
        if use_ui:
            try:
                from ui import UI
                self.ui = UI(
                    self.cfg["ui_scale"], on_stop=self.stop_task, on_quit=self.quit,
                    on_submit=self.submit_ui, on_listen=self.activate_listening,
                    on_screen_share=self.set_screen_sharing, on_camera_share=self.set_camera_sharing,
                )
            except Exception as e:
                self.log(f"(no window UI: {e})")

    # ---- plumbing ----
    def log(self, msg):
        print(msg, flush=True)
        if not self.ui: return
        if msg.startswith("PLAN:"):
            self.state("thinking", "Plan ready · " + msg[6:].strip())
            return
        if msg.startswith("THOUGHT:"):
            self.state("thinking", "Thinking · " + msg[8:].strip())
            return
        if msg.startswith("ACTION:"):
            action = msg[7:].strip().split(" ", 1)[0]
            labels = {
                "open_app": "Opening an app", "open_url": "Opening a website", "search_web": "Searching the web",
                "browser": "Working in the browser", "type_text": "Typing", "press_keys": "Using a keyboard shortcut",
                "scroll": "Scrolling", "media": "Controlling media", "volume": "Changing volume",
                "window": "Changing the active window", "screenshot": "Taking a screenshot", "find_file": "Finding a file",
                "open_folder": "Opening a folder", "open_file": "Opening a file", "focus_window": "Switching windows",
                "list_windows": "Checking open windows", "read_clipboard": "Reading the clipboard", "clipboard_write": "Copying text",
                "take_note": "Saving a note", "set_timer": "Setting a timer", "system_info": "Checking system information",
                "click_at": "Clicking the screen", "move_mouse": "Moving the pointer",
                "wait": "Waiting for the app",
            }
            self.state("busy", labels.get(action, "Working on your task"))
    def state(self, st, text=None):
        if self.ui: self.ui.set_state(st, text)
    def say(self, text, fast=False):
        self.log("JARVIS: " + text)
        if self.ui: self.ui.add_message("jarvis", text)
        self.state("speaking", text); self.mouth.say(text, fast=fast)
    def stop_task(self):
        self.brain.abort(); self.brain.paused_goal = None
        while True:
            try: self.pending_tasks.get_nowait()
            except queue.Empty: break
        self.mouth.stop(); self.state("idle", "Stopped.")
    def submit_ui(self, text):
        threading.Thread(target=self.handle, args=(text,), daemon=True, name="jarvis-ui-task").start()
    def set_screen_sharing(self, enabled):
        was_enabled = self.screen_sharing
        self.screen_sharing = bool(enabled)
        if was_enabled and not self.screen_sharing and self.command_lock.locked():
            self.brain.revoke_screen()
        state = "busy" if self.command_lock.locked() else "idle"
        self.state(state, "Screen sharing on · images are sent only during active tasks" if self.screen_sharing else "Screen sharing off")
    def set_camera_sharing(self, enabled):
        self.camera_sharing = bool(enabled)
        state = "busy" if self.command_lock.locked() else "idle"
        self.state(state, "Camera AI on · temporary frames are sent during active tasks" if self.camera_sharing else "Camera AI off · preview stays on this computer")
    def on_hand_state(self, active, text):
        self.state("vr" if active else "idle", text)
        if self.ui:
            self.ui.set_camera_ready(active and bool(self.hand_control.latest_frame_base64()))
        if not active and self.camera_sharing:
            self.set_camera_sharing(False)
    def on_camera_frame(self, frame):
        if self.ui:
            self.ui.set_video_frame(frame)
            self.ui.set_camera_ready(frame is not None)
    def capture_screen_for_vision(self):
        ui = self.ui
        if ui:
            ready = threading.Event()
            ui.hide_for_screen_capture(ready)
            if not ready.wait(1.0):
                raise RuntimeError("Pip could not hide its window before taking the screen image. Try again.")
        try:
            if ui: time.sleep(0.06)  # Let the window manager finish hiding Pip before the capture.
            return self.tools.capture_screen_for_vision()
        finally:
            if ui: ui.show_after_screen_capture()
    def activate_listening(self):
        if not self.ears:
            self.state("listening", "Starting the microphone…")
            return False
        self.voice_conversation = not self.voice_conversation
        if self.voice_conversation:
            self.mouth.stop()
            self.active_until = time.time() + 30
            self.state("listening", "Voice conversation on · speak now")
        else:
            self.state("idle", "Voice conversation off · say the wake word")
        return self.voice_conversation
    def hear(self, timeout=None):
        if not self.ears: return ""
        with self.mic_lock:
            return self.ears.hear(timeout=timeout)
    def quit(self):
        self.running = False
        if self.auto_improve_stop: self.auto_improve_stop.set()
        self.brain.abort()
        self.hand_control.stop()
        if self.ui: self.ui.close()
    def wait_quiet(self):
        while self.mouth.busy(): time.sleep(0.05)
    def ask_user(self, q):
        self.asking_user.set()
        try:
            self.say(q); self.wait_quiet(); self.state("listening", q)
            t = self.hear(timeout=12); self.log("YOU: " + t); return "" if self.brain.cancelled else t
        finally:
            self.asking_user.clear()
    def confirm(self, q):
        self.asking_user.set()
        try:
            self.say(q); self.wait_quiet(); self.state("listening", q)
            return not self.brain.cancelled and bool(YES.search(self.hear(timeout=8).lower()))
        finally:
            self.asking_user.clear()

    # ---- understanding ----
    def handle(self, text, from_voice=False):
        if not self.command_lock.acquire(blocking=False):
            self.pending_tasks.put((text, from_voice))
            self.brain.abort()
            self.state("busy", "Pausing the current step to follow your update…")
            if self.ui: self.ui.add_message("you", text)
            return
        try:
            current, record_input, voice_input = text, True, from_voice
            while current and self.running:
                self.brain.cancelled = False
                self.brain.screen_revoked = False
                self._handle(current, record_input=record_input, from_voice=voice_input)
                try:
                    current, voice_input = self.pending_tasks.get_nowait()
                    record_input = False
                except queue.Empty:
                    current = None
        finally:
            self.command_lock.release()

    def _handle(self, text, record_input=True, from_voice=False):
        text = norm(self.memory.fix(text))
        self.log("YOU: " + text); self.state("busy", text)
        if self.ui and record_input: self.ui.add_message("you", text)
        if self.awaiting_lesson:
            self.awaiting_lesson = False
            if not re.fullmatch(r"(cancel|never mind|stop)\W*", text, re.I):
                self.memory.add_lesson(text); self.say("Understood. I will do it that way next time.")
            return
        if not parse(text): text = self.memory.expand(text)
        for part in split(text):
            cmd = parse(part)
            if cmd: self.run_tool(cmd["tool"], cmd["args"], part)
            else:
                self.state("thinking", "Thinking: " + part)
                fast_voice = from_voice or self.voice_conversation
                if fast_voice: self.say("One moment.", fast=True)
                try: reply = self.brain.run(part, fast=fast_voice)
                except Exception as e: reply = f"I could not reach my brain: {e}"
                self.say(reply)
                if self.brain.cancelled:
                    self.state("idle", "Paused · say ‘continue’ when ready" if self.brain.paused_goal else "Stopped.")
                    return
                if self.hints < 3 and self.memory.last_goal == part: self.hints += 1; self.log("(say 'good job' or 'that was wrong' and I will learn from it)")
            if self.brain.cancelled: return
        self.state("idle", "Listening for “" + self.cfg["wake_word"].title() + "”")

    def run_tool(self, tool, args, original):
        if tool == "_stop": self.stop_task(); return
        if tool == "_camera_label":
            self.say(self.hand_control.set_face_label(**args)); return
        if tool == "_screen_label":
            if not self.ui: self.say("Screen labels require the Desktop window."); return
            self.ui.set_screen_label(**args)
            self.say("Screen label added." if args["text"] else "Screen label cleared."); return
        if tool == "_vr_start":
            _started, message = self.hand_control.start(); self.say(message); return
        if tool == "_vr_stop":
            _stopped, message = self.hand_control.stop(); self.say(message); return
        if tool == "_vr_pause":
            _paused, message = self.hand_control.pause(); self.say(message); return
        if tool == "_vr_resume":
            _resumed, message = self.hand_control.resume(); self.say(message); return
        if tool == "_vr_keyboard":
            _changed, message = self.hand_control.set_keyboard_mode(True); self.say(message); return
        if tool == "_vr_browse":
            _changed, message = self.hand_control.set_keyboard_mode(False); self.say(message); return
        if tool.startswith("_") and tool not in ("_exit",): self.learn(tool, args); return
        if tool == "_exit": self.say(f"Goodbye, {self.cfg['address']}."); self.wait_quiet(); self.quit(); return
        if tool in ("open_url", "search_web") and self.bridge.connected and tool == "open_url":
            self.say("Right away."); self.bridge.send_command("go to " + args["url"]); return
        if tool == "search_web" and self.bridge.connected:
            self.say("Searching."); self.bridge.send_command("search " + args["query"]); return
        labels = {"open_app": "Opening " + str(args.get("name", "app")), "open_url": "Opening website", "search_web": "Searching the web", "browser": "Working in the browser", "type_text": "Typing", "scroll": "Scrolling", "screenshot": "Taking a screenshot", "open_folder": "Opening a folder", "open_file": "Opening a file", "window": "Changing the active window"}
        if tool in labels: self.state("busy", labels[tool])
        result = self.tools.execute(tool, args)
        self.log(f"{tool} -> {result}")
        if tool in ("system_info", "find_file", "screenshot"): self.say(result)
        elif tool == "browser": self.say("Done." if "sent" in result else result)
        elif tool in ACK: self.say(result if re.search(r"failed|could not|unknown|blocked|cancelled|not connected|no such", result, re.I) else "Done.")
        else: self.say(result)

    def learn(self, tool, a):
        m = self.memory
        if tool == "_teach":
            if m.teach(a["phrase"], a["action"]): self.say(f"Learned. When you say {a['phrase']}, I will {a['action']}.")
        elif tool == "_alias": m.alias(a["frm"], a["to"]); self.say(f"Got it. When I hear {a['frm']}, I will read it as {a['to']}.")
        elif tool == "_fact": self.say("I will remember that." if m.fact(a["text"]) else "I will not store passwords, PINs or card details.")
        elif tool == "_forget":
            if a["q"] == "*":
                if not self.confirm("Shall I erase everything I have learned?"): self.say("Cancelled."); return
                m.forget_all(); self.say("Memory cleared.")
            else:
                n = m.forget(a["q"]); self.say(f"Forgot {n} item{'s' if n != 1 else ''}." if n else f"I have nothing learned about {a['q']}.")
        elif tool == "_list":
            items = m.listing(); self.log("LEARNED:\n" + "\n".join(items)); self.say(f"I have learned {len(items)} things. They are listed in the window and in the log." if items else "Nothing yet.")
        elif tool == "_good": m.mark_good(); self.say("Glad that worked. I will repeat that approach.")
        elif tool == "_bad": self.awaiting_lesson = True; self.say("Sorry about that. What should I have done instead?")
        if self.ears: self.ears.vocab = m.vocab()

    # ---- main loop ----
    def listen_loop(self):
        from ears import Ears
        self.ears = Ears(self.cfg, self.mouth.busy, self.log)
        self.state("busy", "Loading…")
        self.ears.vocab = self.memory.vocab()
        try: self.ears.start()
        except Exception as e:
            self.log(f"Could not start the microphone or speech model: {e}"); self.state("idle", "Mic error"); return
        self.say(f"Good day, {self.cfg['address']}. JARVIS online.")
        self.wait_quiet()
        while self.running:
            if self.asking_user.is_set():
                time.sleep(0.1)
                continue
            self.state("listening" if time.time() < self.active_until else "idle", "Listening…" if time.time() < self.active_until else f"Say “{self.cfg['wake_word'].title()}”")
            text = self.hear(timeout=1)
            if not text: continue
            self.log("HEARD: " + text)
            self.state("listening", "Heard: " + text[:120])
            if self.command_lock.locked():
                if self.cfg["wake_required"]:
                    m = self.wake.match(text)
                    if m:
                        rest = text[m.end():].strip()
                        self.active_until = time.time() + self.cfg["active_seconds"]
                        if not rest: self.say(f"Yes, {self.cfg['address']}?"); continue
                        text = rest
                    elif time.time() > self.active_until and not self.voice_conversation:
                        continue
                self.handle(text, from_voice=True)
                self.active_until = time.time() + self.cfg["active_seconds"]
                continue
            if self.cfg["wake_required"]:
                m = self.wake.match(text)
                parsed = parse(text)
                direct_vr = bool(parsed and parsed.get("tool") in ("_vr_start", "_vr_stop", "_vr_pause", "_vr_resume", "_vr_keyboard", "_vr_browse"))
                if m:
                    rest = text[m.end():].strip()
                    self.active_until = time.time() + self.cfg["active_seconds"]
                    if not rest: self.say(f"Yes, {self.cfg['address']}?"); continue
                    text = rest
                elif time.time() > self.active_until and not direct_vr and not self.voice_conversation: continue
            self.handle(text, from_voice=True)
            self.active_until = time.time() + self.cfg["active_seconds"]

    def run(self):
        self.auto_improve_stop = start_auto_improve(self.log)
        self.bridge.start()
        t = threading.Thread(target=self.listen_loop, daemon=True); t.start()
        if self.ui: self.ui.run()
        else:
            while self.running and t.is_alive(): time.sleep(0.3)


if __name__ == "__main__":
    App(use_ui="--no-ui" not in sys.argv).run()
