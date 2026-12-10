import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const read=(name)=>readFile(path.join(root,name),'utf8');
const assets={};
const app=['index.html','student.css','student.js','cloud.js','cloud.css','manifest.webmanifest','icon-192.png','icon-512.png','icon-512-maskable.png'];
app.push('install.js','sw.js');
const orbit=['index.html','curriculum.css','curriculum.js','start.js','phone.css','journey.html','journey.js','journey.css'];
for (const name of [...app,...orbit.map(n=>'skill-orbit/'+n)]) {
  const ext=path.extname(name);
  const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'}[ext];
  let body=ext==='.png'?(await readFile(path.join(root,'site',name))).toString('base64'):await read('site/'+name);
  if(ext==='.html'){
    if(name==='index.html'){
      body=body.replace('rel="manifest"', 'rel="manifest" crossorigin="use-credentials"')
        .replace('</head>','<script src="/install.js"></script></head>')
        .replace('<div class="quick-links"><button id="homeTask">','<div class="quick-links"><button id="installApp" type="button" hidden>Install app</button><button id="homeTask">');
    }
    body=body.replace('</head>','<link rel="stylesheet" href="/cloud.css"></head>');
    // Bootstrap before any existing UI code reads student progress.
    body=body.replace(/<body[^>]*>/,'$&<script src="/cloud.js"></script>');
  }
  assets['/'+name]=[type,body];
}
const worker=(await read('worker/workspace.mjs')).replace('export async function workspace','async function workspace')+'\n'+
  (await read('worker/router.mjs')).replace("import {workspace} from './workspace.mjs';",'')+'\n'+
  'const assets='+JSON.stringify(assets)+';\n'+`export default serve((path,method)=>{
    const record=Object.hasOwn(assets,path)&&assets[path];
    if(!record)return new Response('Not found',{status:404});
    const [type,body]=record;
    const content=method==='HEAD'?null:type==='image/png'?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):body;
    return new Response(content,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Referrer-Policy':'strict-origin-when-cross-origin'}});
  });`;
await mkdir(path.join(root,'dist/server'),{recursive:true});
await mkdir(path.join(root,'dist/.openai'),{recursive:true});
await writeFile(path.join(root,'dist/server/index.js'),worker);
await copyFile(path.join(root,'.openai/hosting.json'),path.join(root,'dist/.openai/hosting.json'));
