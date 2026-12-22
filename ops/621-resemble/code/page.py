import subprocess,os,re,json,sys
S=os.environ['CS_SCRATCH'];sys.path.insert(0,S+'/scripts');T=S+'/trace/';O=S+'/page/';os.makedirs(O,exist_ok=True)
C=[('dan-S0040','1. Dan, seed 40: wnest ti ddechrau wythnos yn ôl? (23 Oct)','never put through Resemble','fresh.mp3','Resemble'),
('eleri-S0039','2. Eleri, seed 39: wnest ti ddechrau wythnos yn ôl (19 Oct)','never put through Resemble','fresh.mp3','Resemble'),
('dan-p39','3. Dan, seed 39 phrase: wnest ti ddechrau ymarfer siarad wythnos yn ôl (16 Dec)','Resemble failed on upload','forced.mp3','Resemble (today\'s level rule would reject it)'),
('dan-p40','4. Dan, seed 40 phrase: wnest ti ddechrau siarad Cymraeg? (16 Dec)','Resemble failed on upload','forced.mp3','Resemble (today\'s level rule would reject it)'),
('eleri-atai','5. Eleri: ata i (22 Oct; you played this one on 18 Dec)','never put through Resemble','fresh.mp3','Resemble'),
('eleri-S0040','6. Eleri, seed 40: wnest ti ddechrau wythnos yn ôl? (19 Oct)','already through Resemble, so B and C should match','fresh.mp3','Resemble')]
def lufs(f,af=''):
    e=subprocess.run(['ffmpeg','-nostats','-i',f,'-af',af+'ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',e)[-1]),float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',e)[-1])
clips=[]
for n,t,st,f,w in C:
    for k,src,l in(('A','trim.wav','original recording, trimmed only'),('B','served.mp3','as served now ('+st+')'),('C',f,'fresh from the original, '+w)):
        i,p=lufs(T+n+'/'+src);o=f'{O}{n}-{k}.wav';g=-20-i
        subprocess.run(['ffmpeg','-v','error','-y','-i',T+n+'/'+src,'-af',f'volume={g:.2f}dB','-ar','48000','-c:a','pcm_s24le',o],check=True)
        print(n,k,src,i,lufs(o));clips.append({'label':f'{t} — {k}: {l}' if k=='A' else f'{k}: {l}','file':o})
json.dump({'title':'Dan and Eleri: original, as served, and through Resemble','intro':'Six South Welsh clips around your place (seeds 39 and 40), plus one you played on 18 December. Each three ways, all set to the same loudness. A is the original, B is what learners hear now, C is a fresh master through Resemble. Nothing live was changed.','clips':clips},open(O+'spec.json','w'))
