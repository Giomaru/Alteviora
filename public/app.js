import {$,esc,api,localDate,dateLabel,money,toast,modal,errorBox,formError,submitGuard,field,readForm,dateInput} from './shared.js';
let doctors=[];let booking={};let selected='';let slotRequest=0;let nextAvailability=null;let availabilityError=false;
const icons=[
 '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
 '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/><path d="M4 12h4l2-4 4 8 2-4h4"/>',
 '<circle cx="12" cy="12" r="9"/><path d="M8 10h.01M16 10h.01M8 15q4 4 8 0M9 3q0 4 4 3"/>',
 '<circle cx="12" cy="8" r="6"/><path d="M12 14v8m-4-4h8"/>',
 '<path d="M12 3c-2 4-7 8-7 12a7 7 0 0 0 14 0c0-4-5-8-7-12Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',
 '<path d="M20 3C9 2 3 7 5 14s13 8 15-11Z"/><path d="M4 21 16 8m-7 7v-5m4 1h4"/>'
].map(p=>`<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`);

$('#year').textContent=new Date().getFullYear();
const backToTop=$('#back-to-top');
const updateBackToTop=()=>{backToTop.hidden=window.scrollY<480;};
window.addEventListener('scroll',updateBackToTop,{passive:true});
backToTop.onclick=()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
updateBackToTop();
$('#menu-toggle').onclick=()=>{const open=$('#navigation').classList.toggle('open');$('#menu-toggle').setAttribute('aria-expanded',open);};
$('#navigation').addEventListener('click',()=>{$('#navigation').classList.remove('open');$('#menu-toggle').setAttribute('aria-expanded','false');});
async function loadDoctors(){
  $('#specialties').innerHTML='<p class="loading">Cargando especialidades…</p>';
  $('#team').innerHTML='<p class="loading">Cargando profesionales…</p>';
  try{doctors=await api('doctors');renderDoctors();void loadNextAvailability();}
  catch(e){const message=`<p class="error">${esc(e.message)} <button class="text-btn" data-action="retry-doctors">Reintentar</button></p>`;$('#specialties').innerHTML=message;$('#team').innerHTML=message;}
}
await loadDoctors();
async function loadNextAvailability(){
  availabilityError=false;nextAvailability=null;updateAvailabilityLabels();
  $('#availability-status').textContent='Consultando próximos horarios disponibles…';
  try{nextAvailability=await api('next-availability');$('#availability-status').textContent=`Disponibilidad de los próximos ${nextAvailability.days} días · hora de Lima. Se vuelve a validar al confirmar la reserva.`;}
  catch{availabilityError=true;$('#availability-status').innerHTML='No pudimos consultar los próximos horarios. <button class="text-btn" data-action="retry-availability">Reintentar horarios</button>';}
  updateAvailabilityLabels();
}
function availabilityLabel(id){
  if(availabilityError)return 'Consulta los horarios al reservar.';
  if(!nextAvailability)return 'Consultando próximos horarios…';
  const a=nextAvailability.doctors.find(a=>a.doctor_id===id);
  if(!a?.date)return 'Sin cupos en los próximos 14 días.';
  const label=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(a.date+'T12:00:00Z'));
  return `Próximo horario: ${label} · ${a.time} h`;
}
function updateAvailabilityLabels(){document.querySelectorAll('[data-availability]').forEach(el=>el.textContent=availabilityLabel(Number(el.dataset.availability)));}

