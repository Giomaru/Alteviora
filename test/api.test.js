import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
mkdirSync(join(process.cwd(),'data'),{recursive:true});
const dir=mkdtempSync(join(process.cwd(),'data','test-'));
const port=3107,base=`http://127.0.0.1:${port}`;let proc,cookie='';
async function start(){proc=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),DB_PATH:join(dir,'test.sqlite')},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{proc.stdout.on('data',d=>{if(String(d).includes('http://'))resolve();});proc.once('error',reject);proc.once('exit',c=>reject(new Error('Server exited: '+c)));setTimeout(()=>reject(new Error('Server timeout')),10000).unref();});}
async function stop(){if(!proc||proc.exitCode!==null)return;await new Promise(r=>{proc.once('exit',r);proc.kill();});}
async function req(path,body,auth=false){const r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{cookie}:{})},body:body?JSON.stringify(body):undefined});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};}
test('Reserva, conflictos, gestión, disponibilidad, acceso y persistencia',async t=>{try{await start();
await t.test('sitio público, assets y protección administrativa',async()=>{for(const p of ['/','/admin','/app.js','/style.css','/assets/consulta.png'])assert.equal((await fetch(base+p)).status,200,p);assert.equal((await req('admin/data')).status,401);assert.equal((await req('login',{email:'admin@alteviora.demo',password:'incorrecta'})).status,401);assert.equal((await req('login',{email:'admin@alteviora.demo',password:'Alteviora2026!'})).status,200);});
const d=new Date();d.setUTCDate(d.getUTCDate()+7);while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()+1);const date=d.toISOString().slice(0,10);let reference,id;
const booking={doctor_id:1,date,time:'09:00',name:'Paciente Prueba',document:'87654321',phone:'999888777',email:'prueba@example.test',consent:true,reason:'Verificación de demo'};
await t.test('DNI inválido rechazado en servidor y ceros iniciales conservados',async()=>{
for(const document of ['12AB5678','1234567','123456789','ABCDEFGH']){
assert.equal((await req('appointments',{...booking,document})).status,400);
assert.equal((await req('admin/patient',{...booking,document},true)).status,400);
assert.equal((await req('admin/patient',{...booking,id:1,document},true)).status,400);
}
assert.equal((await req('admin/patient',{name:'Paciente Ceros',document:'00123456',phone:'999777666',email:'ceros@example.test'},true)).status,200);
const p=(await req('admin/data',undefined,true)).data.patients.find(p=>p.document==='00123456');assert.ok(p);assert.equal(p.document,'00123456');
});
await t.test('dos profesionales por especialidad, con agendas independientes',async()=>{
const docs=(await req('doctors')).data;assert.equal(docs.length,12);
for(const specialty of new Set(docs.map(d=>d.specialty))){const group=docs.filter(d=>d.specialty===specialty);assert.equal(group.length,2);for(const d of group){assert.ok(d.photo);assert.ok((await req(`slots?doctor=${d.id}&date=${date}`)).data.length>0);}}
});
await t.test('imágenes locales optimizadas y disponibilidad calculada, incluso sin cupos',async()=>{
const docs=(await req('doctors')).data;
for(const name of ['consulta','recepcion','consultorio',...docs.map(d=>d.photo)])for(const suffix of ['', '-small']){const r=await fetch(base+`/assets/${name}${suffix}.webp`);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');}
const next=(await req('next-availability')).data;assert.equal(next.days,14);assert.equal(next.doctors.length,12);
for(const a of next.doctors.filter(a=>a.date)){const slots=(await req(`slots?doctor=${a.doctor_id}&date=${a.date}`)).data;assert.equal(slots[0],a.time);}
for(let i=0;i<14;i++){const day=new Date(next.from+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+i);assert.equal((await req('admin/availability',{doctor_id:12,date:day.toISOString().slice(0,10),closed:true,start:'09:00',end:'17:00'},true)).status,200);}
assert.equal((await req('next-availability')).data.doctors.find(d=>d.doctor_id===12).date,null);
});
await t.test('validación y reserva conectada al panel',async()=>{assert.equal((await req('appointments',{...booking,phone:'12'})).status,400);const r=await req('appointments',booking);assert.equal(r.status,201);reference=r.data.reference;const data=(await req('admin/data',undefined,true)).data;const a=data.appointments.find(a=>a.reference===reference);assert.ok(a);id=a.id;assert.equal(a.patient,'Paciente Prueba');assert.ok(!(await req(`slots?doctor=1&date=${date}`)).data.includes('09:00'));});
await t.test('reserva duplicada y concurrencia',async()=>{assert.equal((await req('appointments',booking)).status,409);const results=await Promise.all([req('appointments',{...booking,time:'10:00'}),req('appointments',{...booking,time:'10:00'})]);assert.deepEqual(results.map(x=>x.status).sort(),[201,409]);});
await t.test('consulta privada, reprogramación y cancelación',async()=>{assert.equal((await req('lookup',{reference,email:'otro@example.test'})).status,404);assert.equal((await req('lookup',{reference,email:booking.email})).status,200);assert.equal((await req('manage',{reference,email:booking.email,date,time:'10:00'})).status,409);assert.equal((await req('manage',{reference,email:booking.email,date,time:'09:30'})).status,200);assert.equal((await req('admin/data',undefined,true)).data.appointments.find(a=>a.id===id).time,'09:30');assert.equal((await req('manage',{reference,email:booking.email,action:'cancel'})).status,200);assert.ok((await req(`slots?doctor=1&date=${date}`)).data.includes('09:30'));});
await t.test('excepciones de horario y prevención de cierres con citas',async()=>{assert.equal((await req('admin/availability',{doctor_id:1,date,closed:true,start:'09:00',end:'17:00'},true)).status,409);assert.equal((await req('admin/availability',{doctor_id:2,date,closed:true,start:'09:00',end:'17:00'},true)).status,200);assert.deepEqual((await req(`slots?doctor=2&date=${date}`)).data,[]);assert.equal((await req('admin/availability',{doctor_id:2,date,closed:false,start:'14:00',end:'16:00'},true)).status,200);assert.deepEqual((await req(`slots?doctor=2&date=${date}`)).data,['14:00','14:30','15:00','15:30']);});
await t.test('edición de paciente, profesional y estado de cita',async()=>{const a=(await req('admin/data',undefined,true)).data;const p=a.patients.find(p=>p.document===booking.document);assert.equal((await req('admin/patient',{...p,phone:'999222333'},true)).status,200);const doc=a.doctors[5];assert.equal((await req('admin/doctor',{...doc,price:95},true)).status,200);assert.equal((await req('doctors')).data.find(x=>x.id===doc.id).price,95);const other=a.appointments.find(x=>x.patient_id===p.id&&x.status==='Confirmada');assert.equal((await req('admin/appointment',{id:other.id,date:other.date,time:other.time,status:'Atendida'},true)).status,200);});
await t.test('datos conservados al reiniciar y sesión invalidada',async()=>{await stop();await start();assert.equal((await req('lookup',{reference,email:booking.email})).data.status,'Cancelada');assert.equal((await req('admin/data',undefined,true)).status,401);});
}finally{await stop();rmSync(dir,{recursive:true,force:true});}});
