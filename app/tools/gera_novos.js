// SPDX-License-Identifier: GPL-3.0-only
// os 23 timbres novos da beta 8 (bells, vozes e outros), para o novos.js do site. Os gravados saem do MuseScore General (MIT).
// uso: SAI=SITE/novos.js node app/tools/gera_novos.js SITE "MuseScore General.sf2"
const fs=require('fs'),path=require('path');const SITE=process.argv[2],SF=process.argv[3]||process.env.SFX;
const B=require(path.join(SITE,'banco.js')),{T,FX}=B;
const env=(r1,r2,r3,r4,l1,l2,l3,l4)=>({r:[r1,r2,r3,r4],l:[l1,l2,l3,l4]});
const op=(e,ol,c,x)=>Object.assign(e,{ol,c},x||{});
const P=(r2,r3,l2,r4)=>env(99,r2,r3,r4??32,99,l2,0,0);
const L=[];
const fm=(name,sub,fx,g,ops,alg=5)=>L.push({name,sub,cat:'Bells e sinos',type:T.FM,icon:1,fx,data:B.fmVoice(Object.assign({name,alg,ops},g))});
// razao 3.5 e 1.4: parciais que nao sao multiplos da nota, o que faz soar como sino
fm('BELLS','Sino de FM, o clássico',FX.CHORUS,{fb:0},[
 op(P(28,20,84),99,1,{kvs:2,rs:2}),op(P(30,22,72),70,3,{f:50,kvs:3,rs:2}),
 op(P(30,20,80),94,1,{kvs:2,rs:2,d:3}),op(P(34,24,66),66,3,{f:50,kvs:3,rs:2,d:-3}),
 op(P(40,26,60),82,2,{kvs:3,rs:3}),op(P(52,30,40),62,7,{kvs:4,rs:3})]);
fm('BELL SUAVE','Sino macio, para louvor',FX.CHORUS,{fb:0},[
 op(P(26,20,86),99,1,{kvs:1,rs:2}),op(P(38,26,52),48,4,{kvs:3,rs:2}),
 op(P(28,20,82),92,1,{kvs:1,rs:2,d:3}),op(P(44,28,40),44,3,{f:50,kvs:3,rs:2}),
 op(P(34,24,70),80,2,{kvs:2,rs:2,d:-2}),op(P(55,30,20),40,5,{kvs:3,rs:3})]);
fm('BELL VIDRO','Vidro, agudo e claro',FX.CHORUS,{fb:0},[
 op(P(30,22,80),97,2,{kvs:2,rs:2}),op(P(42,28,50),62,7,{kvs:4,rs:3}),
 op(P(28,20,82),94,1,{kvs:2,rs:2,d:2}),op(P(48,30,40),58,11,{kvs:4,rs:3}),
 op(P(36,24,68),84,4,{kvs:3,rs:3,d:-3}),op(P(50,30,30),50,5,{f:40,kvs:3,rs:3})]);
fm('BELL PAD','Sino com pad embaixo',FX.CHORUS,{fb:3,lfs:28,lfd:50,pmd:4,pms:2},[
 op(P(28,20,82),96,2,{kvs:3,rs:2}),op(P(38,26,56),64,3,{f:50,kvs:4,rs:2}),
 op(env(42,40,30,36,99,96,94,0),93,1,{d:3}),op(env(38,40,30,36,90,86,82,0),56,1,{}),
 op(env(40,40,30,36,99,96,94,0),92,1,{d:-4}),op(env(34,40,30,36,88,84,80,0),54,2,{})]);
fm('BELL KEYS','Piano elétrico com sino',FX.CHORUS,{fb:2},[
 op(P(26,20,84,60),99,1,{kvs:2,rs:3}),op(P(32,24,66,60),62,1,{kvs:4,rs:3}),
 op(P(28,20,80,60),94,1,{kvs:2,rs:3,d:4}),op(P(44,28,46,60),60,14,{kvs:4,rs:3}),
 op(P(32,22,74,50),86,2,{kvs:3,rs:3,d:-2}),op(P(38,26,56,50),62,3,{f:50,kvs:4,rs:3})]);
fm('SINO IGREJA','Sino grande, de torre',FX.NONE,{fb:1},[
 op(P(22,16,86,26),99,1,{kvs:2,rs:1}),op(P(24,18,78,26),74,1,{f:40,kvs:3,rs:1}),
 op(P(24,18,80,26),80,0,{kvs:1,rs:1}),op(P(30,20,60,26),58,2,{f:40,kvs:2,rs:1}),
 op(P(30,22,66,28),86,2,{f:20,kvs:3,rs:2}),op(P(40,26,46,28),66,3,{f:50,kvs:3,rs:2})]);
fm('CAIXINHA','Caixinha de música',FX.NONE,{fb:0},[
 op(P(36,27,76,38),99,2,{kvs:2,rs:3}),op(P(66,40,18,40),62,5,{kvs:4,rs:3}),
 op(P(44,31,60,40),93,4,{kvs:3,rs:3,d:2}),op(P(72,44,0,40),54,7,{kvs:4,rs:4}),
 op(P(38,27,70,38),92,1,{kvs:2,rs:3,d:-2}),op(P(80,45,0,40),44,11,{kvs:4,rs:4})]);
