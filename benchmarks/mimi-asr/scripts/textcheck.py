"""Score matched fixed kana-kanji conversion, including an oracle reading control."""
import csv, json, os, tempfile
from pathlib import Path
from ime import Converter
from mimi_phones.kana import reading
from score import load,edits,normalize

def main(convert):
    rows=[]
    for part in ('dev','fresh','confirm','multi'):
        refs=load(f'{part}/phones.json')
        labels=load('multi/references.json')
        transcript=dict(line.split(':',1) for line in Path('fresh/transcript_utf8.txt').read_text().splitlines() if line)
        texts={f:labels[f]['text'] if part=='multi' else transcript[f'BASIC5000_{i+({"dev":1,"fresh":37,"confirm":157}[part]):04}'] for i,f in enumerate(sorted(refs))}
        readings={'MIMI-120':{f:r['reading'] for f,r in load(part+'-120.json').items()},
                  'HuBERT-CTC':{f:reading(seq) for f,seq in load(part+'-ctc.json').items()},
                  'reference':{f:reading(seq) for f,seq in refs.items()}}
        for tag,d in readings.items():
            n=e=hit=0
            for f,y in d.items():
                truth=normalize(texts[f])
                result=normalize(convert(y))
                errors=edits(truth,result)[0]
                n+=len(truth)
                e+=errors
                hit+=int(not errors)
                rows.append([part,f,tag,len(truth),errors])
            print(part,tag,n,e,hit)
    with open('conversion.csv','w',newline='') as f:
        csv.writer(f,lineterminator='\n').writerows([['group','file','input','chars','errors']]+rows)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as home:
        os.environ['HOME']=home
        main(Converter(Path('anthy/files').resolve()))
