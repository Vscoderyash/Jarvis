"""A compact, draggable Pip workspace for the JARVIS desktop assistant."""
import queue


COLORS = {
    "idle": "#a7a7a7",
    "listening": "#9bb7ff",
    "thinking": "#b7c8ff",
    "speaking": "#8bd2a7",
    "busy": "#9bb7ff",
    "vr": "#50d9ff",
}


class UI:
    def __init__(self, scale=1.0, on_stop=None, on_quit=None, on_submit=None, on_listen=None, on_screen_share=None):
        import tkinter as tk

        self.tk = tk
        self.q = queue.Queue()
        self.state = "idle"
        self.on_stop, self.on_quit = on_stop, on_quit
        self.on_submit, self.on_listen, self.on_screen_share = on_submit, on_listen, on_screen_share
        self.screen_sharing = False
        self.scale = max(0.5, min(1.5, float(scale)))
        self.root = tk.Tk()
        screen_w, screen_h = self.root.winfo_screenwidth(), self.root.winfo_screenheight()
        self.width = max(280, min(int(420 * self.scale), screen_w - 20))
        self.height = max(280, min(int(380 * self.scale), screen_h - 80))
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
        tk.Label(brand, text="JARVIS assistant", bg="#202123", fg="#929399", font=("Segoe UI", 8)).pack(anchor="w")
        self.collapse_button = self._button(self.header, "−", self._collapse, compact=True)
        self.collapse_button.pack(side="right", padx=(2, 8), pady=10)
        self.close_button = self._button(self.header, "×", self._quit, compact=True)
        self.close_button.pack(side="right", padx=2, pady=10)
        self._bind_drag(self.header)
        self._bind_drag(self.pet)
        for widget in brand.winfo_children():
            self._bind_drag(widget)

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
        self.status_text = tk.Label(self.status_row, text="Ready when you are", bg="#202123", fg="#a7a7a7", font=("Segoe UI", 8), anchor="w")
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
        self.mic_button = self._button(self.actions, "🎙  Speak", self._listen)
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
            font=("Segoe UI", 8 if compact else 9, "bold"),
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
            self.on_listen()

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
            self.root.geometry(f"{self.width}x{self.height}")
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
        except queue.Empty:
            pass
        self.root.after(60, self._tick)

    def run(self):
        self.root.mainloop()
