import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '../../../../core/config/api.config';
import {
  esCurpValida,
  soloNumerosKeydown,
  limpiarSoloDigitos,
  extraerMensajeError
} from '../../../../core/utils/validaciones';

@Component({
  selector: 'app-tab-pacientes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tab-pacientes.component.html',
  styleUrls: ['./tab-pacientes.component.scss']
})
export class TabPacientesComponent implements OnChanges {
  @Input() directorioPacientes: any[] = [];
  @Input() puedeConsultar: boolean = false;
  @Input() puedeEliminar: boolean = false;
  @Input() isOffline: boolean = false;
  @Input() abrirNuevoAlEntrar: boolean = false;

  @Output() modalNuevoConsumido = new EventEmitter<void>();
  @Output() datosActualizados = new EventEmitter<void>();
  @Output() verExpediente = new EventEmitter<any>();
  @Output() iniciarConsulta = new EventEmitter<any>();

  private apiPacientes = `${API_BASE_URL}/Pacientes`;

  vista: 'tarjetas' | 'lista' = 'tarjetas';
  terminoBusqueda: string = '';
  mostrarModal: boolean = false;
  guardando: boolean = false;
  pacienteEditando: any = this.obtenerVacio();

  soloNumeros = soloNumerosKeydown;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['abrirNuevoAlEntrar'] && this.abrirNuevoAlEntrar) {
      this.abrirModalNuevo();
      this.modalNuevoConsumido.emit();
    }
  }

  obtenerVacio() {
    return {
      id: 0,
      fotoUrl: '',
      nombre: '',
      apellidos: '',
      curp: '',
      sexo: 'Masculino',
      fechaNacimiento: '',
      direccion: '',
      telefono: '',
      contactoEmergencia: '',
      antecedentesHeredoFamiliares: '',
      antecedentesPatologicos: '',
      alergias: 'Ninguna',
      antecedentesNoPatologicos: '',
      fechaRegistro: ''
    };
  }

  get pacientesFiltrados(): any[] {
    const t = this.terminoBusqueda.trim().toLowerCase();
    const base = this.directorioPacientes || [];
    if (!t) return base;
    return base.filter(p =>
      (p.nombreCompleto || '').toLowerCase().includes(t) ||
      (p.curp || '').toLowerCase().includes(t) ||
      (p.telefono || '').includes(t)
    );
  }

  abrirModalNuevo() {
    this.pacienteEditando = this.obtenerVacio();
    this.mostrarModal = true;
  }

  abrirModalEditar(paciente: any) {
    this.pacienteEditando = {
      ...paciente,
      telefono: limpiarSoloDigitos(paciente.telefono, 10)
    };
    this.mostrarModal = true;
  }

  limpiarTelefono(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = limpiarSoloDigitos(input.value, 10);
    input.value = limpio;
    this.pacienteEditando.telefono = limpio;
  }

  private construirFechaISO(fechaYMD: string): string | null {
    if (!fechaYMD) return null;
    const limpia = fechaYMD.substring(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(limpia) ? `${limpia}T12:00:00.000Z` : null;
  }

  guardarPaciente() {
    if (this.isOffline || !navigator.onLine) {
      Swal.fire('Sin conexión', 'Conéctate a internet para registrar o editar pacientes.', 'info');
      return;
    }

    const nombre = (this.pacienteEditando.nombre || '').trim();
    const apellidos = (this.pacienteEditando.apellidos || '').trim();
    const curp = (this.pacienteEditando.curp || '').trim().toUpperCase();
    const telefono = limpiarSoloDigitos(this.pacienteEditando.telefono, 10);

    if (!nombre || !apellidos) {
      Swal.fire('Campos Obligatorios', 'Nombre y Apellidos son requeridos.', 'warning');
      return;
    }

    if (!esCurpValida(curp)) {
      Swal.fire('CURP Inválida', 'La CURP debe tener exactamente 18 caracteres con formato oficial.', 'warning');
      return;
    }

    if (telefono.length !== 10) {
      Swal.fire('Teléfono Obligatorio', 'Ingresa un teléfono válido de exactamente 10 dígitos.', 'warning');
      return;
    }

    this.guardando = true;
    this.cdr.detectChanges();

    const payload: any = {
      id: this.pacienteEditando.id || 0,
      fotoUrl: this.pacienteEditando.fotoUrl || null,
      nombre,
      apellidos,
      curp,
      sexo: this.pacienteEditando.sexo || 'No especificado',
      fechaNacimiento: this.construirFechaISO(this.pacienteEditando.fechaNacimiento),
      direccion: this.pacienteEditando.direccion?.trim() || null,
      telefono,
      contactoEmergencia: this.pacienteEditando.contactoEmergencia?.trim() || null,
      antecedentesHeredoFamiliares: this.pacienteEditando.antecedentesHeredoFamiliares?.trim() || 'Negados',
      antecedentesPatologicos: this.pacienteEditando.antecedentesPatologicos?.trim() || 'Negados',
      alergias: this.pacienteEditando.alergias?.trim() || 'Ninguna',
      antecedentesNoPatologicos: this.pacienteEditando.antecedentesNoPatologicos?.trim() || 'Negados'
    };

    if (this.pacienteEditando.id && this.pacienteEditando.id > 0) {
      if (this.pacienteEditando.fechaRegistro) {
        payload.fechaRegistro = this.pacienteEditando.fechaRegistro;
      }
      this.http.put(`${this.apiPacientes}/${this.pacienteEditando.id}`, payload).subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarModal = false;
          Swal.fire({ title: 'Expediente Actualizado', icon: 'success', timer: 1400, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => {
          this.guardando = false;
          this.cdr.detectChanges();
          Swal.fire('Error', extraerMensajeError(err, 'No se pudo actualizar el paciente.'), 'error');
        }
      });
    } else {
      delete payload.id;
      this.http.post(this.apiPacientes, payload).subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarModal = false;
          Swal.fire({ title: 'Paciente Registrado', icon: 'success', timer: 1400, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => {
          this.guardando = false;
          this.cdr.detectChanges();
          Swal.fire('Error', extraerMensajeError(err, 'Verifica que los campos obligatorios estén correctos.'), 'error');
        }
      });
    }
  }

  borrarPaciente(id: number) {
    if (!this.puedeEliminar) return;
    if (this.isOffline || !navigator.onLine) {
      Swal.fire('Sin conexión', 'Conéctate a internet para eliminar expedientes.', 'info');
      return;
    }

    Swal.fire({
      title: '¿Eliminar expediente?',
      text: 'Esta acción borrará al paciente del directorio.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.http.delete(`${this.apiPacientes}/${id}`).subscribe({
        next: () => {
          Swal.fire({ title: 'Eliminado', icon: 'success', timer: 1000, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => Swal.fire('No permitido', extraerMensajeError(err, 'El paciente tiene citas o notas médicas asociadas.'), 'error')
      });
    });
  }
}