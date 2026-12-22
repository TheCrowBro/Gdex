import re,sys
# A conflict in js/plus.js: item N's own line comes from its branch, every other line stays as the base has it.
n=int(sys.argv[1]); p='js/plus.js'; s=open(p).read()
def fix(m):
    a,b=m.group(1).splitlines(1),re.sub(r'^\|\|\|\|\|\|\|.*?(?=^=======)','',m.group(2),flags=re.S|re.M).splitlines(1)
    key=lambda l:(lambda r:int(r.group(1)) if r else None)(re.search(r'\bn: (\d+)',l))
    if [key(l) for l in a]!=[key(l) for l in b] or None in map(key,a): sys.exit('plus.js: not a line-for-line conflict')
    return ''.join(y if key(x)==n else x for x,y in zip(a,b))
s=re.sub(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n',fix,s,flags=re.S); open(p,'w').write(s)
