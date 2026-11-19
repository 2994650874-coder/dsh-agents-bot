import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const outputDirectory = dirname(fileURLToPath(import.meta.url));
import {build} from 'esbuild';
const source = process.argv[2];
if (!source) throw new Error('Usage: node extract-engine.mjs <preview-core.mjs>');
const text=fs.readFileSync(source,'utf8');
const acornModule={exports:{}};vm.runInNewContext(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'],{exports:acornModule.exports,module:acornModule});const {parse}=acornModule.exports;
const ast=parse(text,{ecmaVersion:'latest',sourceType:'module'}), defs=new Map();
for(const st of ast.body){if(st.type==='FunctionDeclaration')defs.set(st.id.name,text.slice(st.start,st.end));if(st.type==='VariableDeclaration')for(const d of st.declarations){const code=`${st.kind} ${text.slice(d.start,d.end)};`;if(d.id.type==='Identifier')defs.set(d.id.name,code);else if(d.id.type==='ObjectPattern')for(const p of d.id.properties)defs.set(p.value.name,code)}}
const roots={h_:'createCharacter',o_:'bodyId',c_:'appearance',eo:'createMotion',Zg:'renderSvgString',go:'createStateDriver',oo:'motionClips',sn:'characterStates',cn:'pickerBodies',lo:'stateRecipes'};
const needed=new Set();
function bindings(p,set){if(!p)return;if(p.type==='Identifier')set.add(p.name);else if(p.type==='RestElement')bindings(p.argument,set);else if(p.type==='AssignmentPattern')bindings(p.left,set);else if(p.type==='ArrayPattern')p.elements.forEach(x=>bindings(x,set));else if(p.type==='ObjectPattern')p.properties.forEach(x=>bindings(x.value??x.argument,set))}
function visit(name){if(needed.has(name)||!defs.has(name))return;needed.add(name);const tree=parse(defs.get(name),{ecmaVersion:'latest'});const refs=new Set();
function scope(n,parent){const local=new Set();if(/Function/.test(n.type)){bindings(n.id,local);n.params.forEach(p=>bindings(p,local))}function collect(x){if(!x||typeof x!=='object')return;if(x!==n&&/Function/.test(x.type)){if(x.type==='FunctionDeclaration')bindings(x.id,local);return}if(x.type==='VariableDeclarator')bindings(x.id,local);for(const v of Object.values(x))if(Array.isArray(v))v.forEach(collect);else if(v&&typeof v==='object')collect(v)}collect(n);const scopes=[local,...parent];
function walk(x,owner,key){if(!x||typeof x!=='object')return;if(x!==n&&/Function/.test(x.type)){scope(x,scopes);return}if(x.type==='Identifier'){if((owner?.type==='MemberExpression'&&key==='property'&&!owner.computed)||(owner?.type==='Property'&&key==='key'&&!owner.computed))return;if(!scopes.some(s=>s.has(x.name)))refs.add(x.name);return}for(const [k,v]of Object.entries(x)){if(k==='id')continue;if(Array.isArray(v))v.forEach(y=>walk(y,x,k));else if(v&&typeof v==='object')walk(v,x,k)}}walk(n)}scope(tree,[]);refs.forEach(visit)}
Object.keys(roots).forEach(visit);
// Add one adapter bridge to the existing native holdFace method; no animation logic changes.
if(defs.has('h_'))defs.set('h_',defs.get('h_').replace('setExpression:(e,t)=>{a.setExpression(e,t),m()}', 'holdFace:e=>{a.holdFace(e),m()},setExpression:(e,t)=>{a.setExpression(e,t),m()}'));
const extracted=[...new Set([...defs].filter(([k])=>needed.has(k)).map(([,s])=>s))].join('\n')+'\nexport {'+Object.entries(roots).map(([k,v])=>`${k} as ${v}`).join(',')+'};';
const result=await build({stdin:{contents:extracted,resolveDir:process.cwd(),sourcefile:'grok-bot-1.0.1-extracted.js'},bundle:true,write:false,format:'esm',platform:'browser',target:'chrome120',minify:false,treeShaking:true});
fs.writeFileSync(join(outputDirectory, 'grok-bot-1.0.1.js'),result.outputFiles[0].text);
fs.writeFileSync(join(outputDirectory, 'source.json'),JSON.stringify({version:'1.0.1',source:'Grok Bot 1.0.1 dist/renderer/assets/preview-core.mjs',sourceSha256:crypto.createHash('sha256').update(text).digest('hex'),method:'Acorn dependency closure of named animation exports; esbuild ESM, browser chrome120; no app imports or top-level business statements',exports:roots,definitions:needed.size,adapterBridge:'createCharacter.holdFace exposes the existing motion.holdFace; no animation or scheduling changes'},null,2)+'\n');
console.log('Extracted',needed.size,'definitions',result.outputFiles[0].text.length);
