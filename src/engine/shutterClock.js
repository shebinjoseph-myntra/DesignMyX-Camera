/** Absolute deadline: dropped frames never add another second to the countdown. */
export async function waitForShutter({seconds,onTick=()=>{},isActive=()=>true,now=()=>performance.now(),sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 const deadline=now()+Math.max(0,seconds)*1000;let previous;
 while(isActive()){
  const remaining=deadline-now();
  if(remaining<=0){onTick(0);return true;}
  const count=Math.ceil(remaining/1000);
  if(count!==previous){previous=count;onTick(count);}
  await sleep(Math.max(1,remaining-(count-1)*1000));
 }
 return false;
}
