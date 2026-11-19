import fs from 'node:fs';import path from 'node:path';
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):e.name.endsWith('.md')?[path.join(d,e.name)]:[])}
const bad=[];for(const f of ['README.md','交付说明.md','预览/README.md','附件/README.md','核验记录/README.md',...walk('工程文档')])for(const m of fs.readFileSync(f,'utf8').matchAll(/\]\(([^)]+)\)/g)){const p=m[1].split('#')[0];if(!p||/^(https?:|mailto:)/.test(p))continue;if(!fs.existsSync(path.resolve(path.dirname(f),p)))bad.push({file:f,target:p})}console.log(JSON.stringify(bad,null,2));
