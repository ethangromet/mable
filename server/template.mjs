// The sample content is written around the day in template.json's "today". Move its dates so it reads as current
// whenever a copy is first opened, by whole weeks (the nearest one) so work stays on weekdays.
export function freshenTemplate(tpl,now=new Date()){
  if(!tpl.today)return tpl;
  const DAY=864e5,by=Math.round((Date.parse(now.toISOString().slice(0,10))-Date.parse(tpl.today))/DAY/7)*7*DAY;
  const day=s=>new Date(Date.parse(s)+by).toISOString().slice(0,10),stamp=s=>new Date(Math.min(Date.parse(s)+by,+now)).toISOString();
  const dates=new Set((tpl.tables||[]).flatMap(t=>(Array.isArray(t.fields)?t.fields:Object.entries(t.fields||{}).map(([id,f])=>({id,...f}))).filter(f=>f.type==='date').map(f=>f.id)));
  for(const r of tpl.records||[]){
    for(const k in r.c)if(dates.has(k)&&/^\d{4}-\d\d-\d\d$/.test(r.c[k]))r.c[k]=day(r.c[k]);
    if(r.ct)r.ct=stamp(r.ct);if(r.mt)r.mt=stamp(r.mt);
  }
  return tpl;
}
