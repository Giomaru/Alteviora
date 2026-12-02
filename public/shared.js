import {sanitizeDni, pasteDni} from './validation.js';
export const $=(s,r=document)=>r.querySelector(s);
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function api(path,body){const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const d=await r.json();if(!r.ok)throw new Error(d.error||'Ocurrió un error.');return d;}
export const localDate=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const dateLabel=d=>new Intl.DateTimeFormat('es-PE',{dateStyle:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
export const money=p=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN',maximumFractionDigits:0}).format(p);
export function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),4000);}
export function modal(title,subtitle,content){$('#modal').setAttribute('aria-labelledby','modal-title');$('#modal-content').innerHTML=`<div class="modal-head"><div><span class="eyebrow">POLICLÍNICO ALTEVIORA</span><h2 id="modal-title">${title}</h2>${subtitle?`<p>${subtitle}</p>`:''}</div><button class="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body">${content}</div>`;$('#modal .close-modal').onclick=()=>$('#modal').close();if(!$('#modal').open)$('#modal').showModal();}
export const errorBox='<div class="error" id="form-error" role="alert"></div>';
export function formError(e){$('#form-error').textContent=e.message;}
export async function submitGuard(form,fn){const b=form.querySelector('[type=submit]');b.disabled=true;try{await fn();}catch(e){formError(e);}finally{if(b.isConnected)b.disabled=false;}}
export const field=(label,name,value='',type='text',attrs='')=>`<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${name==='document'?'data-dni inputmode="numeric" aria-describedby="dni-help"':''} ${attrs}>${name==='document'?'<p class="field-help" id="dni-help">Exactamente 8 dígitos, sin letras. Se conservan los ceros iniciales.</p>':''}</div>`;
export const readForm=f=>Object.fromEntries(new FormData(f));
export function dateInput(value=localDate(),name='date'){return field('Fecha',name,value,'date',`required min="${localDate()}" max="${new Date(Date.now()+90*86400000).toISOString().slice(0,10)}"`);}

document.addEventListener('input', event => {
  const input = event.target;
  if (!input.matches('input[data-dni]')) return;
  const cursor = sanitizeDni(input.value.slice(0, input.selectionStart ?? input.value.length)).length;
  input.value = sanitizeDni(input.value);
  input.setSelectionRange(cursor, cursor);
  input.setCustomValidity(input.value.length === 8 ? '' : 'Ingresa un DNI de exactamente 8 dígitos.');
});
document.addEventListener('paste', event => {
  const input = event.target;
  if (!input.matches('input[data-dni]') || input.readOnly) return;
  event.preventDefault();
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  const pasted = event.clipboardData.getData('text');
  input.value = pasteDni(input.value, pasted, start, end);
  const cursor = Math.min(8, start + sanitizeDni(pasted).length);
  input.setSelectionRange(cursor, cursor);
  input.dispatchEvent(new Event('input', {bubbles:true}));
});
document.addEventListener('invalid', event => {
  if (event.target.matches('input[data-dni]')) event.target.setCustomValidity('Ingresa un DNI de exactamente 8 dígitos.');
}, true);
