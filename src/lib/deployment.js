export const STATIC_PREVIEW=import.meta.env.MODE==='pages';
export const assetUrl=name=>import.meta.env.BASE_URL+name.replace(/^\//,'');
export const viewUrl=view=>STATIC_PREVIEW?`${import.meta.env.BASE_URL}${view && view!=='camera'?'?view='+view:''}`:view && view!=='camera'?'/'+view:'/';
export const currentView=()=>STATIC_PREVIEW?(new URLSearchParams(location.search).get('view') || 'camera'):(location.pathname.replace(/^\//,'').replace(/\/$/,'') || 'camera');
