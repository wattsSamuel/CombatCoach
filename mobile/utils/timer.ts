export type TimerConfig = { rounds:number; work:number; rest:number };
export type Phase = { round:number; rest:boolean; seconds:number };
export function phases(c:TimerConfig):Phase[] {
 if(!Number.isInteger(c.rounds)||c.rounds<1||c.rounds>99||!Number.isInteger(c.work)||c.work<1||c.work>3600||!Number.isInteger(c.rest)||c.rest<0||c.rest>3600) throw new Error('Use 1–99 rounds, 1–3600 work seconds and 0–3600 rest seconds.');
 const result:Phase[]=[];
 for(let round=1;round<=c.rounds;round++){result.push({round,rest:false,seconds:c.work});if(round<c.rounds&&c.rest>0)result.push({round,rest:true,seconds:c.rest});}
 return result;
}
export function locate(schedule:Phase[],elapsed:number){let remaining=Math.max(0,elapsed);for(let index=0;index<schedule.length;index++){const phase=schedule[index];if(remaining<phase.seconds*1000)return {index,phase,seconds:Math.ceil((phase.seconds*1000-remaining)/1000)};remaining-=phase.seconds*1000;}return {index:schedule.length,phase:undefined,seconds:0};}
