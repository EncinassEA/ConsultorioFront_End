export interface ReglasPassword {
  minLength: boolean;
  mayuscula: boolean;
  minuscula: boolean;
  numero: boolean;
  especial: boolean;
}

export function evaluarPassword(pwd: string | null | undefined): ReglasPassword {
  const valor = pwd || '';
  return {
    minLength: valor.length >= 8,
    mayuscula: /[A-ZÁÉÍÓÚÑ]/.test(valor),
    minuscula: /[a-záéíóúñ]/.test(valor),
    numero: /\d/.test(valor),
    especial: /[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9\s]/.test(valor)
  };
}

export function esPasswordSegura(pwd: string | null | undefined): boolean {
  const r = evaluarPassword(pwd);
  return r.minLength && r.mayuscula && r.minuscula && r.numero && r.especial;
}

export function esCorreoValido(correo: string | null | undefined): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((correo || '').trim());
}

export function esCurpValida(curp: string | null | undefined): boolean {
  return /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test((curp || '').trim().toUpperCase());
}

export function soloNumerosKeydown(event: KeyboardEvent): void {
  const permitidas = ['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (permitidas.includes(event.key) || event.ctrlKey || event.metaKey) return;
  if (!/^\d$/.test(event.key)) {
    event.preventDefault();
  }
}

export function limpiarSoloDigitos(valor: string | null | undefined, maxLen: number): string {
  return (valor || '').replace(/\D/g, '').slice(0, maxLen);
}

export function extraerMensajeError(err: any, mensajePorDefecto: string): string {
  if (!err) return mensajePorDefecto;
  if (typeof err.error === 'string' && err.error.trim().length > 0) {
    return err.error.replace(/^"|"$/g, '');
  }
  if (err.error?.errors) {
    return Object.values(err.error.errors).flat().join(' | ');
  }
  if (err.error?.mensaje) return err.error.mensaje;
  if (err.error?.title) return err.error.title;
  return mensajePorDefecto;
}