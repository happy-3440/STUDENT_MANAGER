export function parseLeetCodeUsername(value){
 const text=value.trim();
 if(!text)return '';
 let username=text;
 if(/^https?:\/\//i.test(text)){
  try{const url=new URL(text);if(url.protocol!=='https:'||!['leetcode.com','www.leetcode.com'].includes(url.hostname)||url.search||url.hash)return null;const parts=url.pathname.split('/').filter(Boolean);if(parts.length===2&&parts[0]==='u')username=parts[1];else if(parts.length===1)username=parts[0];else return null}catch{return null}
 }
 return /^[A-Za-z0-9_-]{1,30}$/.test(username)?username:null;
}
