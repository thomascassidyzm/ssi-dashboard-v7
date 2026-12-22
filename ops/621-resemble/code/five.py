import json,os,sys,subprocess,gzip
ID=["44e6e2bd","a6870bbb","763a6244","0972553a","f1b26a11"]
C={l.split("\t")[0]:l.rstrip("\n").split("\t") for l in gzip.open("scripts/census.tsv.gz","rt")}
os.makedirs("w/five",exist_ok=True)
for t in json.load(open("/home/tomcassidy/.local/state/popty-enhancement/queue.json"))["items"]:
    i=t["audioId"][:8]
    if i not in ID: continue
    x=C[t["audioId"]];p="w/five/"+i;u=t["cut"];print(i,x[12],x[6],x[11],t["fromKey"],t["resultKey"])
    for k,f in((x[11],p+".raw.webm"),(t["fromKey"],p+".B.mp3")): subprocess.run(["curl","-sfo",f,"https://audio.ssicdn.com/"+k],check=True)
    subprocess.run(["cp","/home/tomcassidy/.local/state/popty-enhancement/prepared/"+t["audioId"]+".mp3",p+".F.mp3"],check=True)
    subprocess.run(["ffmpeg","-y","-v","error","-i",p+".raw.webm","-af",f"atrim=start={u[chr(102)+chr(114)+chr(111)+chr(109)]:.3f}:end={u[chr(116)+chr(111)]:.3f},asetpts=PTS-STARTPTS","-ac","1","-c:a","pcm_f32le",p+".T.wav"],check=True)
