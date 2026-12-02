import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {sanitizeDni,isValidDni,pasteDni} from '../public/validation.js';
import {ensureCompleteTeam} from '../team-seed.js';

test('DNI: letras, longitud, pegado y ceros iniciales',()=>{
  assert.equal(sanitizeDni('abc0123def4567'),'01234567');
  assert.equal(sanitizeDni('1234567890'),'12345678');
  assert.equal(sanitizeDni('ABC'),'');
  assert.equal(pasteDni('','DNI: 0012 3456',0,0),'00123456');
  assert.equal(pasteDni('12345678','00ab',0,2),'00345678');
  assert.equal(isValidDni('00123456'),true);
  for(const invalid of ['1234abcd','1234567','123456789',' 12345678',12345678,''])assert.equal(isValidDni(invalid),false);
});

test('Migración de equipo idempotente: dos por especialidad, sin sobrescribir perfiles',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE doctors(id INTEGER PRIMARY KEY,name TEXT NOT NULL,specialty TEXT NOT NULL,initials TEXT NOT NULL,bio TEXT NOT NULL,price INTEGER NOT NULL,active INTEGER DEFAULT 1)');
  db.prepare('INSERT INTO doctors(name,specialty,initials,bio,price) VALUES(?,?,?,?,?)').run('Dra. Valeria Mendoza','Medicina general','VM','Perfil editado, conservar',85);
  ensureCompleteTeam(db);ensureCompleteTeam(db);
  assert.equal(db.prepare('SELECT count(*) n FROM doctors').get().n,12);
  const groups=db.prepare('SELECT specialty,count(*) n FROM doctors GROUP BY specialty').all();
  assert.equal(groups.length,6);for(const g of groups)assert.equal(g.n,2);
  const original=db.prepare('SELECT * FROM doctors WHERE id=1').get();
  assert.equal(original.bio,'Perfil editado, conservar');assert.equal(original.price,85);assert.equal(original.photo,'valeria-mendoza');
  assert.equal(db.prepare("SELECT count(*) n FROM doctors WHERE photo='' ").get().n,0);
  db.close();
});
