JARVIS DESKTOP  (by Yash Raj)
Hears you anywhere on your computer, thinks, acts, and answers in a natural male voice.
Pairs with the JARVIS browser extension so one voice controls both your PC and Chrome.

INSTALL (Windows)
 1. You need Python 3.10 or newer (3.11 or 3.12 are recommended for accurate Whisper speech recognition; Python 3.14+ uses the lighter, English-focused Vosk engine). Pillow 9.1 or newer is installed from requirements.txt for the embedded live camera preview.
    If you have none, the installer offers to install Python 3.11 for you.
 2. Unzip this folder somewhere simple (like C:\JARVIS) and double-click start_jarvis.bat. If JARVIS is not installed yet it runs install_windows.bat for you
    (a few minutes, needs internet). You can also run install_windows.bat yourself first.
 3. Next time just double-click start_jarvis.bat. First run downloads the speech model (about 250 MB) once.
 Mac/Linux: run ./install_mac_linux.sh (needs python3.10-3.12), then  source venv/bin/activate && python jarvis_desktop/main.py
 (Mac needs microphone + accessibility permission for Terminal: System Settings > Privacy & Security. Screen-aware control also needs Screen Recording permission.)

USE
 Daily improvements: Run Desktop from the JARVIS source checkout with Node.js, npm, Git and project dependencies installed. While running, it fetches main and prepares a proposal at most once per day. Open Admin to review the diff, approve or reject it. Approval runs workspace checks, commits the file and pushes to main. The checkout must be clean and current. A standalone Desktop ZIP cannot review or edit the source checkout. See the root README for details.
 Click Voice off in Pip to start a hands-free conversation without repeating the wake word. Click Voice on to return to wake-word mode. Turning it on while JARVIS speaks stops the current voice output. The microphone pauses while JARVIS speaks to avoid hearing its own voice; use Stop to interrupt a task. Each microphone AI request gets a short acknowledgement from the local system voice while JARVIS works, and uses the quick reasoning path to skip a separate planning request. The final answer uses the configured voice. Set speech_end_ms in config.json to adjust the pause before a spoken phrase is processed (450–1500 ms).
 Say "Jarvis" then your command. After he answers you can keep talking for 12 seconds without repeating "Jarvis".
 Examples:
   "Jarvis, open Notepad and type hello then press enter"     "volume up" / "set volume to 40" / "mute"
   "open Chrome" / "open youtube" / "search for cheap flights" "pause" / "next song" / "take a screenshot"
   "set a timer for 10 minutes" / "remind me in 5 minutes to call mom" / "take a note buy milk"
   "what's the battery" / "what time is it" / "lock the screen" / "find file resume" / "open downloads folder"
   "click sign in" / "next tab" / "summarize this page"  (go to the browser extension when it is connected)
   Ask for desktop tasks in your own words. Requests outside the instant shortcuts (for example, "plan my week", "write an email about...", "find me a recipe and open it") go to the thinking brain:
   it works out what you want, makes a plan, does one step at a time, checks each result and changes tactics if something fails.
 Pip stays on top as a compact task window with a conversation, task input, mic, Stop, and a collapsible dock. Drag the header to move it. Click × to quit.
 Screen-aware computer control is opt-in: click Screen off, review the sharing notice, and confirm to enable it. During a task, JARVIS captures a compressed desktop image for each reasoning step and sends it to the configured JARVIS API. Images are held in memory and are not saved by the desktop app. Turn screen sharing off at any time; on Windows, mouse or keyboard activity during a model step pauses JARVIS before its next action. On other platforms, mouse movement pauses it. Say “continue” to resume.
 When Virtual Reality is running, Pip also shows a live camera preview. The preview and face labels stay on this computer by default. Press Camera AI on to share one current camera image with each active AI step; JARVIS can then add or remove a short label above the detected face in the local preview. Camera sharing asks for confirmation and can be turned off at any time. Neither screen nor camera images are saved by the desktop app.
 In Voice on mode, say “add a blue label saying Yash above my head” with Virtual Reality running. For a temporary desktop label say “put a red label saying Review at top left of the screen”. It appears for 15 seconds and can be dragged. Say “clear screen annotations” to remove it. Supported colors: red, blue, green, yellow, purple, white, orange, pink.
 Screen clicks and typing use the normal desktop input APIs and work in ordinary visible apps. Windows UAC, the lock screen, secure login surfaces, and apps that block automation remain controlled by the operating system or app. macOS needs Accessibility and Screen Recording permissions. Linux screen capture and input depend on the desktop session; Wayland may restrict global capture or input, so X11 is the supported path for broad desktop control.
 Safety: slam the mouse into a screen corner to abort any automation. Closing windows (Alt+F4) asks you to say "yes" first.
 Ctrl+Alt+Del and Task Manager shortcuts are blocked. It never runs shell commands or deletes files.

