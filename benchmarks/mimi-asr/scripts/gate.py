"""Apply the same 10-90 percentile contrast gate to completed, independent utterances."""
from pathlib import Path
import json
import numpy as np
from mimi_phones.recognition import MIN_SPREAD_DB,measure

for part in ('dev','fresh','confirm','multi','controls'):
    messages=json.loads(Path('rival',part+'.json').read_text())
    ctc=json.loads(Path(part+'-ctc.json').read_text())
    rejected=ctc_removed=whisper_removed=0
    for path in sorted(Path(part,'wavs').glob('*.wav')):
        db=measure(path)['db']
        if np.ptp(np.quantile(db,[0.10,0.90]))<MIN_SPREAD_DB:
            rejected+=1
            ctc_removed+=int(bool(ctc[path.name]))
            whisper_removed+=int(bool(messages[path.name]))
    print(part,len(messages),'rejected',rejected,'HuBERT outputs removed',ctc_removed,'Whisper outputs removed',whisper_removed)
