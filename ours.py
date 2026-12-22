import re,sys
# ours.py file... : in each conflict keep the base's side
for p in sys.argv[1:]:
    s=open(p).read(); s=re.sub(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n',lambda m:m.group(1),s,flags=re.S); open(p,'w').write(s)
