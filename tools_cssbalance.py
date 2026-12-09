import sys,re,glob
bad=0
for f in glob.glob(sys.argv[1]+'/**/*.css',recursive=True):
    t=re.sub(r'/\*.*?\*/','',open(f).read(),flags=re.S)
    d=0;mn=0
    for ch in t:
        if ch=='{': d+=1
        elif ch=='}': d-=1; mn=min(mn,d)
    if d!=0 or mn<0: print('UNBALANCED',f,d,mn); bad+=1
print('css files ok' if not bad else 'PROBLEMS: %d'%bad)