function renderDoctors(){
  const specialties=[...new Set(doctors.map(d=>d.specialty))];
  $('#specialties').innerHTML=specialties.map((specialty,i)=>{
    const group=doctors.filter(d=>d.specialty===specialty),d=group[0];
    return `<button class="specialty" data-action="book" data-doctor="${d.id}"><span class="icon">${icons[i%icons.length]}</span><span class="link-icon">↗</span><h3>${esc(specialty)}</h3><p>${esc(d.bio)}</p><span class="price">${group.length} profesionales · Consulta desde ${money(Math.min(...group.map(x=>x.price)))}</span></button>`;
  }).join('');
  $('#team-filters').innerHTML=['Todos',...specialties].map((s,i)=>`<button class="team-filter" aria-pressed="${i===0}" data-specialty="${esc(s)}">${esc(s)}</button>`).join('');
  $('#team-filters').addEventListener('click',e=>{
    const b=e.target.closest('[data-specialty]');if(!b)return;
    $('#team-filters').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    drawTeam(b.dataset.specialty);
  });
  drawTeam('Todos');
}
function drawTeam(specialty){
  const list=specialty==='Todos'?doctors:doctors.filter(d=>d.specialty===specialty);
  $('#team').innerHTML=list.map(d=>`<article class="doctor-card"><div class="doctor-portrait">${d.photo?`<img src="/assets/${esc(d.photo)}.webp" srcset="/assets/${esc(d.photo)}-small.webp 360w, /assets/${esc(d.photo)}.webp 720w" sizes="(max-width: 800px) 45vw, 380px" width="720" height="900" loading="lazy" decoding="async" alt="Retrato generado de ${esc(d.name)}, profesional ficticio de ${esc(d.specialty)}">`:`<span class="initials">${esc(d.initials)}</span>`}<span class="portrait-label">RETRATO FICTICIO · IA</span></div><div class="doctor-body"><h3>${esc(d.name)}</h3><span class="specialty-label">${esc(d.specialty)}</span><p>${esc(d.bio)}</p><span class="next-availability" data-availability="${d.id}">${esc(availabilityLabel(d.id))}</span><button class="text-btn" data-action="book" data-doctor="${d.id}">Reservar con ${d.name.startsWith('Dra.')?'la doctora':d.name.startsWith('Dr.')?'el doctor':d.name.startsWith('Lic. Sebastián')?'el especialista':'la especialista'} ↗</button></div></article>`).join('');
}

