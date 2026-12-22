cd $CS_SCRATCH/trace
while read n raw s; do mkdir -p $n; curl -sf https://audio.ssicdn.com/raw/$raw.webm -o $n/raw.webm & curl -sf -D $n/hdr https://audio.ssicdn.com/mastered/$s.mp3 -o $n/served.mp3 & done <<L
dan-S0040 F991DC22-27F8-4FB2-897A-6BE2A2524B50 F991DC22-27F8-4FB2-897A-6BE2A2524B50
eleri-S0039 5450A387-4861-49A0-8421-CC54D8729318 5450A387-4861-49A0-8421-CC54D8729318
eleri-S0040 767D4031-E922-4B16-BB93-A5C9965CCD1A F3787C66-F4FA-4F9A-91F7-B6A3859A4391
dan-p39 AA944774-4AA3-4AFC-8F34-5935FAE440AC AA944774-4AA3-4AFC-8F34-5935FAE440AC
dan-p40 4538AC31-313D-4C36-A5A9-AA759C5C26BA 4538AC31-313D-4C36-A5A9-AA759C5C26BA
eleri-atai 81E89087-E570-476B-B07B-31B614C04F40 81E89087-E570-476B-B07B-31B614C04F40
dan-S1144 78D76D0E-6548-4DA3-B31F-329A8F03C38A A0DBEEFD-C11F-4566-A43A-259B8583C9E4
L
wait; for n in */; do for f in raw.webm served.mp3; do echo "$n $f $(ffprobe -v error -show_entries stream=codec_name,sample_rate,channels,bit_rate:format=duration,size,bit_rate -of csv=p=0 $n/$f|tr '\n' ' ')"; done; grep -i last-mod $n/hdr; done