fm('GLOCKEN','Glockenspiel de FM',FX.NONE,{fb:0},[
 op(P(34,24,78,34),99,2,{kvs:2,rs:3}),op(P(54,34,30,34),56,3,{f:38,kvs:4,rs:3}),
 op(P(50,34,40,40),88,5,{f:8,kvs:4,rs:4}),op(P(74,44,0,40),52,3,{kvs:4,rs:4}),
 op(P(36,24,72,34),86,2,{kvs:2,rs:3,d:2}),op(P(70,40,0,40),48,8,{f:20,kvs:4,rs:4})]);
fm('CRISTAL','Sininhos que brilham',FX.CHORUS,{fb:0,lfs:30,lfd:0,amd:0,pmd:5,pms:2},[
 op(P(26,20,82),93,2,{kvs:2,rs:2,d:4}),op(P(30,22,70),56,3,{f:50,kvs:3,rs:2}),
 op(P(28,20,78),93,2,{kvs:2,rs:2,d:-4}),op(P(36,24,60),54,5,{f:40,kvs:3,rs:3}),
 op(env(60,28,20,32,99,82,0,0),88,4,{kvs:2,rs:2,d:2}),op(P(40,26,50),46,1,{f:41,kvs:3,rs:2})]);
// Felucca (Leo Kuroshita), GPL-3.0-only: tools/gen_fm6_patches.py, "GLASS BELL"
{const o=(r,l,ol,c,f,d,kvs)=>({r,l,ol,c,f,d,kvs});
 fm('GLASS BELL','Sino de vidro, Felucca',FX.CHORUS,{fb:0,lfs:35,lfw:0,pms:0},[
 o([99,40,25,35],[99,80,0,0],99,1,0,0,1),o([99,35,25,35],[99,70,0,0],78,3,50,0,3),o([99,45,30,40],[99,70,0,0],91,2,38,2,1),
 o([99,50,30,40],[99,60,0,0],70,5,0,0,3),o([99,60,40,45],[99,50,0,0],86,5,40,-2,0),o([99,60,40,45],[99,50,0,0],60,1,0,0,0)]);}
// FMini-1 (Guilherme Ruppert), GPL-3.0: ja estao no arquivo do site, escondidos
global.window=global; require('vm').runInThisContext(fs.readFileSync(path.join(SITE,'fmini.js'),'utf8'));
for(const [q,n,s] of [['TUBULAR','TUBULAR','Sino tubular, FMini-1'],['MUSIC BOX','MUSIC BOX','Caixinha, FMini-1'],['CHIME BOX','CHIME BOX','Sininhos, FMini-1']]){
 const f=global.PALCO_FMINI.find(x=>x.name===q);const d=Uint8Array.from(Buffer.from(f.b64,'base64'));if(q==='TUBULAR')d[47]=Math.round(d[47]*0.45);/* vinha bem mais alto que os outros */L.push({name:n,sub:s,cat:'Bells e sinos',type:T.SYNTH,icon:1,fx:f.coro?FX.CHORUS:FX.NONE,data:d});}
// gravados: MuseScore General (MIT)
const b=fs.readFileSync(SF),sf=B.sf2Parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
const Q=[[9,'GLOCK GRAV','Glockenspiel gravado','Bells e sinos',18],[8,'CELESTA GR','Celesta gravada','Bells e sinos',24],[10,'CAIXINHA GR','Caixinha gravada','Bells e sinos',16],
[52,'CORAL AAH','Coral gravado, "aah"','Vozes',44],[53,'CORAL OOH','Coral gravado, "ooh"','Vozes',36,0.07],[21,'SANFONA','Acordeon gravado','Diversos',40],[24,'VIOLAO','Violão de nylon','Diversos',36],[46,'HARPA GRAV','Harpa gravada','Diversos',30],[75,'PAN FLUTE','Flauta de pã','Diversos',24],[66,'SAX TENOR','Sax tenor gravado','Diversos',36]];
for(const [pr,n,s,cat,kb,at] of Q){const p=sf.presets.find(x=>x.bank===0&&x.preset===pr);const t=B.sf2Convert(sf,p.i,kb,0);{const v=new DataView(t.data.buffer,t.data.byteOffset);t.at=v.getFloat32(4,true).toFixed(3)+'/'+v.getFloat32(8,true).toFixed(2);if(at)v.setFloat32(4,at,true);}
 L.push({name:n,sub:s,cat,type:T.SAMPLE,icon:5,fx:FX.NONE,data:t.data,de:p.name+' ataque/fim '+t.at,z:t.info.map(z=>z.root+z.kind[0]+(z.loop>=0?'L':'')).join(' ')});}
module.exports={L,B};
if(process.env.SAI)fs.writeFileSync(process.env.SAI,'/* SPDX-License-Identifier: GPL-3.0-only (os gravados: MIT, veja CREDITOS.md). Feito por app/tools/gera_novos.js */\nwindow.PALCO_NOVOS='+JSON.stringify(L.map(t=>({name:t.name,sub:t.sub,cat:t.cat,type:t.type,icon:t.icon,fx:t.fx,b64:Buffer.from(t.data).toString('base64')})))+';\n');
if(require.main===module)for(const t of L)console.log(t.name.padEnd(12),t.cat.padEnd(14),(t.data.length/1024).toFixed(1)+' KB',t.de||'',t.z||'');
