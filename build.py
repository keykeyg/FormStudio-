"""Create the standalone offline workbench from local sources, including notices."""
from pathlib import Path
root=Path(__file__).resolve().parent
def read(name): return (root/name).read_text(encoding='utf-8')
sources=['vendor/earcut.js','vendor/glyphs.js','solid.js','view.js','assistant.js','lite.js']
script='\n'.join(read(name) for name in sources)
assert '</script' not in script.lower()
app=read('shell.html').replace('/*STYLE*/',read('lite.css')).replace('/*SCRIPT*/',script)
app+='\n<!-- Open Sans polygon subset license\n'+read('vendor/Apache-2.0.txt').replace('--','- -')+'\n-->\n'
(root/'index.html').write_text(app,encoding='utf-8',newline='\n')
