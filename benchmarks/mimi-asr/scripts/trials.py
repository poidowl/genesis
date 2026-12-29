"""Decode with fixed parameters on each split without reading target labels."""
import hashlib
import json
from pathlib import Path
import time
from recognize import fit_references, recognize_folder

for tag in ('24','120','120-diag','synth','shared'):
    refs = None if tag in ('synth','shared') else Path('training',tag.split('-')[0]+'.jsonl')
    mode = {'120-diag':'diagonal','shared':'shared'}.get(tag,'full')
    model = fit_references(refs,mode)
    for part in ('dev','controls','fresh','multi','confirm'):
        start = time.monotonic()
        data = recognize_folder(model,Path(part)/'wavs')
        f = Path(f'{part}-{tag}.json')
        with f.open('x',encoding='utf-8') as file:
            json.dump(data,file,allow_nan=False,ensure_ascii=False)
        print(tag,part,len(data),hashlib.sha256(f.read_bytes()).hexdigest(),round(time.monotonic()-start,2),flush=True)
