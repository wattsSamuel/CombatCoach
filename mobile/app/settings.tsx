import { useCallback,useState } from 'react';
import { Share } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button,Card,Field,Label,Page,Title } from '../components/CoachUI';
import { Fields,Kind,list,save } from '../repositories/records';
import { getCombos } from '../repositories/comboRepository';
import { phases } from '../utils/timer';
export default function Settings(){
 const [v,setV]=useState<Fields>({rounds:'5',work:'180',rest:'60',sound:'on',vibration:'on'}),[message,setMessage]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
 useFocusEffect(useCallback(()=>{let active=true;void list('settings').then(rows=>{if(active){setV(old=>({...old,...rows[0]?.fields}));setReady(true)}}).catch(e=>{if(active)setMessage(String(e))});return()=>{active=false}},[]));
 const set=(key:string,value:string)=>setV(old=>({...old,[key]:value}));
 const submit=async()=>{setBusy(true);try{phases({rounds:Number(v.rounds),work:Number(v.work),rest:Number(v.rest)});await save('settings',v,'timer-defaults');setMessage('Preferences saved.')}catch(e){setMessage(String(e))}finally{setBusy(false)}};
 const exportData=async()=>{setBusy(true);try{const kinds:Kind[]=['students','coaches','classes','journal','history','settings','bookings','timer-presets'];const records=Object.fromEntries(await Promise.all(kinds.map(async k=>[k,await list(k)] as const)));await Share.share({message:JSON.stringify({version:1,exportedAt:new Date().toISOString(),combos:await getCombos(),records},null,2),title:'Coach Tracker export'});setMessage('Export prepared.')}catch(e){setMessage(String(e))}finally{setBusy(false)}};
 return <Page><Title>Settings</Title><Card><Label>Timer defaults</Label><Field label="Rounds" numeric value={v.rounds} onChange={x=>set('rounds',x)}/><Field label="Round seconds" numeric value={v.work} onChange={x=>set('work',x)}/><Field label="Rest seconds" numeric value={v.rest} onChange={x=>set('rest',x)}/><Button title={`Sound: ${v.sound}`} secondary onPress={()=>set('sound',v.sound==='on'?'off':'on')}/><Button title={`Vibration: ${v.vibration}`} secondary onPress={()=>set('vibration',v.vibration==='on'?'off':'on')}/><Button title="Save preferences" disabled={!ready||busy} onPress={()=>void submit()}/></Card><Card><Label>Data export</Label><Label>Export contains student and coaching information. Share only with trusted recipients. This is a JSON export, not an automatic restore.</Label><Button title="Share JSON export" disabled={busy} onPress={()=>void exportData()}/></Card>{message!==''&&<Label>{message}</Label>}</Page>
}