document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;if(action==='retry-doctors')void loadDoctors();if(action==='retry-availability')void loadNextAvailability();if(action==='book')startBooking(Number(b.dataset.doctor)||undefined);if(action==='lookup')lookup();if(action==='whatsapp-book')startBooking();if(action==='channel')modal('Canal de demostración',esc(b.dataset.channel)+' · Policlínico Alteviora',`<p class="notice">Este canal es ficticio y forma parte de la presentación del proyecto. No se abrirá una cuenta externa, no se realizará una llamada ni se enviará ningún mensaje.</p><p class="field-help">Para probar una reserva, usa «Reserva tu cita» en esta misma web. La cita quedará guardada únicamente en la demo local.</p>${b.dataset.channel==='WhatsApp'?'<button class="button" data-action="whatsapp-book">Reservar y simular WhatsApp ↗</button>':''}`);if(action==='service')startBooking(b.dataset.service.includes('nutricional')?doctors.find(x=>x.specialty==='Nutrición')?.id:undefined,b.dataset.service);if(action==='privacy')modal('Privacidad de esta demo','Usa únicamente datos ficticios.',`<p class="notice">Las reservas y los datos introducidos se guardan en una base SQLite de este equipo. El panel interno permite consultarlos y gestionarlos. No hay envíos de correo, pagos, analítica ni atención médica real.</p><p class="field-help">Las fotografías de personas e instalaciones se generaron con IA y representan esta propuesta ficticia. Todos los profesionales, pacientes y servicios son ficticios. Para eliminar todos los registros de prueba, detén el servidor y elimina la carpeta data; al iniciar se crearán nuevamente los datos de ejemplo. No introduzcas información clínica ni datos personales reales.</p>`);});
function startBooking(id,reason=''){if(!doctors.length){toast('No hay profesionales disponibles.');return;}booking={doctor_id:id||doctors[0].id,date:localDate(),reason};bookingStepOne();}
function bookingStepOne(){selected=booking.time||'';modal('Reserva un momento para ti','Elige al profesional y encuentra tu horario.',`<div class="steps"><span class="step active"></span><span class="step"></span><span class="step"></span></div><form id="slot-form"><div class="field"><label for="specialty">Especialidad</label><select id="specialty">${[...new Set(doctors.map(d=>d.specialty))].map(s=>`<option ${s===doctors.find(d=>d.id===booking.doctor_id).specialty?'selected':''}>${esc(s)}</option>`).join('')}</select></div><div class="field"><label for="doctor">Profesional</label><select id="doctor" name="doctor_id"></select></div>${dateInput(booking.date)}<label>Horarios disponibles <span class="muted">· hora de Lima</span></label><div id="slots" class="slot-grid"></div><p class="notice">Demo local. Usa datos ficticios. Atención de lunes a viernes, de 9:00 a 17:00, salvo disponibilidad especial.</p>${errorBox}<div class="modal-actions"><span class="field-help">Paso 1 de 3</span><button class="button" type="submit">Continuar <span>→</span></button></div></form>`);
const populate=()=>{const docs=doctors.filter(d=>d.specialty===$('#specialty').value);$('#doctor').innerHTML=docs.map(d=>`<option value="${d.id}" ${d.id===booking.doctor_id?'selected':''}>${esc(d.name)} · ${money(d.price)}</option>`).join('');};populate();$('#specialty').onchange=()=>{populate();selected='';loadSlots();};$('#doctor').onchange=()=>{selected='';loadSlots();};$('#f-date').onchange=()=>{selected='';loadSlots();};loadSlots();$('#slot-form').onsubmit=e=>{e.preventDefault();if(!selected)return formError(new Error('Selecciona un horario disponible.'));booking={...booking,...readForm(e.target),doctor_id:Number($('#doctor').value),time:selected};bookingStepTwo();};}
async function loadSlots(id,date){
  const ticket=++slotRequest,el=$('#slots');
  const doctorId=Number(id||$('#doctor')?.value),chosenDate=date||$('#f-date').value;
  el.innerHTML='<span class="loading">Buscando horarios…</span>';
  try{
    const list=await api(`slots?doctor=${doctorId}&date=${chosenDate}`);
    if(ticket!==slotRequest||!el.isConnected)return;
    if(list.length){
      el.innerHTML=list.map(t=>`<button type="button" class="slot ${selected===t?'selected':''}" data-time="${t}">${t}</button>`).join('');
      el.querySelectorAll('button').forEach(b=>b.onclick=()=>{selected=b.dataset.time;el.querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x===b));});
    }else{
      el.innerHTML=`<div class="notice no-slots"><strong>No hay cupos para esta fecha.</strong><p>Puedes elegir otro día${$('#doctor')?' o profesional':''}. Los datos que ya completaste se conservarán.</p><div><button type="button" class="text-btn" id="another-date">Cambiar fecha</button>${$('#doctor')?'<button type="button" class="text-btn" id="another-doctor">Cambiar profesional</button>':''}</div></div>`;
      $('#another-date').onclick=()=>$('#f-date').focus();
      if($('#another-doctor'))$('#another-doctor').onclick=()=>$('#doctor').focus();
    }
  }catch(e){
    if(ticket!==slotRequest||!el.isConnected)return;
    el.innerHTML=`<div class="error no-slots">${esc(e.message)} <button type="button" class="text-btn" id="retry-slots">Reintentar consulta</button></div>`;
    $('#retry-slots').onclick=()=>loadSlots(doctorId,chosenDate);
  }
}
function bookingSummary(b){const d=doctors.find(x=>x.id===Number(b.doctor_id));return `<div class="summary-box"><p><strong>${esc(d?.specialty||b.specialty)}</strong> · ${money(d?.price||0)}</p><p>${esc(d?.name||b.doctor)}</p><p>${dateLabel(b.date)} · <strong>${esc(b.time)} h</strong></p></div>`;}
function bookingStepTwo(){modal('Queremos conocerte','Completa los datos de la persona que asistirá.',`<div class="steps"><span class="step active"></span><span class="step active"></span><span class="step"></span></div>${bookingSummary(booking)}<form id="patient-form">${field('Nombres y apellidos','name',booking.name||'','text','required minlength="3" maxlength="120" autocomplete="name"')}<div class="field-row">${field('DNI','document',booking.document||'','text','required pattern="[0-9]{8}" inputmode="numeric" maxlength="8"')}${field('Celular','phone',booking.phone||'','tel','required pattern="[0-9]{9}" maxlength="9" autocomplete="tel"')}</div>${field('Correo electrónico','email',booking.email||'','email','required autocomplete="email"')}<div class="field"><label for="reason">Motivo de consulta (opcional)</label><textarea id="reason" name="reason" maxlength="500" placeholder="Por ejemplo: consulta de control. No incluyas datos clínicos sensibles.">${esc(booking.reason||'')}</textarea></div><label class="checkbox-label"><input type="checkbox" name="consent" required ${booking.consent?'checked':''}><span>Acepto guardar estos datos ficticios en la demo local para gestionar mi reserva. Entiendo que no se realiza una atención ni un envío real.</span></label>${errorBox}<div class="modal-actions"><button type="button" class="text-btn" id="back">← Volver</button><button class="button" type="submit">Revisar reserva →</button></div></form>`);$('#back').onclick=()=>{booking={...booking,...readForm($('#patient-form'))};bookingStepOne();};$('#patient-form').onsubmit=e=>{e.preventDefault();booking={...booking,...readForm(e.target),consent:true};bookingStepThree();};}
function bookingStepThree(){modal('Todo listo para reservar','Revisa los datos antes de confirmar.',`<div class="steps"><span class="step active"></span><span class="step active"></span><span class="step active"></span></div>${bookingSummary(booking)}<div class="summary-box"><p><strong>${esc(booking.name)}</strong></p><p>DNI ${esc(booking.document)} · ${esc(booking.phone)}</p><p>${esc(booking.email)}</p>${booking.reason?`<p>${esc(booking.reason)}</p>`:''}</div><p class="notice">Tarifa referencial. No se realizará ningún cobro. Guarda el código que aparecerá al confirmar: no enviamos correos en esta demo.</p><form id="confirm-form">${errorBox}<div class="modal-actions"><button type="button" class="text-btn" id="back">← Editar datos</button><button class="button" type="submit">Confirmar reserva <span>✓</span></button></div></form>`);$('#back').onclick=bookingStepTwo;$('#confirm-form').onsubmit=e=>{e.preventDefault();submitGuard(e.target,async()=>{const r=await api('appointments',booking);void loadNextAvailability();modal('Tu cita está reservada','Un paso más cerca de tu bienestar.',`<div class="success"><div class="success-icon">✓</div><p>Guarda tu código de reserva.<br>Lo necesitarás junto a tu correo para gestionar la cita.</p><strong class="reference">${esc(r.reference)}</strong>${bookingSummary(booking)}<p class="notice">Reserva de demostración guardada en este equipo. No se envió ningún correo ni se realizó un pago.</p><button class="button" id="simulate-whatsapp">Simular envío por WhatsApp</button><br><button class="button secondary" id="download">Guardar comprobante ↓</button> <button class="text-btn" id="finish">Listo</button></div>`);$('#finish').onclick=()=>$('#modal').close();$('#simulate-whatsapp').onclick=()=>simulateWhatsapp(r.reference,{...booking});$('#download').onclick=()=>{const text=`POLICLÍNICO ALTEVIORA — COMPROBANTE DEMOSTRATIVO\nCódigo: ${r.reference}\nPaciente: ${booking.name}\nProfesional: ${doctors.find(x=>x.id===booking.doctor_id).name}\nFecha: ${booking.date} ${booking.time} (Lima)\nCorreo: ${booking.email}\nGestiona la cita en http://localhost:3000 → Mis citas.\nSin pago, envío ni atención real.`;const u=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=r.reference+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};});};}
function lookup(){modal('Tus citas, a tu alcance','Consulta, reprograma o cancela tu reserva.',`<form id="lookup-form">${field('Código de reserva','reference','','text','required placeholder="ALT-…" autocomplete="off"')}${field('Correo de la reserva','email','','email','required')}${errorBox}<button class="button" type="submit">Consultar cita ↗</button></form>`);$('#lookup-form').onsubmit=e=>{e.preventDefault();submitGuard(e.target,async()=>showAppointment(await api('lookup',readForm(e.target))));};}
function showAppointment(a){modal('Detalle de tu cita',`${esc(a.reference)} · ${esc(a.status)}`,`${bookingSummary(a)}<p class="field-help">Paciente: ${esc(a.patient)} · ${esc(a.email)}</p>${a.status==='Confirmada'?`<form id="manage-form">${dateInput(a.date)}<label>Elige un nuevo horario</label><div id="slots" class="slot-grid"></div>${errorBox}<div class="modal-actions"><button class="button danger" id="cancel-appointment" type="button">Cancelar cita</button><button class="button" type="submit">Guardar cambio</button></div></form>`:'<p class="notice">Esta cita ya no admite modificaciones. Puedes realizar una nueva reserva desde la web.</p>'}`);if(a.status!=='Confirmada')return;selected='';loadSlots(a.doctor_id,a.date);$('#f-date').onchange=()=>{selected='';loadSlots(a.doctor_id,$('#f-date').value);};$('#manage-form').onsubmit=e=>{e.preventDefault();submitGuard(e.target,async()=>{if(!selected)throw new Error('Selecciona un nuevo horario.');await api('manage',{reference:a.reference,email:a.email,date:$('#f-date').value,time:selected});toast('Cita reprogramada.');showAppointment(await api('lookup',a));});};$('#cancel-appointment').onclick=()=>{modal('¿Cancelar esta cita?','El horario quedará disponible para otra reserva.',`${bookingSummary(a)}<form id="cancel-form">${errorBox}<div class="modal-actions"><button type="button" class="button secondary" id="keep">Conservar cita</button><button type="submit" class="button danger">Sí, cancelar cita</button></div></form>`);$('#keep').onclick=()=>showAppointment(a);$('#cancel-form').onsubmit=e=>{e.preventDefault();submitGuard(e.target,async()=>{await api('manage',{...a,action:'cancel'});toast('Cita cancelada.');showAppointment({...a,status:'Cancelada'});});};};}

