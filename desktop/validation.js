export function validateMedia(type, bytes) {
  if (!['sticker', 'audio'].includes(type)) throw new Error('Tipo inválido.');
  if (bytes.length > 20 * 1024 * 1024) throw new Error('Archivo demasiado grande (máximo 20 MB).');
  const valid = type === 'sticker'
    ? bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
    : bytes.length >= 4 && bytes.toString('ascii', 0, 4) === 'OggS';
  if (!valid) throw new Error('Formato de archivo inválido.');
}

export function normalizePhone(value = '') {
  if (typeof value !== 'string') throw new Error('Número inválido.');
  const phone = value.replace(/\D/g, '');
  if (value.trim() && !/^\d{7,15}$/.test(phone)) throw new Error('Ingresa el número con código de país.');
  return phone;
}
