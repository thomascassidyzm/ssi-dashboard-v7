#!/bin/bash
t=0; for r in on off; do n=$(curl -s http://localhost:3470/api/pods/zzz_test2_for_eng/tom-english-ns-20261204-$r | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const j=JSON.parse(d);const s=j.sentences||j.pod?.sentences||[];console.log(s.filter(x=>x.target_audio_id).length)}catch{console.log(0)}})'); t=$((t+n)); done; [ "$t" -ge 6 ]
