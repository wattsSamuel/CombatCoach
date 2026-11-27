import { useCallback,useEffect,useRef,useState } from 'react';
import { Text,View,Vibration } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAudioPlayer } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { Button,Card,Field,Label,Page,Title,s } from '../components/CoachUI';
import { save,settings } from '../repositories/records';
import { locate,phases,Phase } from '../utils/timer';
export default function Timer(){
 useKeepAwake();
 const player=useAudioPlayer(require('../assets/audio/bell.wav'));
 const [rounds,setRounds]=useState('5'),[work,setWork]=useState('180'),[rest,setRest]=useState('60'),[schedule,setSchedule]=useState<Phase[]>([]),[elapsed,setElapsed]=useState(0),[running,setRunning]=useState(false),[error,setError]=useState(''),[sound,setSound]=useState(true),[vibrate,setVibrate]=useState(true),[logged,setLogged]=useState(false),[saving,setSaving]=useState(false);
 const startAt=useRef(0),base=useRef(0),last=useRef(-1);
 useFocusEffect(useCallback(()=>{let active=true;void settings().then(v=>{if(active&&schedule.length===0){setRounds(v.rounds||'5');setWork(v.work||'180');setRest(v.rest||'60');setSound(v.sound!=='off');setVibrate(v.vibration!=='off')}}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}},[schedule.length]));
 const position=locate(schedule,elapsed),done=schedule.length>0&&!position.phase;
 useEffect(()=>{if(!running)return;const tick=()=>setElapsed(base.current+Math.max(0,Date.now()-startAt.current));const id=setInterval(tick,100);return()=>clearInterval(id)},[running]);
 useEffect(()=>{if(!schedule.length||position.index===last.current)return;last.current=position.index;if(sound){void player.seekTo(0).then(()=>player.play()).catch(()=>setError('Audio alert unavailable.'))}if(vibrate)Vibration.vibrate(350);if(!position.phase)setRunning(false)},[position.index,position.phase,schedule.length,player,sound,vibrate]);
 const start=()=>{try{const next=phases({rounds:Number(rounds),work:Number(work),rest:Number(rest)});setSchedule(next);setElapsed(0);base.current=0;startAt.current=Date.now();last.current=-1;setLogged(false);setError('');setRunning(true)}catch(e){setError(String(e))}};
 const pause=()=>{base.current+=Math.max(0,Date.now()-startAt.current);setElapsed(base.current);setRunning(false)};
 const reset=()=>{setRunning(false);setSchedule([]);setElapsed(0);base.current=0;last.current=-1;setLogged(false)};
 const log=async()=>{setSaving(true);try{await save('history',{name:'Round timer',date:new Date().toISOString(),duration:String(Math.round(schedule.reduce((n,p)=>n+p.seconds,0)/60*100)/100),notes:`${rounds} rounds of ${work}s; ${rest}s rest`,source:'Timer'});setLogged(true)}catch(e){setError(String(e))}finally{setSaving(false)}};
 const seconds=position.seconds;
 return <Page><Title>Round timer</Title>{schedule.length===0?<Card><Field label="Rounds" numeric value={rounds} onChange={setRounds}/><Field label="Round seconds" numeric value={work} onChange={setWork}/><Field label="Rest seconds" numeric value={rest} onChange={setRest}/><Button title="Start training" onPress={start}/></Card>:<Card><Text style={{color:done?'#22C55E':position.phase?.rest?'#F59E0B':'#FFFFFF',fontSize:24,textAlign:'center',fontWeight:'bold'}}>{done?'COMPLETE':position.phase?.rest?'REST':`ROUND ${position.phase?.round} / ${rounds}`}</Text><Text style={{color:'white',fontSize:78,fontWeight:'900',textAlign:'center',fontVariant:['tabular-nums']}}>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</Text><View style={s.row}>{!done&&<Button title={running?'Pause':'Resume'} onPress={()=>{if(running)pause();else{startAt.current=Date.now();setRunning(true)}}}/>}<Button title="Reset" secondary disabled={saving} onPress={reset}/></View>{done&&<Button title={logged?'Saved to history':'Save session to history'} disabled={logged||saving} onPress={()=>void log()}/>}</Card>}{error!==''&&<Label>{error}</Label>}<Label>Keep this screen open during training. Alerts use your device volume and vibration settings.</Label></Page>
}
