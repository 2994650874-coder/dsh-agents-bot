import {useHeight} from './Heights'
import {Daily,useDailyLook,setDaily} from './Daily'
import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {activeSessionOf,avatarProjectionOf} from './agents'
import {useLiveSignals} from './useLiveSignals'
import {useUi} from './store'
import {setDock,useDock} from './dockPreferences'
import {openWardrobeTab} from './mainOverlayMode'
import {MainAnimationLayer} from './MainAnimationLayer'
import {useAnchor} from './dockAnchor'
import {activityOfTool} from './activities'

type Settlement={at:number; result:'done'|'error'|'idle'}
export function settlement(previous:Settlement|undefined,delta:any,now:number){
  if(delta?.kind==='replace')return undefined
  if(delta?.kind!=='append')return previous
  for(const {event} of delta.entries??[]){
    if(event?.type==='user/message'||event?.type==='turn/start')previous=undefined
    if(event?.type!=='turn/end')continue
    const kind=event.data?.reason?.kind
    previous=Number.isFinite(event.time)&&now>=event.time-1000&&now-event.time<8000?
      {at:event.time,result:kind==='completed'?'done':kind==='error'?'error':'idle'}:undefined
  }
  return previous
}
export function chooseActivity(status:any,proj:any,live:string|undefined,end:Settlement|undefined,now:number,sleep:boolean){
  if(status?.pendingInteraction)return 'waiting'
  if(live==='system-error')return 'system_error'
  if(proj?.errorAt>0&&now-proj.errorAt<8000)return proj.errorKind==='http'?'warning':'error'
  if(live==='streaming'&&status.running)return live
  if(proj?.compacting)return 'compacting'
  if(proj?.tools>0&&proj.tool)return proj.tool==='web_fetch'?'reading':activityOfTool(proj.tool)
  if(status.running)return live??'working'
  if(proj?.bg>0)return 'background'
  if(end&&now-end.at<8000)return end.result
  return sleep?'sleep':'idle'
}