TEACH IT  (it learns from you and remembers between sessions, saved in your JARVIS folder: memory.json)
 Shortcuts:   "Jarvis, when I say lunch time, open notepad then type eat lunch"   -> then just say "lunch time"
 Voice fixes: "when you hear nodepad I mean notepad"   (your words are also fed to the speech recogniser, so it hears them better)
 Facts:       "remember that my name is Yash"  (never passwords, PINs or card details)
 Feedback:    after a task say "good job" (it repeats that approach) or "that was wrong" and tell it what to do instead; it applies this to similar tasks
 Manage:      "what have you learned", "forget lunch time", "forget everything". Copy memory.json to move your training to another PC.
 Brain:       config.json  "brain": "fast" (skips the separate plan call) or "smart" (plans first and uses deeper reasoning)
 Backend:     config.json  "brain_backend": "remote" (default) or "local" (Pip uses the on-device model server)
 New abilities: focus a window by title, list windows, open a file, write to the clipboard.

LOCAL OFFLINE MODEL FOR PIP
 1. Install the local runtime once: open a terminal and run `winget install -e --id ggml.llamacpp`.
 2. Double-click start_local_model.bat. On first start it downloads the Gemma 3 1B Q4 model (about 720 MB) and starts a server on this computer. Keep that window open. Later starts use the local model files without internet.
 3. In jarvis_desktop/config.json set "brain_backend": "local", then restart Pip. Set it back to "remote" to use the configured JARVIS API again.
 The model request goes to 127.0.0.1 and does not use a JARVIS API token. Pip uses the built-in Windows voice in local mode. Speech recognition also runs locally after its Whisper or Vosk model has been downloaded. Pip still uses the existing desktop tools for apps, files, keyboard, browser and other actions; confirmations and Windows secure surfaces keep their existing rules. This local model is text-only, so turn Screen AI and Camera AI off while using it. The website chat continues to use its selected online provider.
 A 1B Q4 model is about 720 MB, not 10 GB. A useful 10 GB offline download should put the model beside a searchable knowledge library, with only relevant passages loaded into chat. It does not belong inside GitHub or the Vercel website bundle. The official Q4 model is pretrained; training a 1B foundation model from scratch is outside this laptop's CPU/RAM capacity. See the website's Offline AI guide for model links and current limitations.

CONNECT THE BROWSER EXTENSION
 Install the JARVIS extension (jarvis-extension.zip), keep this app running. The extension popup will say
 "Desktop JARVIS: connected". From then on this app listens, the extension acts in the page, and the natural voice speaks for both.

API ACCESS (401)
 If the server has JARVIS_ACCESS_TOKEN set, Desktop must send the same token. Keep it out of config.json and source files.
 Windows PowerShell (one time): [Environment]::SetEnvironmentVariable('JARVIS_ACCESS_TOKEN','<same token as Vercel>','User')
 Then close JARVIS Desktop and start it again. On macOS/Linux, export JARVIS_ACCESS_TOKEN='<same token as Vercel>' before starting JARVIS.
 The website route is /api/chat; a 401 means the route was reached but the local token is missing or does not match.

