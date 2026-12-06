export type TimerConfig = { rounds:number; work:number; rest:number };
export type Phase = { round:number; rest:boolean; seconds:number };
export function shouldPlayCountdownCue(phase:Phase|undefined,secondsRemaining:number) {
 if(!phase||secondsRemaining<1) return false;
 return phase.rest ? secondsRemaining<=3 : phase.seconds>10&&secondsRemaining===10;
}
export function createSchedule(rounds:string,work:string,rest:string):Phase[] {
 const roundCount=Number(rounds);
 const workSeconds=Math.round(Number(work)*60);
 const restSeconds=Math.round(Number(rest)*60);
 if(!Number.isInteger(roundCount)||roundCount<1||!Number.isFinite(workSeconds)||!Number.isFinite(restSeconds)||workSeconds<=0||restSeconds<0) throw new Error('Enter valid round, work and rest times.');
 return phases({rounds:roundCount,work:workSeconds,rest:restSeconds});
}
export function phases(c:TimerConfig):Phase[] {
 if(!Number.isInteger(c.rounds)||c.rounds<1||c.rounds>99||!Number.isInteger(c.work)||c.work<1||c.work>3600||!Number.isInteger(c.rest)||c.rest<0||c.rest>3600) throw new Error('Use 1–99 rounds, 1–3600 work seconds and 0–3600 rest seconds.');
 const result:Phase[]=[];
 for(let round=1;round<=c.rounds;round++){result.push({round,rest:false,seconds:c.work});if(round<c.rounds&&c.rest>0)result.push({round,rest:true,seconds:c.rest});}
 return result;
}
export function locate(schedule:Phase[],elapsed:number){let remaining=Math.max(0,elapsed);for(let index=0;index<schedule.length;index++){const phase=schedule[index];if(remaining<phase.seconds*1000)return {index,phase,seconds:Math.ceil((phase.seconds*1000-remaining)/1000)};remaining-=phase.seconds*1000;}return {index:schedule.length,phase:undefined,seconds:0};}