export function Companion({useSessions,useSessionStatus}:any){
  const enabled=useDock().enabled
  const list=useSessions((s:any)=>s)
  const statuses=useSessionStatus((s:any)=>s)
  const id=enabled&&list?.phase==='ready'?activeSessionOf(list):undefined
  if(!id||!list.byId[id]||!statuses?.get)return null
  return <Current key={id} id={id} row={list.byId[id]} status={statuses.get(id)} proj={avatarProjectionOf(list,id)}/>
}
function Current({id,row,status,proj}:any){
  const {side}=useDock()
  const point=useAnchor(id,side)
  const [end,setEnd]=useState<Settlement>()
  const delta=useCallback((_:string,change:any)=>{
    if(change?.kind==='replace'||change?.kind==='append'&&change.entries?.some((x:any)=>['turn/start','turn/end','user/message'].includes(x.event?.type))){
      const now=Date.now()
      setEnd(old=>settlement(old,change,now))
    }
  },[])
  const phase=useLiveSignals([id],delta).get(id)
  const minutes=useUi('sleepMinutes')
  const [,tick]=useState(0)
  const now=Date.now()
  const sleepAt=minutes>0&&row.updatedAt>0?row.updatedAt+minutes*60000:Infinity
  const deadline=Math.min(...[sleepAt,(end?.at??0)+8000,(proj?.errorAt??0)+8000,Infinity].filter(t=>t>now))
  useEffect(()=>{
    if(!Number.isFinite(deadline))return
    const timeout=setTimeout(()=>tick(t=>t+1),Math.max(1,deadline-Date.now()+1))
    return ()=>clearTimeout(timeout)
  },[deadline])
  const activity=chooseActivity({...status,running:status?.running??row.running},proj,phase,end,now,now>=sleepAt)
  return point?<Pet point={point} activity={activity}/>:null
}
const pool=['excited','laughing','proud','playful','shy','surprised','approving','humming','celebrate']
function Pet({point,activity}:{point:{x:number;y:number;mask:string};activity:string}){
  const {preview}=useDock()
  const look=useDailyLook(),fps=useUi('fps')
  const primary=useMemo(()=>({...point,look:{...look,size:80}}),[point,look])
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [reaction,react]=useState<string>()
  const [ask,show]=useState(false),[paused,pause]=useState(false),[error,fail]=useState(false)
  const last=useRef(''), single=useRef<number>(), root=useRef<HTMLDivElement>(null)
  const urgent=['waiting','error','system_error','warning'].includes(activity)
  useEffect(()=>{
    const mq=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>setReduced(mq.matches)
    mq.addEventListener('change',update)
    return ()=>{mq.removeEventListener('change',update);clearTimeout(single.current)}
  },[])
  useEffect(()=>{
    if(urgent){if(preview)setDock({preview:undefined});clearTimeout(single.current);single.current=undefined;react(undefined);show(false)}
  },[urgent,preview])
  useEffect(()=>{
    if(!reaction)return
    const t=setTimeout(()=>react(undefined),reaction==='happy'?1550:2600)
    return ()=>clearTimeout(t)
  },[reaction])
  useEffect(()=>{
    if(!ask){root.current?.querySelector<HTMLElement>('.grok-invite :focus')?.blur();return}
    const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))show(false)}
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')show(false)}
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',esc)
    const t=paused?undefined:setTimeout(()=>show(false),6500)
    return ()=>{clearTimeout(t);document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',esc)}
  },[ask,paused])
  function invite(){
    clearTimeout(single.current);single.current=undefined
    if(!urgent&&!ask){pause(false);fail(false);show(true)}
  }
  const {mode}=useHeight()
  const left=point.x+40<innerWidth/2?point.x+77:point.x-173
  return <div className="davf-g1-shell grok-companion" data-testid="companion" data-height={mode}>
    <div className="pet-clip" style={{clipPath:point.mask}}>
    <div className="pet-motion">
    <MainAnimationLayer primary={primary} sessionKey="companion" activity={activity} reaction={urgent?undefined:preview??reaction} dragging={false} notifying={false} fps={fps} reduced={reduced}/>
    </div></div>
    <div ref={root}>
      <div className="pet-clip" style={{clipPath:point.mask}}><div className="pet-motion">
      <button type="button" aria-label="对话伴侣，单击摸头，双击换装" aria-expanded={ask} className="davf-g1-hit"
        style={{inset:'auto',left:point.x,top:point.y,width:80,height:80,cursor:'pointer',WebkitTapHighlightColor:'transparent',userSelect:'none',touchAction:'manipulation'}}
        onDoubleClick={invite} onClick={e=>{
          if(ask||urgent)return
          if(e.detail!==1||single.current!==undefined){invite();return}
          single.current=window.setTimeout(()=>{single.current=undefined;react('happy')},310)
        }}/>
      </div></div>
      <div className="grok-invite" aria-hidden={!ask} role="dialog" aria-label="换装邀请" style={{position:'absolute',left:Math.max(4,Math.min(left,innerWidth-180)),top:Math.max(4,point.y-(mode===1?36:20)),width:168,padding:12,boxSizing:'border-box',borderRadius:16,transformOrigin:point.x+40<innerWidth/2?'0% 80%':'100% 80%',background:'var(--dsw-alias-bg-layer-1,Canvas)',color:'var(--dsw-alias-label-primary,CanvasText)',boxShadow:'0 3px 18px #0002',pointerEvents:ask?'auto':'none',fontSize:14}}
        onMouseEnter={()=>pause(true)} onMouseLeave={e=>pause(e.currentTarget.contains(document.activeElement))}
        onFocus={()=>pause(true)} onBlur={e=>pause(e.currentTarget.matches(':hover')||e.currentTarget.contains(e.relatedTarget))}>
        {error?'暂时无法打开侧栏':'是要给我穿衣服吗？'}
        <div style={{display:'flex',gap:8,marginTop:8}}>
          <button type="button" className="davs-chip" style={{flex:1}} onClick={()=>{
            setDock({wardrobe:true})
            if(openWardrobeTab())show(false)
            else{setDock({wardrobe:false});fail(true)}
          }}>{error?'重试':'是'}</button>
          <button type="button" className="davs-chip" style={{flex:1}} onClick={()=>{
            show(false)
            const choices=pool.filter(x=>x!==last.current)
            last.current=choices[Math.floor(Math.random()*choices.length)]
            react(last.current)
          }}>不是</button>
        </div>
      </div>
    </div>
  </div>
}

