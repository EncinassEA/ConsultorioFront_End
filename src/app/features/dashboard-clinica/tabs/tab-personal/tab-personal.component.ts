import { Component, Input, Output, EventEmitter, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '../../../../core/config/api.config';
import {
  evaluarPassword,
  esPasswordSegura,
  esCorreoValido,
  soloNumerosKeydown,
  limpiarSoloDigitos,
  extraerMensajeError
} from '../../../../core/utils/validaciones';

@Component({
  selector: 'app-tab-personal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tab-personal.component.html',
  styleUrls: ['./tab-personal.component.scss']
})
export class TabPersonalComponent {
  @Input() listaPersonal: any[] = [];
  @Input() paletaColoresAgenda: string[] = [];
  @Input() isOffline: boolean = false;
  @Output() datosActualizados = new EventEmitter<void>();

  private apiUsuarios = `${API_BASE_URL}/Usuarios`;
  private apiVerificacion = `${API_BASE_URL}/Verificacion`;

  vistaPersonal: 'tarjetas' | 'lista' = 'tarjetas';
  mostrarModalPersonal: boolean = false;
  personalEditando: any = this.obtenerPersonalVacio();

  verPasswordPersonal: boolean = false;
  pasoVerificacionPersonal: boolean = false;
  codigoPersonal: string = '';
  enviandoCodigo: boolean = false;
  guardandoPersonal: boolean = false;

  evaluarPassword = evaluarPassword;
  soloNumeros = soloNumerosKeydown;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  obtenerPersonalVacio() {
    const coloresEnUso = new Set(
      (this.listaPersonal || [])
        .filter(u => u.estado !== 'Suspendido')
        .map(u => (u.colorAgenda || '').toLowerCase())
    );
    const colorDisponible = this.paletaColoresAgenda?.length
      ? (this.paletaColoresAgenda.find(c => !coloresEnUso.has(c.toLowerCase())) || '')
      : '#2563eb';

    return {
      id: 0,
      nombre: '',
      correo: '',
      password: '',
      rol: 'Doctor',
      estado: 'Activo',
      colorAgenda: colorDisponible,
      telefono: '',
      estudios: 'Médico Cirujano',
      universidadEgreso: '',
      cedulaProfesional: '',
      cedulaEspecialidad: '',
      tarifaConsulta: 800
    };
  }

  abrirModalNuevoPersonal() {
    this.personalEditando = this.obtenerPersonalVacio();
    this.verPasswordPersonal = false;
    this.pasoVerificacionPersonal = false;
    this.codigoPersonal = '';
    this.mostrarModalPersonal = true;
  }

  abrirModalEditarPersonal(user: any) {
    this.personalEditando = {
      id: user.id,
      nombre: user.nombre || '',
      correo: user.correo || '',
      password: '',
      rol: user.rol || 'Doctor',
      estado: user.estado || 'Activo',
      colorAgenda: user.colorAgenda || this.paletaColoresAgenda[0] || '#2563eb',
      telefono: limpiarSoloDigitos(user.telefono, 10),
      estudios: user.estudios || '',
      universidadEgreso: user.universidadEgreso || '',
      cedulaProfesional: user.cedulaProfesional || '',
      cedulaEspecialidad: user.cedulaEspecialidad || '',
      tarifaConsulta: user.tarifaConsulta ?? 800
    };
    this.verPasswordPersonal = false;
    this.pasoVerificacionPersonal = false;
    this.codigoPersonal = '';
    this.mostrarModalPersonal = true;
  }

  cerrarModalPersonal() {
    this.mostrarModalPersonal = false;
    this.pasoVerificacionPersonal = false;
    this.codigoPersonal = '';
  }

  limpiarTelefono(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = limpiarSoloDigitos(input.value, 10);
    input.value = limpio;
    this.personalEditando.telefono = limpio;
  }

  limpiarOtp(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = limpiarSoloDigitos(input.value, 6);
    input.value = limpio;
    this.codigoPersonal = limpio;
  }

  colorUsadoPorOtro(color: string): string | null {
    if (!color) return null;
    const otro = (this.listaPersonal || []).find(
      u =>
        u.id !== this.personalEditando.id &&
        u.estado !== 'Suspendido' &&
        (u.colorAgenda || '').toLowerCase() === color.toLowerCase()
    );
    return otro ? otro.nombre : null;
  }

  guardarPersonal() {
    if (this.isOffline || !navigator.onLine) {
      Swal.fire('Sin conexión', 'Conéctate a internet para gestionar personal.', 'info');
      return;
    }

    const esEdicion = !!(this.personalEditando.id && this.personalEditando.id > 0);
    const nombre = (this.personalEditando.nombre || '').trim();
    const correo = (this.personalEditando.correo || '').trim().toLowerCase();
    const telefono = limpiarSoloDigitos(this.personalEditando.telefono, 10);
    const password = this.personalEditando.password || '';

    if (!nombre) {
      Swal.fire('Campo requerido', 'Ingresa el nombre completo.', 'warning');
      return;
    }

    if (!esCorreoValido(correo)) {
      Swal.fire('Correo inválido', 'Ingresa un correo electrónico válido.', 'warning');
      return;
    }

    if (telefono.length !== 10) {
      Swal.fire('Teléfono obligatorio', 'El teléfono debe tener exactamente 10 dígitos numéricos.', 'warning');
      return;
    }

    if (!esEdicion && !esPasswordSegura(password)) {
      Swal.fire(
        'Contraseña poco segura',
        'Debe tener mínimo 8 caracteres e incluir al menos: 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial.',
        'warning'
      );
      return;
    }

    if (esEdicion && password.trim().length > 0 && !esPasswordSegura(password)) {
      Swal.fire(
        'Contraseña poco segura',
        'La nueva contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial.',
        'warning'
      );
      return;
    }

    if (!this.personalEditando.colorAgenda) {
      Swal.fire('Color requerido', 'Selecciona un color disponible para la agenda.', 'warning');
      return;
    }

    const duenoColor = this.colorUsadoPorOtro(this.personalEditando.colorAgenda);
    if (duenoColor) {
      Swal.fire('Color en uso', `Este color ya está asignado a ${duenoColor}. Elige otro disponible.`, 'warning');
      return;
    }

    // EDICIÓN DIRECTA
    if (esEdicion) {
      this.guardandoPersonal = true;
      this.cdr.detectChanges();

      const payloadActualizar = {
        id: this.personalEditando.id,
        nombre,
        correo,
        rol: this.personalEditando.rol,
        estado: this.personalEditando.estado || 'Activo',
        colorAgenda: this.personalEditando.colorAgenda || '#2563eb',
        password: password.trim() || null,
        telefono,
        estudios: this.personalEditando.estudios?.trim() || null,
        universidadEgreso: this.personalEditando.universidadEgreso?.trim() || null,
        cedulaProfesional: this.personalEditando.cedulaProfesional?.trim() || null,
        cedulaEspecialidad: this.personalEditando.cedulaEspecialidad?.trim() || null,
        tarifaConsulta: this.personalEditando.tarifaConsulta ? Number(this.personalEditando.tarifaConsulta) : null
      };

      this.http.put(`${this.apiUsuarios}/${this.personalEditando.id}`, payloadActualizar).subscribe({
        next: () => {
          this.guardandoPersonal = false;
          this.cerrarModalPersonal();
          Swal.fire({ title: 'Personal Actualizado', icon: 'success', timer: 1500, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => {
          this.guardandoPersonal = false;
          this.cdr.detectChanges();
          Swal.fire('Error', extraerMensajeError(err, 'No se pudo actualizar el usuario.'), 'error');
        }
      });
      return;
    }

    // NUEVO REGISTRO — PASO 1: ENVIAR CÓDIGO OTP POR BREVO
    this.enviandoCodigo = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiVerificacion}/enviar-codigo`, { correo, nombre }).subscribe({
      next: (res) => {
        this.enviandoCodigo = false;
        this.pasoVerificacionPersonal = true;
        this.codigoPersonal = '';
        this.cdr.detectChanges();
        Swal.fire({
          title: 'Código enviado',
          text: res?.mensaje || `Se envió un código de 6 dígitos a ${correo}.`,
          icon: 'info',
          timer: 2200,
          showConfirmButton: false
        });
      },
      error: (err) => {
        this.enviandoCodigo = false;
        this.cdr.detectChanges();
        Swal.fire('No se pudo enviar el código', extraerMensajeError(err, 'Verifica el correo electrónico.'), 'error');
      }
    });
  }

  // NUEVO REGISTRO — PASO 2: VALIDAR CÓDIGO OTP Y CREAR PERFIL
  confirmarCodigoYCrearPersonal() {
    const correo = (this.personalEditando.correo || '').trim().toLowerCase();
    const codigo = (this.codigoPersonal || '').trim();

    if (codigo.length !== 6) {
      Swal.fire('Código incompleto', 'Ingresa los 6 dígitos enviados al correo.', 'warning');
      return;
    }

    this.guardandoPersonal = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiVerificacion}/validar-codigo`, { correo, codigo }).subscribe({
      next: () => {
        const payloadNuevo = {
          nombre: this.personalEditando.nombre.trim(),
          correo,
          passwordHash: this.personalEditando.password,
          rol: this.personalEditando.rol,
          estado: 'Activo',
          colorAgenda: this.personalEditando.colorAgenda || '#2563eb',
          telefono: limpiarSoloDigitos(this.personalEditando.telefono, 10),
          estudios: this.personalEditando.estudios?.trim() || null,
          universidadEgreso: this.personalEditando.universidadEgreso?.trim() || null,
          cedulaProfesional: this.personalEditando.cedulaProfesional?.trim() || null,
          cedulaEspecialidad: this.personalEditando.cedulaEspecialidad?.trim() || null,
          tarifaConsulta: this.personalEditando.tarifaConsulta ? Number(this.personalEditando.tarifaConsulta) : null
        };

        this.http.post(this.apiUsuarios, payloadNuevo).subscribe({
          next: () => {
            this.guardandoPersonal = false;
            this.cerrarModalPersonal();
            Swal.fire({
              title: '¡Correo verificado y personal registrado!',
              text: 'El perfil ya tiene acceso activo a la clínica.',
              icon: 'success',
              timer: 1800,
              showConfirmButton: false
            });
            this.datosActualizados.emit();
          },
          error: (err) => {
            this.guardandoPersonal = false;
            this.cdr.detectChanges();
            Swal.fire('Error', extraerMensajeError(err, 'No se pudo registrar el usuario.'), 'error');
          }
        });
      },
      error: (err) => {
        this.guardandoPersonal = false;
        this.cdr.detectChanges();
        Swal.fire('Código inválido', extraerMensajeError(err, 'El código es incorrecto o ya expiró.'), 'error');
      }
    });
  }

  suspenderPersonal(user: any) {
    Swal.fire({
      title: `¿Suspender a ${user.nombre}?`,
      text: 'No podrá iniciar sesión hasta que sea reactivado.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, suspender',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (r.isConfirmed) {
        this.http.put<any>(`${this.apiUsuarios}/${user.id}/suspender`, {}).subscribe({
          next: (res) => {
            Swal.fire({ title: 'Suspendido', text: res?.mensaje || 'Acceso suspendido.', icon: 'success', timer: 1500, showConfirmButton: false });
            this.datosActualizados.emit();
          },
          error: (err) => Swal.fire('Error', extraerMensajeError(err, 'No se pudo suspender el acceso.'), 'error')
        });
      }
    });
  }

  activarPersonal(user: any) {
    this.http.put<any>(`${this.apiUsuarios}/${user.id}/activar`, {}).subscribe({
      next: (res) => {
        Swal.fire({ title: 'Reactivado', text: res?.mensaje || 'Acceso reactivado.', icon: 'success', timer: 1500, showConfirmButton: false });
        this.datosActualizados.emit();
      },
      error: (err) => Swal.fire('Error', extraerMensajeError(err, 'No se pudo reactivar al usuario.'), 'error')
    });
  }

  eliminarPersonal(user: any) {
    if (this.isOffline || !navigator.onLine) {
      Swal.fire('Sin conexión', 'Conéctate a internet para eliminar personal.', 'info');
      return;
    }

    Swal.fire({
      title: `¿Eliminar a ${user.nombre}?`,
      text: 'Esta acción eliminará al usuario permanentemente.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (r.isConfirmed) {
        this.http.delete(`${this.apiUsuarios}/${user.id}`).subscribe({
          next: () => {
            Swal.fire({ title: 'Usuario eliminado', icon: 'success', timer: 1300, showConfirmButton: false });
            this.datosActualizados.emit();
          },
          error: (err) => {
            Swal.fire('No se pudo eliminar', extraerMensajeError(err, 'Ocurrió un error al eliminar el usuario.'), 'warning');
          }
        });
      }
    });
  }
}