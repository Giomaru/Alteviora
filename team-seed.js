// Transacción por defecto (node:sqlite). En Cloudflare se pasa la del Durable Object.
function sqlTransaction(db) {
  return (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
}

// Migración aditiva: conserva pacientes, citas y las ediciones de perfiles existentes.
export function ensureCompleteTeam(db, transaction = sqlTransaction(db)) {
  if (!db.prepare('PRAGMA table_info(doctors)').all().some(c => c.name === 'photo')) {
    db.exec("ALTER TABLE doctors ADD COLUMN photo TEXT NOT NULL DEFAULT ''");
  }
  const team = [
    ['Dra. Valeria Mendoza', 'Medicina general', 'VM', 'Atención integral y prevención para acompañarte en cada etapa de tu vida.', 80, 'valeria-mendoza'],
    ['Dr. Gabriel Ríos', 'Cardiología', 'GR', 'Evaluación y cuidado de la salud cardiovascular con un enfoque cercano.', 140, 'gabriel-rios'],
    ['Dra. Lucía Salazar', 'Pediatría', 'LS', 'Cuidado atento para el crecimiento y bienestar de los más pequeños.', 110, 'lucia-salazar'],
    ['Dra. Camila Torres', 'Ginecología', 'CT', 'Salud integral de la mujer, con escucha, respeto y confianza.', 120, 'camila-torres'],
    ['Dr. Andrés Vega', 'Dermatología', 'AV', 'Diagnóstico y cuidado de la piel para todas las edades.', 120, 'andres-vega'],
    ['Lic. Elena Paredes', 'Nutrición', 'EP', 'Hábitos sostenibles y orientación nutricional a tu medida.', 90, 'elena-paredes'],
    ['Dr. Mateo Cáceres', 'Medicina general', 'MC', 'Prevención, controles de salud y orientación clara para cuidar de ti y tu familia.', 80, 'mateo-caceres'],
    ['Dra. Isabel Fuentes', 'Cardiología', 'IF', 'Atención cardiovascular y seguimiento cercano de tus factores de riesgo.', 140, 'isabel-fuentes'],
    ['Dr. Diego Navarro', 'Pediatría', 'DN', 'Consulta pediátrica y acompañamiento a las familias durante el crecimiento.', 110, 'diego-navarro'],
    ['Dra. Renata Ponce', 'Ginecología', 'RP', 'Controles preventivos y orientación en salud femenina con un trato respetuoso.', 120, 'renata-ponce'],
    ['Dra. Paula Aguilar', 'Dermatología', 'PA', 'Evaluación de la piel y orientación para su cuidado cotidiano.', 120, 'paula-aguilar'],
    ['Lic. Sebastián León', 'Nutrición', 'SL', 'Educación alimentaria y acompañamiento para construir hábitos saludables.', 90, 'sebastian-leon'],
  ];
  const find = db.prepare('SELECT id FROM doctors WHERE photo=? OR name=? LIMIT 1');
  const insert = db.prepare('INSERT INTO doctors(name,specialty,initials,bio,price,photo) VALUES(?,?,?,?,?,?)');
  const attach = db.prepare("UPDATE doctors SET photo=? WHERE id=? AND photo=''");
  transaction(() => {
    for (const person of team) {
      const existing = find.get(person[5], person[0]);
      if (existing) attach.run(person[5], existing.id);
      else insert.run(...person);
    }
  });
}

export { sqlTransaction };
