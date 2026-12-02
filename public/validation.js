// Mantener como texto: un DNI puede comenzar con cero.
export const sanitizeDni = value => String(value ?? '').replace(/[^0-9]/g, '').slice(0, 8);
export const isValidDni = value => typeof value === 'string' && /^[0-9]{8}$/.test(value);
export const pasteDni = (current, pasted, start, end) =>
  sanitizeDni(current.slice(0, start) + pasted + current.slice(end));
