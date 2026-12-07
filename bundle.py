import re,sys
order=['product.js','safety.js','sim.js','view.js','app.js']
three_imports=[];body=[]
for f in order:
    s=open(f).read()
    for m in re.findall(r"^import .*? from '(three[^']*)';\s*$",s,flags=re.M): pass
    lines=[]
    for ln in s.split('\n'):
        if re.match(r"^import .* from '\./.*';\s*$",ln): continue
        if re.match(r"^import .* from 'three.*';\s*$",ln):
            if ln not in three_imports: three_imports.append(ln)
            continue
        ln=re.sub(r"^export (const|function|class) ",r"\1 ",ln)
        lines.append(ln)
    body.append('// ---- '+f+'\n'+'\n'.join(lines))
js='\n'.join(three_imports)+'\n'+'\n'.join(body)
html=open('simulation.html').read().replace('<script type="module" src="./app.js"></script>','<script type="module">\n'+js.replace('</script','<\\/script')+'\n</script>')
open(sys.argv[1],'w').write(html)
print(len(html))
