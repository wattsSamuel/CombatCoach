import { useCallback,useState } from 'react';
import { Alert, Share } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect } from 'expo-router';
import { Button,Card,Field,Label,Page,Title } from '../components/CoachUI';
import { useAppTheme } from '../contexts/ThemeContext';
import { DurationPicker } from '../components/TimePickers';
import { Fields,Kind,list,save } from '../repositories/records';
import { getCombos } from '../repositories/comboRepository';
import { restoreBackup } from '../utils/backupRestore';
import { phases } from '../utils/timer';
export default function Settings(){
 const [v,setV]=useState<Fields>({rounds:'5',work:'180',rest:'60',sound:'on',vibration:'on'}),[message,setMessage]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
 const {colorScheme,setColorScheme,ready:themeReady,error:themeError}=useAppTheme();
 const [themeBusy,setThemeBusy]=useState(false);
 useFocusEffect(useCallback(()=>{let active=true;void list('settings').then(rows=>{if(active){setV(old=>({...old,...rows[0]?.fields}));setReady(true)}}).catch(e=>{if(active)setMessage(String(e))});return()=>{active=false}},[]));
 const set=(key:string,value:string)=>setV(old=>({...old,[key]:value}));
 const toggleLightMode=async()=>{const nextScheme=colorScheme==='light'?'dark':'light';setThemeBusy(true);try{await setColorScheme(nextScheme);set('colorScheme',nextScheme)}catch(e){setMessage(String(e))}finally{setThemeBusy(false)}};
 const submit=async()=>{setBusy(true);try{phases({rounds:Number(v.rounds),work:Number(v.work),rest:Number(v.rest)});await save('settings',{...v,colorScheme},'timer-defaults');setMessage('Preferences saved.')}catch(e){setMessage(String(e))}finally{setBusy(false)}};
 const mergeSelectedBackup=async(contents:string)=>{setBusy(true);try{const result=await restoreBackup(contents);setMessage(`Merged ${result.comboCount} combos and ${result.recordCount} records.${result.warnings.length?` ${result.warnings.join(' ')}`:''}`)}catch(e){setMessage(String(e))}finally{setBusy(false)}};
 const importData=async()=>{setBusy(true);try{const result=await DocumentPicker.getDocumentAsync({type:'application/json',copyToCacheDirectory:true});if(result.canceled)return;const asset=result.assets[0];if(asset.size&&asset.size>25*1024*1024)throw new Error('Backup files must be smaller than 25 MB.');const contents=asset.file?await asset.file.text():await FileSystem.readAsStringAsync(asset.uri);setBusy(false);Alert.alert('Merge JSON backup?','Records with matching IDs will be updated. Local records not in the file will be kept.',[{text:'Cancel',style:'cancel'},{text:'Merge',onPress:()=>void mergeSelectedBackup(contents)}])}catch(e){setMessage(String(e))}finally{setBusy(false)}};
 const exportData=async()=>{setBusy(true);try{const kinds:Kind[]=['students','coaches','classes','journal','history','settings','bookings','timer-presets'];const records=Object.fromEntries(await Promise.all(kinds.map(async k=>[k,await list(k)] as const)));await Share.share({message:JSON.stringify({version:1,exportedAt:new Date().toISOString(),combos:await getCombos(),records},null,2),title:'Coach Tracker export'});setMessage('Export prepared.')}catch(e){setMessage(String(e))}finally{setBusy(false)}};
 return <Page><Title>Settings</Title><Card><Label>Appearance</Label><Button title={`Light mode: ${colorScheme==='light'?'On':'Off'}`} secondary={colorScheme!=='light'} disabled={!themeReady||themeBusy} onPress={()=>void toggleLightMode()}/>{themeError!==''&&<Label>Could not load appearance preferences: {themeError}</Label>}</Card><Card><Label>Timer defaults</Label><Field label="Rounds" numeric value={v.rounds} onChange={x=>set('rounds',x)}/><DurationPicker label="Round duration" minSeconds={1} valueSeconds={Number(v.work)} onChange={seconds=>set('work',String(seconds))}/><DurationPicker label="Rest duration" valueSeconds={Number(v.rest)} onChange={seconds=>set('rest',String(seconds))}/><Button title={`Sound: ${v.sound}`} secondary onPress={()=>set('sound',v.sound==='on'?'off':'on')}/><Button title={`Vibration: ${v.vibration}`} secondary onPress={()=>set('vibration',v.vibration==='on'?'off':'on')}/><Button title="Save preferences" disabled={!ready||!themeReady||busy} onPress={()=>void submit()}/></Card><Card><Label>Data export and restore</Label><Label>Exports include student and coaching information. Imports merge by ID and keep local records not included in the backup.</Label><Button title="Share JSON export" disabled={busy} onPress={()=>void exportData()}/><Button title="Import JSON backup" secondary disabled={busy} onPress={()=>void importData()}/></Card>{message!==''&&<Label>{message}</Label>}</Page>
}
