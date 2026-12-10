export const COLORS={Java:'#f3aa70',Python:'#68c9b3',DSA:'#a9a2f9',Extras:'#f0d37c'};
export const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
export const done=(node,progress)=>progress[node.id]?.status==='done';
export const unlocked=(node,progress)=>node.parents.every(id=>progress[id]?.status==='done');
export function toggle(node,nodes,progress,date=today()){
 if(done(node,progress)){
  const completedChild=nodes.find(n=>done(n,progress)&&n.parents.includes(node.id));
  if(completedChild)return {progress,error:`First unmark ${completedChild.title}, which depends on this skill.`};
  return {progress:{...progress,[node.id]:{...progress[node.id],status:'todo',completedDate:null}},error:''};
 }
 if(!unlocked(node,progress))return {progress,error:'Complete all prerequisites before unlocking this skill.'};
 return {progress:{...progress,[node.id]:{...progress[node.id],status:'done',completedDate:date}},error:''};
}
export function stats(nodes,progress){return Object.fromEntries(Object.keys(COLORS).map(c=>{const group=nodes.filter(n=>n.category===c),finished=group.filter(n=>done(n,progress)),xp=finished.reduce((s,n)=>s+n.xp,0);return [c,{done:finished.length,total:group.length,percent:Math.round(finished.length/group.length*100),xp,level:Math.floor(xp/150)+1}]}));}
export function streak(progress,date=today()){
 const days=new Set(Object.values(progress).filter(x=>x.status==='done'&&x.completedDate).map(x=>x.completedDate));
 const d=new Date(`${date}T12:00:00`);let result=0;
 if(!days.has(date))d.setDate(d.getDate()-1);
 while(days.has(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)){result++;d.setDate(d.getDate()-1)}return result;
}
