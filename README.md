# Form Studio Lite

Design a personalized keychain, nameplate or tray and save an STL for your printer. This branch is the offline Windows edition. The full CadQuery workspace stays on [main](https://github.com/keykeyg/FormStudio-/tree/main).

## Get started

**[Download Form Studio Lite for Windows 10/11 x64](https://github.com/keykeyg/FormStudio-/releases/download/lite-v1.0.0/FormStudio-Lite-Setup.exe)** · [Release notes and checksum](https://github.com/keykeyg/FormStudio-/releases/tag/lite-v1.0.0)

Run the setup file, then open **Form Studio Lite** from the Start menu. All its runtime files ship together, including Qwen3.5-2B Q4_K_M, llama.cpp and the application window. No runtime package manager, account or hosted AI service is used. The Windows installer is unsigned.

For a compact alternative, [save the single HTML file](https://github.com/keykeyg/FormStudio-/releases/download/lite-v1.0.0/FormStudio-Lite.html) and open it in a current desktop browser. It works offline with a smaller command parser and the same modeling and export tools. The full local language model is exclusive to the Windows bundle.

1. Start with a heart, key tag, coin, star, nameplate or open tray.
2. Try “A heart keychain with Emma written on it, 3 inches wide.” Change the size, raised letters or hole diameter. Zero removes the hole.
3. Drag to rotate, scroll to zoom and select **Top** to see the outline. Check the measurements and text yourself. **Save** writes an editable design. **Open** reads it back.
4. **Export STL** writes a single solid in millimeters. The contrast color is a preview. Use your printer’s own slicer and profile, inspect each layer, and choose filament there. For two colors on a flat piece, plan a swap when the raised text starts.

## What is included

This is a guided designer. Text is converted to checked parameters for the six shapes. Only local geometry code constructs the part. Free-form CAD, importing other meshes, photo reconstruction, G-code and printer control stay outside this edition. The assistant accepts English, and lettering supports A–Z, numbers, spaces and selected punctuation. Input is limited to 14 characters. Very small lettering may be lost in slicing.

## Development

Run `python build.py` to assemble the one-file interface. Test with `node tests/assistant.test.cjs`, `node tests/solid.test.cjs` and `python -B -m unittest discover -s desktop`. See [desktop/README.md](desktop/README.md) for packaging and inference checks.

The triangulator is [Earcut 3.0.2](vendor/earcut.js) under ISC. The outline letters in [glyphs.js](vendor/glyphs.js) were converted from Open Sans ExtraBold, digitized data © 2010–2011 Google Corporation, under [Apache 2.0](vendor/Apache-2.0.txt). Desktop dependency licenses and notices are included with the package.
