from pathlib import Path
from base64 import b64encode
from html import escape
import os, re
os.chdir(Path(__file__).resolve().parent.parent)
license_file=Path('licenses/THIRD_PARTY.txt')
if 'RTKIT' in os.environ:
    root=Path(os.environ['RTKIT'])
    paths=[root/d/t for d in ['rattle','rattle/rattle','rattle-wasm'] for t in ['NOTICE','LICENSE']]
    paths+=sorted(p for p in (root/'rattle/rattle/library').rglob('*') if p.name.startswith(('LICENSE','NOTICE','COPYRIGHT')) and p.is_file())
    contents={}
    for path in paths:
        contents.setdefault(path.read_text(errors='replace'),[]).append(str(path.relative_to(root)))
    license_file.write_text('https://github.com/anthropics/rattle @ 3237c1496\nhttps://github.com/mikamika06/rattle-wasm @ eddf48289\n\n'+'\n\n'.join('\n'.join(v)+'\n\n'+k for k,v in contents.items()))
def sub(m):
    key=m.group(1)
    if key=='wasm':return b64encode(Path('dist/fold.wasm').read_bytes()).decode()
    if key=='notices':return escape(license_file.read_text()+Path('licenses/geometry.txt').read_text())
    return (Path('web')/key).read_text()
bundle = re.sub(r'@@([\w.-]+)@@',sub,Path('web/studio.html').read_text())
Path("docs").mkdir(exist_ok=True)
for name in ["Flutter_Inlay.html", "docs/index.html"]:
    Path(name).write_text(bundle, encoding="utf-8")
