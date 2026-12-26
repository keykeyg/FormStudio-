# Form Studio Lite desktop runtime

Use the packaged **2B Windows x64 installer** for distribution. The desktop build contains its Python runtime, the local web page, a private Chromium application window, llama.cpp for CPU inference, and a text-only Qwen3.5 model. Neither the launcher nor the model uses a hosted AI service. Build downloads happen before packaging. The separate standalone HTML file uses the smaller built-in assistant and needs a browser.

## Build from the repository root

Use PowerShell 7, Node.js 22+, Python 3.12 x64 and Visual Studio C++ runtime files on the Windows build machine. The normal build is:

```powershell
python -B -m unittest discover -s desktop
./desktop/build.ps1 -Model 2B
./packaging/pack.ps1
./packaging/smoke.ps1
```

The build expects the combined `index.html` in the repository root. It checks SHA-256 digests for [llama.cpp b12100](https://github.com/ggml-org/llama.cpp/releases/tag/b12100) and the [2B Q4_K_M model](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/blob/main/Qwen3.5-2B-Q4_K_M.gguf). PyInstaller builds the windowed host. A real inference check must change a 57 mm part to 72 mm before the script can succeed. The packaging script adds the browser and creates the installer. The installed-app test runs a model request and loads the page in the included browser with Internet access blocked by per-program Windows Firewall rules.

The optional `4B` and `9B` build parameters are for developers testing the unpacked directory. They select the appropriate [4B](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/blob/main/Qwen3.5-4B-Q4_K_M.gguf) or [9B](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/blob/main/Qwen3.5-9B-Q4_K_M.gguf) text model. Their files exceed the single-installer size budget. Only 2B is packaged for the Lite release. Keep the complete browser distribution at `dist/FormStudio-Lite/browser/chrome.exe` and its accompanying files if testing an unpacked variant.

## Runtime behavior

- The launcher's page listener and private inference engine bind to separate random ports on 127.0.0.1. The page may only call the launcher with the matching local host and origin. A random per-run token is also required to submit edits. The engine uses its own private bearer token.
- The assistant maps a short text request into parameters for the same six designs as the standalone app. Structured output is checked against field, character and size restrictions. No model-produced code is run. Check the preview and measurements before exporting.
- The bundled assistant remains available while the larger model loads or if inference fails. The AI model handles text only. There is no image generator or slicer in the desktop package.
- Chromium opens in a temporary profile. Save work before closing the window. Closing the window stops the inference process and requests removal of the temporary profile.
- `--self-test` checks the actual local model without starting the browser. `--browser-test` loads the app through its own local listener using the packaged browser in headless mode. Combining the two flags performs both checks. A successful check exits with code 0. The Python unit tests exercise request validation and the local HTTP exchange using an in-memory model stand-in.