VIRTUAL REALITY HAND CONTROL
 Say "virtual reality" to start the desktop camera. Pip shows the live, mirrored camera preview and the desktop app uses OS-level pointer and keyboard input, so the active cursor can move and act in any normal laptop application, not only browser pages. When Camera AI is on, ask "put Yash above my head" or "remove camera label" to add or clear a label in the preview; the face is tracked locally and the label is not drawn into other apps. Index-thumb pinch and release clicks; keep it pinched to drag. Middle-thumb pinch right-clicks, ring-thumb pinch double-clicks, and a V sign moved up/down scrolls the active app. Press K in the preview or say "air keyboard" to show the on-camera keyboard; focus a text field in the app, point at a key, and pinch to type. It supports numbers, letters, punctuation, Shift, Space, and Backspace, and never presses Enter. Say "browse mode" to return to pointer control. Say "pause virtual reality" to pause, "resume virtual reality" to continue, and "stop virtual reality" to stop. Press P to pause, K to switch modes, or Q to stop in the preview. These phrases work without saying the wake word first. The live preview and hand tracking run locally; the first use downloads the hand model. Pressing a screen corner triggers PyAutoGUI's failsafe. Cursor smoothing, jitter deadzone, pinch thresholds, required stable frames, scroll speed, and hand confidence can be tuned in config.json. UAC prompts, the Windows lock screen, and other secure desktop surfaces remain controlled by Windows.
 The installer adds MediaPipe and OpenCV from requirements-vr.txt. If their install reports an error, rerun install_windows.bat with Python 3.10-3.12, or activate the venv and run: pip install -r requirements-vr.txt. On macOS, grant camera and Accessibility permissions to Terminal/JARVIS. On Windows, allow camera access for desktop apps in Settings > Privacy & security > Camera.

BROWSER VIRTUAL REALITY
 Click the JARVIS icon and choose "Open Virtual Reality controls" once. Grant camera permission in the panel (use "Open camera permission setup" if needed). Keep the panel open, then say "virtual reality" to start hand control on the active page; say "stop virtual reality" to stop. Chrome requires a user interaction to open the side panel, so voice can start it once that panel is open. Camera frames stay on-device.

SETTINGS  (jarvis_desktop/config.json)
 voice          en-GB-RyanNeural (British male, default)   en-US-GuyNeural   en-IN-PrabhatNeural   en-US-ChristopherNeural
 stt            auto (Whisper if it can be installed, otherwise Vosk)  whisper | vosk
 speech_rate    +0% (clearer default)   -10% slower   +10% faster
 whisper_model  small (multilingual, default)   small.en (English only)   medium (more accurate, needs a stronger PC)
 language       auto (default)   en   hi   or another Whisper language code
 wake_required  false = react to everything you say (only in a quiet room)
 ui_scale       0.5 to 2.5  makes the orb smaller or bigger        mic_device  a number if the wrong microphone is used
 api_url        the built-in JARVIS website API
 camera_index   camera number (0 is the default camera)
 vr_response    cursor response from 0.12 (smooth) to 0.85 (fast); default 0.4
 vr_scroll_speed    hand scroll speed from 0.4 to 2.5; default 1.0
 vr_deadzone    ignore tiny movement jitter from 0.0 to 0.03; default 0.003
 vr_pinch_press_ratio    normalized pinch distance to press; default 0.30
 vr_pinch_release_ratio  normalized distance to release; default 0.48
 vr_stable_frames        consecutive frames required for a pinch transition; default 2
 vr_detection_confidence, vr_presence_confidence, vr_tracking_confidence  MediaPipe thresholds from 0.35 to 0.9

PRIVACY
 Your voice is converted to text on your own computer (nothing is uploaded). The text of what you ask is sent to your JARVIS
 website API to think. When screen sharing or Camera AI is enabled, compressed still images are also sent to that API for visual tasks; the API's configured model provider may process those images. The desktop app does not save screenshots or camera images locally. The words JARVIS speaks are sent to Microsoft's free Edge voice service to make the natural voice.
 If the internet is down it falls back to your computer's own voice. The link to the browser only accepts the JARVIS extension.

TROUBLESHOOTING
 "Could not start the microphone": pick the right device with mic_device (run: python -c "import sounddevice;print(sounddevice.query_devices())").
 He answers himself / echo: use headphones or lower the speaker volume. He misses words: set language to en or hi instead of auto, choose a quieter mic, or set whisper_model to medium if the computer can handle it.
 Voice sounds robotic: you are offline, or the natural-voice package is missing; the natural voice needs internet.
 Speech engine: Whisper supports the multilingual default model and automatically detects language. Python 3.14+ falls back to Vosk; on Windows the installer offers Python 3.11 for better multilingual accuracy. Vosk is English-focused. Say "Jarvis" clearly with a short pause after it.
