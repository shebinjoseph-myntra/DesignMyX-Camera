import {TIMER_OPTIONS} from "../slotmachine/shared/scenePreferences.js";
export const DELAYS=TIMER_OPTIONS;
export const DEFAULT_DELAY=2;
export const validDelay=value=>DELAYS.includes(value)?value:DEFAULT_DELAY;
export const nextDelay=value=>DELAYS[(DELAYS.indexOf(validDelay(value))+1)%DELAYS.length];
export function delayReadout({countdown=false,elapsed=0,seconds=2,printing=false,printed=false}={}){
 const delay=validDelay(seconds);
 if(countdown&&delay>0&&elapsed<delay)return {label:String(Math.ceil(delay-Math.max(0,elapsed))),mode:'countdown',seconds:delay};
 if(printed)return {label:'PRINTED',mode:'printed',seconds:delay};
 if(printing)return {label:'PRINTING',mode:'printing',seconds:delay};
 return {label:null,mode:'ready',seconds:delay};
}
