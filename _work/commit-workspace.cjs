const fs=require('fs'),path=require('path'),cp=require('child_process');
const root=path.resolve(__dirname,'..');
const keep=JSON.parse(fs.readFileSync(path.join(__dirname,'KEEP.json')));
const git=a=>cp.execFileSync('git',['-c','core.autocrlf=false',...a],{cwd:root,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const tracked=new Set(git(['ls-files','-z']).split('\0').filter(Boolean));
for(const file of keep){if(path.isAbsolute(file)||file.split('/').includes('..'))throw Error('Invalid whitelist path');if(fs.existsSync(path.join(root,file))||tracked.has(file))git(['add','--',file]);}
const staged=git(['diff','--cached','--name-only','-z']).split('\0').filter(Boolean);
for(const file of staged)if(!keep.includes(file))throw Error('Unlisted staged file: '+file);
console.log(git(['commit','-m',process.argv[2]||'Release 0.4.1']));
