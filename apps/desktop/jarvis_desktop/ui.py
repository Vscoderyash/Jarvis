"""A compact, draggable Pip workspace for the JARVIS desktop assistant."""
import queue
import threading
from adaptive_style import STATUS_PT, COMPACT_PT
from daily_review import open_review


COLORS = {
    "idle": "#a7a7a7",
    "listening": "#9bb7ff",
    "thinking": "#b7c8ff",
    "speaking": "#8bd2a7",
    "busy": "#9bb7ff",
    "vr": "#50d9ff",
}


class UI:
    def __init__(self, scale=1.0, on_stop=None, on_quit=None, on_submit=None, on_listen=None, on_screen_share=None, on_camera_share=None):
        import tkinter as tk

        self.tk = tk
        self.q = queue.Queue()
        self.state = "idle"
        self.on_stop, self.on_quit = on_stop, on_quit
        self.on_submit, self.on_listen, self.on_screen_share, self.on_camera_share = on_submit, on_listen, on_screen_share, on_camera_share
        self.screen_sharing = False
        self.camera_sharing = False
        self.camera_ready = False
        self._video_lock = threading.Lock()
        self._latest_video_frame = None
        self._camera_photo = None
        self._annotation = None
        self._annotation_timer = None
        self.scale = max(0.5, min(1.5, float(scale)))
        self.root = tk.Tk()
        screen_w, screen_h = self.root.winfo_screenwidth(), self.root.winfo_screenheight()
        self.screen_height = screen_h
        self.width = max(280, min(int(420 * self.scale), screen_w - 20))
        self.height = max(280, min(int(380 * self.scale), screen_h - 80))
        self.video_height = max(120, min(int(218 * self.scale), screen_h - self.height - 70))
        self.height_with_video = min(screen_h - 16, self.height + self.video_height + 14)
        self.video_visible = False
        self.collapsed = False
        self.root.overrideredirect(True)
        self.root.attributes("-topmost", True)
        try:
            self.root.attributes("-alpha", 0.98)
        except Exception:
            pass
        x = max(8, screen_w - self.width - 24)
        y = max(8, screen_h - self.height - 72)
        self.root.geometry(f"{self.width}x{self.height}+{x}+{y}")
        self.root.configure(bg="#202123")
        self._build()
        self.root.after(60, self._tick)

    def _build(self):
        tk = self.tk
        self.shell = tk.Frame(self.root, bg="#202123", highlightbackground="#3b3c40", highlightthickness=1)
        self.shell.pack(fill="both", expand=True)

        self.header = tk.Frame(self.shell, bg="#202123", height=54)
        self.header.pack(fill="x")
        self.header.pack_propagate(False)
        self.pet = tk.Canvas(self.header, width=34, height=34, bg="#202123", highlightthickness=0)
        self.pet.pack(side="left", padx=(12, 8), pady=9)
        self._draw_pet(self.pet, 17, 17, 0.72)
        brand = tk.Frame(self.header, bg="#202123")
        brand.pack(side="left", fill="y", pady=9)
        tk.Label(brand, text="Pip", bg="#202123", fg="#ededed", font=("Segoe UI", 11, "bold")).pack(anchor="w")
        tk.Label(brand, text="JARVIS assistant", bg="#202123", fg="#929399", font=("Segoe UI", STATUS_PT)).pack(anchor="w")
        self.collapse_button = self._button(self.header, "−", self._collapse, compact=True)
        self.collapse_button.pack(side="right", padx=(2, 8), pady=10)
        self.close_button = self._button(self.header, "×", self._quit, compact=True)
        self.close_button.pack(side="right", padx=2, pady=10)
        self.admin_button = self._button(self.header, "Admin", lambda: open_review(self), compact=True)
        self.admin_button.pack(side="right", padx=4, pady=10)
        self._bind_drag(self.header)
        self._bind_drag(self.pet)
        for widget in brand.winfo_children():
            self._bind_drag(widget)

        self.video_panel = tk.Frame(self.shell, bg="#11151b", highlightbackground="#343b4a", highlightthickness=1)
        self.video_label = tk.Label(self.video_panel, text="Camera preview appears here when Virtual Reality is on.", bg="#11151b", fg="#a7a7a7", font=("Segoe UI", 8), height=4)
        self.video_label.pack(fill="both", expand=True, padx=5, pady=5)
        self._bind_drag(self.video_panel)
        self._bind_drag(self.video_label)

        self.body = tk.Frame(self.shell, bg="#202123")
        self.body.pack(fill="both", expand=True)
        self.transcript = tk.Text(
            self.body, height=10, wrap="word", state="disabled", relief="flat",
            bg="#202123", fg="#ededed", insertbackground="#ededed",
            padx=14, pady=8, font=("Segoe UI", max(9, int(10 * self.scale))),
            selectbackground="#405070", spacing1=2, spacing3=7,
        )
        self.transcript.pack(side="left", fill="both", expand=True)
        self.scroll = tk.Scrollbar(self.body, command=self.transcript.yview, bg="#2a2b2e", troughcolor="#202123", relief="flat")
        self.scroll.pack(side="right", fill="y")
        self.transcript.configure(yscrollcommand=self.scroll.set)
        self.transcript.tag_configure("you", foreground="#b7c8ff", font=("Segoe UI", max(9, int(9 * self.scale)), "bold"))
        self.transcript.tag_configure("jarvis", foreground="#8bd2a7", font=("Segoe UI", max(9, int(9 * self.scale)), "bold"))
        self.transcript.tag_configure("body", foreground="#ededed", lmargin1=2, lmargin2=2)
        self._append_message("jarvis", "Hi, I’m Pip. Tell me what you want to do, or press the mic and speak.")

        self.status_row = tk.Frame(self.shell, bg="#202123", height=30)
        self.status_row.pack(fill="x", padx=14)
        self.status_row.pack_propagate(False)
        self.status_dot = tk.Canvas(self.status_row, width=12, height=16, bg="#202123", highlightthickness=0)
        self.status_dot.pack(side="left")
        self.status_text = tk.Label(self.status_row, text="Ready when you are", bg="#202123", fg="#a7a7a7", font=("Segoe UI", STATUS_PT), anchor="w")
        self.status_text.pack(side="left", fill="x", expand=True, padx=(4, 0))
        self.status_dot.create_oval(3, 5, 9, 11, fill=COLORS["idle"], outline="")

        self.composer = tk.Frame(self.shell, bg="#2a2b2e", highlightbackground="#414247", highlightthickness=1)
        self.composer.pack(fill="x", padx=12, pady=(2, 12))
        self.entry = tk.Text(
            self.composer, height=3, wrap="word", relief="flat", borderwidth=0,
            bg="#2a2b2e", fg="#ededed", insertbackground="#ededed",
            padx=10, pady=9, font=("Segoe UI", max(9, int(10 * self.scale))),
        )
        self.entry.pack(fill="x", expand=True)
        self.placeholder = "Tell JARVIS what to do…"
        self.entry.insert("1.0", self.placeholder)
        self.entry.configure(fg="#8c8d92")
        self.entry.bind("<FocusIn>", self._clear_placeholder)
        self.entry.bind("<FocusOut>", self._restore_placeholder)
        self.entry.bind("<Return>", self._enter)
        self.entry.bind("<Shift-Return>", lambda _event: None)
        self.actions = tk.Frame(self.composer, bg="#2a2b2e")
        self.actions.pack(fill="x", padx=8, pady=(0, 8))
        self.screen_button = self._button(self.actions, "Screen off", self._toggle_screen_share)
        self.screen_button.pack(side="left")
        self.camera_button = self._button(self.actions, "Camera AI off", self._toggle_camera_share)
        self.camera_button.configure(state="disabled", disabledforeground="#77797f")
        self.camera_button.pack(side="left", padx=(5, 0))
        self.mic_button = self._button(self.actions, "🎙  Voice off", self._listen)
        self.mic_button.pack(side="left", padx=(5, 0))
        self.stop_button = self._button(self.actions, "Stop", self._stop)
        self.stop_button.pack(side="left", padx=(5, 0))
        self.send_button = self._button(self.actions, "↑", self._send, primary=True)
        self.send_button.pack(side="right")

    def _button(self, parent, label, command, compact=False, primary=False):
        bg = "#dbe5ff" if primary else ("#34363a" if not compact else "#202123")
        fg = "#151820" if primary else "#ededed"
        return self.tk.Button(
            parent, text=label, command=command, relief="flat", borderwidth=0,
            bg=bg, fg=fg, activebackground="#c8d8ff" if primary else "#414247",
            activeforeground=fg, cursor="hand2", padx=10 if not compact else 5,
            pady=5 if not compact else 2,
            font=("Segoe UI", COMPACT_PT if compact else 9, "bold"),
        )

    def _draw_pet(self, canvas, cx, cy, scale=1.0):
        def block(x, y, w, h, color):
            canvas.create_rectangle(cx + x * scale, cy + y * scale, cx + (x + w) * scale, cy + (y + h) * scale, fill=color, outline=color)
        block(-11, -10, 22, 14, "#3266ef")
        block(-8, -13, 16, 4, "#75a5ff")
        block(-7, -8, 14, 9, "#101b38")
        block(-5, -4, 3, 1, "#8efff3")
        block(2, -4, 3, 1, "#8efff3")
        block(-7, 4, 14, 6, "#3266ef")
        block(-5, 9, 4, 2, "#2f5ed0")
        block(2, 9, 4, 2, "#2f5ed0")
        block(1, -1, 13, 10, "#101b38")
        block(3, 1, 9, 6, "#263d82")
        block(6, 2, 2, 4, "#9ffcff")

    def _bind_drag(self, widget):
        widget.bind("<ButtonPress-1>", self._down)
        widget.bind("<B1-Motion>", self._move)

    def _down(self, event):
        self._dx, self._dy = event.x_root - self.root.winfo_x(), event.y_root - self.root.winfo_y()

    def _move(self, event):
        self.root.geometry(f"+{event.x_root - self._dx}+{event.y_root - self._dy}")

    def _clear_placeholder(self, _event=None):
        if self.entry.get("1.0", "end-1c") == self.placeholder:
            self.entry.delete("1.0", "end")
            self.entry.configure(fg="#ededed")

    def _restore_placeholder(self, _event=None):
        if not self.entry.get("1.0", "end-1c").strip():
            self.entry.delete("1.0", "end")
            self.entry.insert("1.0", self.placeholder)
            self.entry.configure(fg="#8c8d92")

    def _enter(self, event):
        if event.state & 0x0001:  # Shift+Enter inserts a newline.
            return None
        self._send()
        return "break"

    def _send(self):
        text = self.entry.get("1.0", "end-1c").strip()
        if not text or text == self.placeholder:
            return
        self.entry.delete("1.0", "end")
        self.entry.configure(fg="#ededed")
        if self.on_submit:
            self.on_submit(text)

    def _listen(self):
        if self.on_listen:
            enabled = self.on_listen()
            self.mic_button.configure(text="🎙  Voice on" if enabled else "🎙  Voice off",
                                      bg="#dbe5ff" if enabled else "#34363a",
                                      fg="#151820" if enabled else "#ededed")

    def _toggle_screen_share(self):
        if not self.screen_sharing:
            from tkinter import messagebox
            proceed = messagebox.askyesno(
                "Share your screen with JARVIS?",
                "While enabled, JARVIS sends a compressed image of your current desktop to the configured JARVIS API for each visual reasoning step. The desktop app does not save screenshots to disk. Turn this off at any time.",
                parent=self.root,
            )
            if not proceed:
                return
        self.screen_sharing = not self.screen_sharing
        self.screen_button.configure(
            text="Screen on" if self.screen_sharing else "Screen off",
            bg="#dbe5ff" if self.screen_sharing else "#34363a",
            fg="#151820" if self.screen_sharing else "#ededed",
        )
        if self.on_screen_share:
            self.on_screen_share(self.screen_sharing)

    def _toggle_camera_share(self):
        if not self.camera_ready:
            return
        if not self.camera_sharing:
            from tkinter import messagebox
            proceed = messagebox.askyesno(
                "Share camera images with JARVIS?",
                "The live camera preview stays on this computer. While Camera AI is on, JARVIS sends one current camera image with each active AI step so it can answer visual requests. Images are not saved by the desktop app. Turn this off at any time.",
                parent=self.root,
            )
            if not proceed:
                return
        self.camera_sharing = not self.camera_sharing
        self.camera_button.configure(
            text="Camera AI on" if self.camera_sharing else "Camera AI off",
            bg="#dbe5ff" if self.camera_sharing else "#34363a",
            fg="#151820" if self.camera_sharing else "#ededed",
        )
        if self.on_camera_share:
            self.on_camera_share(self.camera_sharing)

    def set_camera_ready(self, ready):
        self.q.put(("camera_ready", bool(ready)))

    def set_video_frame(self, jpeg):
        with self._video_lock:
            self._latest_video_frame = jpeg

    def set_screen_label(self, text, color="", position="top"):
        self.q.put(("screen_label", (text, color, position)))

    def _show_screen_label(self, text, color, position):
        if self._annotation_timer:
            self.root.after_cancel(self._annotation_timer)
            self._annotation_timer = None
        if self._annotation:
            self._annotation.destroy()
            self._annotation = None
        if not text:
            return
        tk = self.tk
        win = self._annotation = tk.Toplevel(self.root)
        win.overrideredirect(True)
        win.attributes("-topmost", True)
        bg = color if color in ("red", "blue", "green", "yellow", "purple", "white", "orange", "pink") else "#202a40"
        fg = "#111111" if color in ("yellow", "white", "orange", "pink") else "white"
        label = tk.Label(win, text=text[:120], bg=bg, fg=fg, padx=14, pady=8, font=("Segoe UI", 12, "bold"), wraplength=360)
        label.pack()
        win.update_idletasks()
        w, h = win.winfo_reqwidth(), win.winfo_reqheight()
        sw, sh = win.winfo_screenwidth(), win.winfo_screenheight()
        x = 16 if "left" in position else sw - w - 16 if "right" in position else (sw - w) // 2
        y = sh - h - 40 if "bottom" in position else (sh - h) // 2 if position in ("center", "middle") else 24
        win.geometry(f"+{max(0, x)}+{max(0, y)}")
        label.bind("<ButtonPress-1>", lambda e: setattr(win, "_drag", (e.x_root - win.winfo_x(), e.y_root - win.winfo_y())))
        label.bind("<B1-Motion>", lambda e: win.geometry(f"+{max(0, e.x_root-win._drag[0])}+{max(0, e.y_root-win._drag[1])}") if hasattr(win, "_drag") else None)
        self._annotation_timer = self.root.after(15000, lambda: self._show_screen_label("", "", "top"))

    def _set_video_visible(self, visible):
        visible = bool(visible)
        if visible == self.video_visible:
            return
        old_height = self.height_with_video if self.video_visible else self.height
        self.video_visible = visible
        if visible:
            self.video_panel.pack(fill="x", padx=12, pady=(5, 2), before=self.body)
        else:
            self.video_panel.pack_forget()
        new_height = self.height_with_video if visible else self.height
        if not self.collapsed:
            x, y = self.root.winfo_x(), self.root.winfo_y()
            y = max(8, min(self.screen_height - new_height - 8, y - (new_height - old_height)))
            self.root.geometry(f"{self.width}x{new_height}+{x}+{y}")

    def _show_video_frame(self, jpeg):
        try:
            from io import BytesIO
            from PIL import Image, ImageTk
            with Image.open(BytesIO(jpeg)) as source:
                source = source.convert("RGB")
                target_width = max(220, self.width - 38)
                target_height = max(110, self.video_height - 12)
                resampling = getattr(Image, "Resampling", Image)
                source.thumbnail((target_width, target_height), resampling.LANCZOS)
                self._camera_photo = ImageTk.PhotoImage(source)
            self.video_label.configure(image=self._camera_photo, text="", height=1)
            self._set_video_visible(True)
        except Exception as error:
            self.video_label.configure(image="", text=f"Camera preview unavailable: {error}")
            self._set_video_visible(True)

    def _stop(self):
        if self.on_stop:
            self.on_stop()

    def _quit(self):
        if self.on_quit:
            self.on_quit()
        else:
            self.close()

    def _collapse(self):
        if self.collapsed:
            self.dock.destroy()
            self.shell.pack_forget()
            target_height = self.height_with_video if self.video_visible else self.height
            self.root.geometry(f"{self.width}x{target_height}")
            self.shell.pack(fill="both", expand=True)
            self.collapsed = False
            return
        self.collapsed = True
        self.shell.pack_forget()
        self.root.geometry(f"{int(154 * self.scale)}x{int(52 * self.scale)}")
        dock = self.tk.Frame(self.root, bg="#202123", highlightbackground="#3b3c40", highlightthickness=1)
        dock.pack(fill="both", expand=True)
        self.dock = dock
        pet = self.tk.Canvas(dock, width=32, height=34, bg="#202123", highlightthickness=0)
        pet.pack(side="left", padx=6)
        self._draw_pet(pet, 16, 17, 0.7)
        label = self.tk.Label(dock, text="Pip  ·  Open", bg="#202123", fg="#ededed", font=("Segoe UI", 9, "bold"))
        label.pack(side="left", padx=2)
        for widget in (dock, pet, label):
            widget.bind("<ButtonPress-1>", self._dock_down)
            widget.bind("<B1-Motion>", self._dock_move)
            widget.bind("<ButtonRelease-1>", self._dock_up)

    def _dock_down(self, event):
        self._dock_moved = False
        self._press_x, self._press_y = event.x_root, event.y_root
        self._down(event)

    def _dock_move(self, event):
        if abs(event.x_root - self._press_x) + abs(event.y_root - self._press_y) > 4:
            self._dock_moved = True
        self._move(event)

    def _dock_up(self, _event):
        if not getattr(self, "_dock_moved", False):
            self._collapse()

    def add_message(self, role, text):
        self.q.put(("message", (role, str(text))))

    def _append_message(self, role, text):
        label = "YOU" if role in ("you", "user") else "PIP"
        tag = "you" if role in ("you", "user") else "jarvis"
        self.transcript.configure(state="normal")
        self.transcript.insert("end", label + "\n", tag)
        self.transcript.insert("end", text.strip() + "\n\n", "body")
        self.transcript.configure(state="disabled")
        self.transcript.see("end")

    def set_state(self, state, text=None):
        self.q.put(("state", (state, text)))

    def hide_for_screen_capture(self, ready):
        self.q.put(("hide", ready))

    def show_after_screen_capture(self):
        self.q.put(("show", None))

    def close(self):
        try:
            self.root.after(0, self.root.destroy)
        except Exception:
            pass

    def _tick(self):
        try:
            while True:
                kind, payload = self.q.get_nowait()
                if kind == "message":
                    self._append_message(*payload)
                elif kind == "admin_callback":
                    payload()
                elif kind == "state":
                    self.state, text = payload
                    color = COLORS.get(self.state, COLORS["idle"])
                    self.status_dot.delete("all")
                    self.status_dot.create_oval(3, 5, 9, 11, fill=color, outline="")
                    status = str(text or "Ready when you are").replace("\n", " ").strip()
                    if len(status) > 76:
                        status = status[:73] + "…"
                    self.status_text.configure(text=status, fg=color)
                elif kind == "hide":
                    self.root.withdraw()
                    payload.set()
                elif kind == "show":
                    self.root.deiconify()
                    self.root.attributes("-topmost", True)
                elif kind == "screen_label":
                    self._show_screen_label(*payload)
                elif kind == "camera_ready":
                    self.camera_ready = payload
                    self.camera_button.configure(state="normal" if payload else "disabled")
                    if not payload and self.camera_sharing:
                        self.camera_sharing = False
                        self.camera_button.configure(text="Camera AI off", bg="#34363a", fg="#ededed")
                        if self.on_camera_share:
                            self.on_camera_share(False)
                    if not payload:
                        self._set_video_visible(False)
        except queue.Empty:
            pass
        with self._video_lock:
            frame = self._latest_video_frame
            self._latest_video_frame = None
        if frame:
            self._show_video_frame(frame)
        self.root.after(60, self._tick)

    def run(self):
        self.root.mainloop()
