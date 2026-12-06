import { useCallback,useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button,Card,Field,Label,Page,Title,s } from './CoachUI';
import { useAppTheme } from '../contexts/ThemeContext';
import { ClockTimePicker,DatePicker,OptionPicker } from './TimePickers';
import { Entry,Fields,Kind,list,remove,save } from '../repositories/records';
function ClientBookingHistory({clientId,client,bookings,error}:{clientId:string;client:string;bookings:Entry[]|undefined;error:string}) {
 const matching=bookings?.filter(booking=>booking.fields.clientId===clientId||(!booking.fields.clientId&&(booking.fields.client??'').trim().toLowerCase()===client.trim().toLowerCase())).sort((a,b)=>`${b.fields.date} ${b.fields.time}`.localeCompare(`${a.fields.date} ${a.fields.time}`))??[];
 const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`,currentTime=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
 return <View style={{gap:4}}><Label>PT booking history</Label>{error!==''?<Label>Could not load bookings: {error}</Label>:bookings===undefined?<Label>Loading bookings…</Label>:matching.length===0?<Label>No PT sessions recorded.</Label>:matching.map(booking=>{const date=booking.fields.date??'',time=booking.fields.time??'',upcoming=date>today||(date===today&&time>=currentTime);return <Label key={booking.id}>{date} · {time} · {booking.fields.duration} min · {upcoming?'Upcoming':'Past'}</Label>})}</View>;
}
export type Spec = {key:string;label:string;required?:boolean;multiline?:boolean;type?:'date'|'time'};
export default function RecordsScreen({kind,title,specs}:{kind:Kind;title:string;specs:Spec[]}) {
 const {colors}=useAppTheme();
 const [rows,setRows]=useState<Entry[]>([]),[fields,setFields]=useState<Fields>({}),[editing,setEditing]=useState<string|undefined>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[search,setSearch]=useState(''),[bookingRows,setBookingRows]=useState<Entry[]|undefined>(),[bookingError,setBookingError]=useState(''),[coachRows,setCoachRows]=useState<Entry[]>([]),[coachError,setCoachError]=useState('');
 const refresh=useCallback(async()=>{try{setRows(await list(kind));setError('');if(kind==='students'){try{setBookingRows(await list('bookings'));setBookingError('')}catch(e){setBookingRows(undefined);setBookingError(String(e))}}else{setBookingRows(undefined);setBookingError('')}if(kind==='classes'){try{setCoachRows(await list('coaches'));setCoachError('')}catch(e){setCoachRows([]);setCoachError(String(e))}}else{setCoachRows([]);setCoachError('')}}catch(e){setError(String(e))}},[kind]);
 useFocusEffect(useCallback(()=>{void refresh()},[refresh]));
 const reset=()=>{setFields({});setEditing(undefined)};
 const perform=async(action:()=>Promise<void>)=>{if(busy)return;setBusy(true);try{await action();await refresh()}catch(e){setError(String(e))}finally{setBusy(false)}};
 const submit=()=>{if(specs.some(f=>f.required&&!fields[f.key]?.trim())){setError('Please complete required fields.');return;}if(kind==='classes'&&fields.startTime>=fields.endTime){setError('End time must be later than start time.');return;}void perform(async()=>{const savedFields={...fields};if(kind==='classes')delete savedFields.time;await save(kind,savedFields,editing);reset()})};
 const complete=(row:Entry)=>void perform(async()=>{await save('history',{...row.fields,date:new Date().toISOString(),source:'Class'},'class-'+row.id);await save('classes',{...row.fields,status:'Completed'},row.id)});
 const setField=(key:string,value:string)=>setFields(old=>({...old,[key]:value}));
 const savedCoaches=Array.from(new Set(coachRows.map(row=>row.fields.name?.trim()).filter((name):name is string=>Boolean(name))));
 const renderField=(field:Spec)=>{
  const label=field.label+(field.required?' *':'');
  const value=fields[field.key]??'';
  const onChange=(nextValue:string)=>setField(field.key,nextValue);
  if(field.type==='date')return <DatePicker label={label} value={value} onChange={onChange}/>;
  if(field.type==='time')return <ClockTimePicker label={label} value={value} onChange={onChange}/>;
  if(kind==='classes'&&field.key==='coach')return <View style={{gap:8}}>
   {savedCoaches.length>0&&<OptionPicker label="Choose a saved coach (optional)" title="Select a coach" placeholder="Choose a saved coach" value={savedCoaches.includes(value)?value:''} options={[{label:'No saved coach selected',value:''},...savedCoaches.map(name=>({label:name,value:name}))]} onChange={onChange}/>}
   {coachError!==''&&<Text style={{color:colors.primary}}>Saved coaches unavailable: {coachError}</Text>}
   <Field label={savedCoaches.length>0?'Coach name (optional)':label} value={value} onChange={onChange}/>
  </View>;
  return <Field label={label} multiline={field.multiline} value={value} onChange={onChange}/>;
 };
 return <Page><Title>{title}</Title>{kind==='history'&&<Card><Label>Sessions: {rows.length}</Label><Label>Total recorded minutes: {Math.round(rows.reduce((total,r)=>total+(Number.isFinite(Number(r.fields.duration))?Math.max(0,Number(r.fields.duration)):0),0)*100)/100}</Label></Card>}<Card><Label>{editing?'Edit record':'New record'}</Label>{specs.map(field=><View key={field.key}>{renderField(field)}</View>)}<Button title={editing?'Update':'Save'} onPress={submit} disabled={busy}/>{editing&&<Button title="Cancel" secondary onPress={reset}/>}</Card>{error!==''&&<Text accessibilityRole="alert" style={{color:colors.primary}}>{error}</Text>}<Field label="Search records" value={search} onChange={setSearch}/>{rows.length===0&&<Label>No records yet.</Label>}{rows.filter(r=>Object.values(r.fields).join(' ').toLowerCase().includes(search.toLowerCase())).map(r=><Card key={r.id}>{specs.map(f=>r.fields[f.key]?<Label key={f.key}>{f.label}: {r.fields[f.key]}</Label>:null)}{kind==='classes'&&<Label>Status: {r.fields.status||'Planned'}</Label>}{kind==='students'&&<ClientBookingHistory clientId={r.id} client={r.fields.name??''} bookings={bookingRows} error={bookingError}/>}<View style={s.row}><Button title="Edit" secondary disabled={busy} onPress={()=>{setEditing(r.id);setFields(kind==='classes'?{...r.fields,startTime:r.fields.startTime??r.fields.time??'',endTime:r.fields.endTime??''}:r.fields)}}/><Button title="Delete" secondary disabled={busy} onPress={()=>Alert.alert('Delete record?','This cannot be undone.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>void perform(async()=>{await remove(kind,r.id);if(editing===r.id)reset()})}])}/>{kind==='classes'&&r.fields.status!=='Completed'&&<Button title="Complete class" disabled={busy} onPress={()=>void complete(r)}/>}</View></Card>)}</Page>
}
