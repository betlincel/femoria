mkdir -p out
{ for s in gun:0 gun:1 gun:2 gun:3 gunkrom:0; do echo "nail1.py ${s%:*} ${s#*:} .5 64"; done
for s in krom kabartma aura french kedi tasli; do for v in 0 1 2; do echo "nail1.py $s $v .85 64"; done; done
echo "blob.py a 1 64"; echo "blob.py b 1 64"; echo "puff.py pembe 1 64"; echo "sahne.py sise 1 64"; echo "sahne.py el 1 64"; } | nice -n 10 xargs -P 2 -I{} sh -c 'python {} 2>&1 | grep -E "Error|line "; echo "$(date +%T) {}"'
