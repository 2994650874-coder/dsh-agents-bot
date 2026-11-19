/** Offline filtered companion; never changes the complete preview or installed plugin. */
import fs from 'node:fs'
import { build } from 'esbuild'
import { ACTIVITY } from '../../plugin/src/isolation/protocol.mjs'
import { stateRecipes } from '../../plugin/src/official/vendor/grok-bot-1.0.1.js'
const result=await build({stdin:{contents:"export * from './plugin/src/official/catalog.ts'",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'esm',platform:'node'})
const catalog=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
const bound=new Set(ACTIVITY.map(catalog.officialStateForActivity))
// Non-activity bindings have separate interaction/lifecycle owners. Fail if anchors drift.
const local=[['notifying','plugin/src/client/MainAnimationLayer.tsx'],['dragging','plugin/src/client/visualSignals.ts'],['waking','plugin/src/client/visualSignals.ts'],['powering-down','plugin/src/client/MainAnimationLayer.tsx'],['bounce','plugin/src/client/IsolatedGrid.tsx']]
for(const [state,file] of local){if(!fs.readFileSync(file,'utf8').includes(state))throw Error('Review local binding: '+state);bound.add(catalog.resolveOfficialState(state))}
const labels=Object.fromEntries(catalog.OFFICIAL_STATES.map(item=>[item.id,item.label]))
const groups=catalog.OFFICIAL_GROUPS.map(group=>({...group,states:group.states.filter(id=>!bound.has(id))})).filter(group=>group.states.length)
const remaining=groups.flatMap(group=>group.states)
const notes=Object.fromEntries(remaining.map(id=>{
 const recipe=stateRecipes[id],same=[...bound].filter(other=>JSON.stringify(stateRecipes[other])===JSON.stringify(recipe))
 const clips=[...bound].filter(other=>recipe.clips?.some(clip=>stateRecipes[other]?.clips?.includes(clip)))
 const morph=[...bound].filter(other=>recipe.morph&&stateRecipes[other]?.morph===recipe.morph)
 return[id,same.length?'配方与已绑定状态共用：'+same.map(id=>labels[id]).join('、'):morph.length?'变形效果已被复用：'+morph.map(id=>labels[id]).join('、'):clips.length?'部分动作片段与已绑定状态共用':'独立状态尚未自动绑定；可点击预览']
}))
const gaps=[
 ['等待细分','coding · 编码','识别正在编写或修改代码，而不是把所有写文件都当编码。','当前写/编辑工具归“书写”；工作片段已有复用。'],
 ['等待细分','computing · 计算','识别计算、数据处理等任务。','不能仅凭执行命令就判定计算；工作片段已有复用。'],
 ['等待细分','controlling · 控制','识别操作界面、设备或电脑的实际工具动作。','当前没有独立控制类活动判据；不等同于“远程电脑”。'],
 ['尚未接齐','listening / dictating · 倾听 / 听写','开始听取声音、语音输入或听写的阶段。','需要真实语音生命周期信号。'],
 ['尚未接齐','uploading · 上传','文件实际上传中的开始、进度、结束和失败。','附件出现不等于正在上传。'],
 ['映射已设，触发缺口','sending · 发送','提交、排队、领取、发送及重连重试的完整阶段。','sending已有活动映射，但当前实时分类未产出该阶段；因此不重复列在下方未绑定按钮中。'],
 ['部分接入','receiving · 接收输入','目前可短暂识别新追加的用户消息。','完整提交/排队/领取没有接齐；下方不重复已绑定的接收状态。'],
 ['覆盖限制','未保留的后台会话','工具、运行、等待可显示，但没有实时正文/推理分片。','插件不强行保留所有会话；不是新增一个动画就能补齐。'],
 ['等待你决定','情绪反应 · 开心、好奇、庆祝等','什么真实事件允许触发短暂情绪动作。','默认表情与情绪动作是两套设置，不能仅因有默认表情就判为动作已绑定。'],
 ['等待你决定','其余变形、哼唱、品牌展示','哪些场景适合环绕、雷达、加载、哼唱、标志或展示。','未找到绑定不代表官方未使用；点击下方动画后再决定。']
]
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const table=`<section id="binding-gaps"><h2>信息桥还剩哪些内容</h2><p class="decision"><strong>已确定：无回合位置的系统错误 → turntable（转台）。</strong><br>该项已从未绑定清单移除；0.4.1已接入，按会话提示15秒，不保存或跨站发送错误原文。本页按版本源码筛选，本机安装事实见根目录交付说明。</p><p>按当前工程源码核对 · 2026-11-20。下方只保留 ${remaining.length} 个未单独自动绑定的状态；已有 ${bound.size} 个状态具备映射或本地交互绑定。映射存在不等于所有业务阶段都已接齐。</p><div class="table-scroll"><table><thead><tr><th>当前情况</th><th>名称与中文含义</th><th>希望表达什么</th><th>限制与当前事实</th></tr></thead><tbody>${gaps.map(row=>'<tr>'+row.map(cell=>'<td>'+escape(cell)+'</td>').join('')+'</tr>').join('')}</tbody></table></div><p>下方所有按钮都有官方动画配方。“未绑定”指独立状态未自动触发，不等于片段或效果从未被使用。此页不会替你新增触发规则。</p><p><a href="官方GrokBot角色动画/本机动画预览.html">打开完整 53 状态预览</a></p></section>`
let html=fs.readFileSync('预览/官方GrokBot角色动画/本机动画预览.html','utf8')
html=html.replace('<title>Grok Bot 1.0.1 · 本机动画预览</title>','<title>Grok Bot · 未绑定动画与信息桥缺口</title>')
html=html.replace('<h1>不用登录，也能看看新版角色</h1>','<h1>还有哪些动画没有自动绑定？</h1>')
html=html.replace('从你下载的本机程序包提取动画模块。53 个状态、25 种身形、28 个动作片段，可直接离线浏览。',`只展示剩余 ${remaining.length} 个未单独自动绑定的状态，${bound.size} 个已有绑定的状态已从此页隐藏。完整预览保持原样。<br><a href="#states">直接看剩余动画 ↓</a>`)
html=html.replace('</header>',table+'</header>')
html=html.replace('</style>',`#binding-gaps{margin-top:24px}.decision{padding:14px 18px;border-left:4px solid #8ccfc0;background:#202a37;border-radius:8px;color:#d4dfec}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;vertical-align:top;padding:12px;border:1px solid #43536b}th{background:#273447;color:#bedfd4}.table-scroll{overflow:auto}td:first-child{min-width:110px;color:#bedfd4}td:nth-child(2){min-width:190px}a{color:#8ccfc0}.state-grid button small{font-size:11px}button.active .state-note{color:#254c41}.state-note{font-size:11px;line-height:1.5;color:#a8b6c7;margin-top:6px}#blink,#spin,#bounce{display:none}</style>`)
const data=JSON.stringify({groups,bound:[...bound],labels,notes})
html=html.replace('</body>','') // The complete preview intentionally has no explicit body wrapper.
const script=`(()=>{const data=${data};const preview=window.nativePreview;for(const button of document.querySelectorAll('[data-state]')){const id=button.dataset.state;if(data.bound.includes(id)){button.remove();continue}button.querySelector('span').textContent=data.labels[id];button.title=data.notes[id];const note=document.createElement('div');note.className='state-note';note.textContent=data.notes[id];button.append(note)}for(const section of document.querySelector('#states').children){if(!section.querySelector('[data-state]'))section.remove()}preview.groups.splice(0,preview.groups.length,...data.groups.map(group=>({...group,label:group.id})));document.querySelector('#clip-select').closest('section').hidden=true;document.querySelector('.hint').textContent='点击右侧按钮看动画；鼠标悬停可看复用说明。这里只演示，不会执行任何DSH业务。';preview.chooseState(data.groups[0].states[0]);document.querySelector('#chosen').textContent=data.labels[data.groups[0].states[0]];document.querySelector('#states').addEventListener('click',()=>{const id=document.querySelector('#code').textContent;document.querySelector('#chosen').textContent=data.labels[id]||id});new MutationObserver(()=>{const id=document.querySelector('#code').textContent;document.querySelector('#chosen').textContent=data.labels[id]||id}).observe(document.querySelector('#code'),{childList:true});window.unboundAudit=data;})();`
html=html.replace('</html>','<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></html>')
fs.writeFileSync('预览/未绑定动画预览.html',html)
fs.writeFileSync('预览/未绑定动画核对.json',JSON.stringify({date:'2026-11-16',bound:[...bound],remaining,notes,gaps},null,2))
console.log(JSON.stringify({bound:bound.size,unbound:remaining.length,file:'预览/未绑定动画预览.html'}))
