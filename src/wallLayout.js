export const DEFAULT_WALL_SETTINGS={layout:'myx',photosPerPage:36,rotationSeconds:20,showNames:true,showCount:true,showRibbons:true};
export function wallBatch(photos,page,layout='myx',settings=DEFAULT_WALL_SETTINGS) {
  const size=layout==='gallery'?Math.min(24,settings.photosPerPage):settings.photosPerPage;
  const pages=Math.max(1,Math.ceil(photos.length/size)),current=((page%pages)+pages)%pages;
  return {photos:photos.slice(current*size,(current+1)*size),pages,current,size};
}
const noise=seed=>{let n=Math.imul(seed+19,2654435761)>>>0;n^=n>>>13;return (n>>>0)/4294967295;};
export function collageSlots(count) {
  if(count<=3)return [[12,43,-5],[88,58,5],[72,15,-3]].slice(0,count);
  const [cols,rows]=count<=12?[6,3]:count<=24?[8,4]:count<=36?[10,5]:[12,5];
  const candidates=[];
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++) {
    const x=6+88*col/(cols-1),y=13+74*row/(rows-1),seed=row*cols+col;
    if(x>33 && x<67 && y>37 && y<63)continue;
    candidates.push([x+(noise(seed*3)-.5)*3.5,y+(noise(seed*3+1)-.5)*4.5,(noise(seed*3+2)-.5)*14]);
  }
  // Choose distant positions first, so short groups still span the screen.
  const result=[];
  while(result.length<count && candidates.length) {
    let best=0,score=-1;
    for(let i=0;i<candidates.length;i++) {
      const [x,y]=candidates[i];
      const distance=result.length?Math.min(...result.map(([a,b])=>(x-a)**2+((y-b)*.8)**2)):10000-((x-10)**2+(y-46)**2);
      if(distance>score){score=distance;best=i;}
    }
    result.push(candidates.splice(best,1)[0]);
  }
  return result;
}
