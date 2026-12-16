#!/bin/bash
L=~/.local/log/popty-production-api.log
start=$(date +%s); last=$start; off=$(stat -c %s $L); n=0
while [ $(( $(date +%s)-start )) -lt 14000 ]; do
  sleep 30
  sz=$(stat -c %s $L); [ $sz -lt $off ] && off=0
  new=$(tail -c +$((off+1)) $L); off=$sz
  d=$(echo "$new" | grep '\[BoothTake\].*voice=human_dan_cym_s')
  if [ -n "$d" ]; then last=$(date +%s); n=$((n+$(echo "$d"|wc -l)))
    bad=$(echo "$d" | grep -v 'status=2')
    [ -n "$bad" ] && { echo "URGENT non-2xx: $(echo "$bad"|head -3|cut -c1-300)"; exit 0; }
  fi
  dep=$(echo "$new" | grep -iE 'deploy-popty|restart-hold|SIGTERM|Shutting down' | head -3)
  [ -n "$dep" ] && { echo "DEPLOY/RESTART signal: $dep"; exit 0; }
  [ $(( $(date +%s)-last )) -ge 600 ] && { echo "STOPPED 10min; $n POSTs seen since watch start"; exit 0; }
done
echo "TIMEOUT watch, $n POSTs"
