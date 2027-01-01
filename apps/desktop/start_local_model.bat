@echo off
setlocal
where llama-server >nul 2>nul
if errorlevel 1 (
  echo Install the local runtime once with: winget install -e --id ggml.llamacpp
  echo Then close and reopen this window.
  pause
  exit /b 1
)
echo Starting the 1B local model on 127.0.0.1:9931.
echo First start downloads about 720 MB. Later starts work offline.
llama-server -hf ggml-org/gemma-3-1b-it-qat-GGUF:Q4_0 --host 127.0.0.1 --port 9931 -c 2048 --alias gemma-3-1b-it-qat-Q4_0
endlocal