function simulateWhatsapp(reference,appointment){
  modal('Vista previa de WhatsApp','Tu cita ya está guardada. Este envío es solo una simulación.',`<div class="summary-box"><p><strong>Policlínico Alteviora</strong></p><p>Código: ${esc(reference)}</p><p>Paciente: ${esc(appointment.name)}</p><p>${dateLabel(appointment.date)} · ${esc(appointment.time)} h</p><p>${esc(doctors.find(d=>d.id===appointment.doctor_id)?.name)}</p></div><p class="notice">No se abrirá WhatsApp ni se contactará con ningún número. No compartas datos reales.</p><button class="button" id="simulate-send">Simular envío por WhatsApp</button>`);
  $('#simulate-send').onclick=()=>modal('Simulación completada','La reserva sigue disponible en Mis citas y en el panel.',`<div class="success"><div class="success-icon">✓</div><p class="notice" role="status"><strong>Envío por WhatsApp simulado</strong><br>No se envió ningún mensaje real.</p><strong class="reference">${esc(reference)}</strong>${bookingSummary(appointment)}<button class="button" id="simulation-finish">Listo</button></div>`);
  $('#modal-content').addEventListener('click',function finish(e){if(e.target.id==='simulation-finish'){$('#modal').close();this.removeEventListener('click',finish);}});
}
