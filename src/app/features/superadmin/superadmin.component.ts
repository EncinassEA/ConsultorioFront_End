import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '../../core/config/api.config';

@Component({
  selector: 'app-superadmin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './superadmin.component.html',
  styleUrls: ['./superadmin.component.scss']
})
export class SuperadminComponent implements OnInit {
  private apiBase = API_BASE_URL + '/SuperAdmin';

  nombreAdmin: string = 'Administrador General';
  cargando: boolean = true;
  procesandoId: number | null = null;

  resumen = {
    totalClinicas: 0,
    clinicasActivas: 0,
    clinicasSuspendidas: 0,
    ingresosMensualesActivos: 0,
    ingresosMensualesPotenciales: 0,
    desglosePlanes: {
      basico: 0,
      profesional: 0,
      empresarial: 0
    },
    totalPacientes: 0,
    totalEspecialistas: 0,
    totalCitas: 0,
    totalConsultas: 0
  };

  clinicas: any[] = [];
  busqueda: string = '';
  filtroEstado: 'Todas' | 'Activa' | 'Suspendida' = 'Todas';
  filtroPlan: string = 'Todos';

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (!this.verificarAccesoSuperAdmin()) {
      return;
    }
    this.cargarTodo();
  }

  private decodificarJwt(token: string): any {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch {
      return {};
    }
  }

  private verificarAccesoSuperAdmin(): boolean {
    const token = localStorage.getItem('token_medical_staff');
    if (!token) {
      this.router.navigate(['/']);
      return false;
    }

    const payload = this.decodificarJwt(token);
    const rol = (
      payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ||
      payload['role'] ||
      localStorage.getItem('rol_usuario') ||
      ''
    ).toLowerCase();

    if (rol !== 'superadmin') {
      Swal.fire('Acceso restringido', 'Esta sección es exclusiva para el Administrador General.', 'error');
      this.router.navigate(['/']);
      return false;
    }

    this.nombreAdmin =
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
      payload['name'] ||
      localStorage.getItem('nombre_usuario') ||
      'Administrador General';

    return true;
  }

  get clinicasFiltradas(): any[] {
    const q = this.busqueda.trim().toLowerCase();
    return this.clinicas.filter(c => {
      const coincideTexto =
        !q ||
        (c.nombre || '').toLowerCase().includes(q) ||
        (c.rfc || '').toLowerCase().includes(q) ||
        (c.adminNombre || '').toLowerCase().includes(q) ||
        (c.adminCorreo || '').toLowerCase().includes(q) ||
        (c.direccion || '').toLowerCase().includes(q);

      const estadoActual = c.estado === 'Suspendida' ? 'Suspendida' : 'Activa';
      const coincideEstado = this.filtroEstado === 'Todas' || estadoActual === this.filtroEstado;

      const coincidePlan =
        this.filtroPlan === 'Todos' ||
        (c.plan || 'Basico').toLowerCase() === this.filtroPlan.toLowerCase();

      return coincideTexto && coincideEstado && coincidePlan;
    });
  }

  esUrlImagen(valor: string | null | undefined): boolean {
    if (!valor) return false;
    return valor.startsWith('http://') || valor.startsWith('https://') || valor.startsWith('data:image/');
  }

  private extraerError(err: any, defecto: string): string {
    if (typeof err?.error === 'string' && err.error.trim().length > 0) {
      return err.error.replace(/^"|"$/g, '');
    }
    if (err?.error?.mensaje) return err.error.mensaje;
    return err?.error?.title || defecto;
  }

  cargarTodo(): void {
    this.cargando = true;
    this.cdr.detectChanges();

    this.http.get<any>(`${this.apiBase}/resumen`).subscribe({
      next: (res) => {
        if (res) {
          this.resumen = {
            totalClinicas: res.totalClinicas ?? 0,
            clinicasActivas: res.clinicasActivas ?? 0,
            clinicasSuspendidas: res.clinicasSuspendidas ?? 0,
            ingresosMensualesActivos: res.ingresosMensualesActivos ?? 0,
            ingresosMensualesPotenciales: res.ingresosMensualesPotenciales ?? 0,
            desglosePlanes: {
              basico: res.desglosePlanes?.basico ?? 0,
              profesional: res.desglosePlanes?.profesional ?? 0,
              empresarial: res.desglosePlanes?.empresarial ?? 0
            },
            totalPacientes: res.totalPacientes ?? 0,
            totalEspecialistas: res.totalEspecialistas ?? 0,
            totalCitas: res.totalCitas ?? 0,
            totalConsultas: res.totalConsultas ?? 0
          };
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        if (err?.status === 401 || err?.status === 403) {
          this.cerrarSesion();
        }
      }
    });

    this.http.get<any[]>(`${this.apiBase}/clinicas`).subscribe({
      next: (lista) => {
        this.clinicas = Array.isArray(lista) ? lista : [];
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargando = false;
        this.cdr.detectChanges();
        Swal.fire('Error al cargar consultorios', this.extraerError(err, 'No se pudo conectar con el servidor.'), 'error');
      }
    });
  }

  cambiarEstado(clinica: any): void {
    const nuevoEstado = clinica.estado === 'Suspendida' ? 'Activa' : 'Suspendida';
    const esSuspender = nuevoEstado === 'Suspendida';

    Swal.fire({
      title: esSuspender ? `¿Suspender "${clinica.nombre}"?` : `¿Reactivar "${clinica.nombre}"?`,
      text: esSuspender
        ? 'Se ocultará del directorio público y su personal no podrá iniciar sesión hasta reactivarla.'
        : 'Volverá a aparecer en el directorio público y su personal recuperará el acceso.',
      icon: esSuspender ? 'warning' : 'question',
      showCancelButton: true,
      confirmButtonColor: esSuspender ? '#d97706' : '#059669',
      cancelButtonColor: '#64748b',
      confirmButtonText: esSuspender ? 'Sí, suspender' : 'Sí, reactivar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) return;

      this.procesandoId = clinica.id;
      this.cdr.detectChanges();

      this.http.put<any>(`${this.apiBase}/clinicas/${clinica.id}/estado`, { estado: nuevoEstado }).subscribe({
        next: (res) => {
          this.procesandoId = null;
          Swal.fire({
            title: esSuspender ? 'Clínica suspendida' : 'Clínica reactivada',
            text: res?.mensaje || 'Estado actualizado.',
            icon: 'success',
            timer: 1700,
            showConfirmButton: false
          });
          this.cargarTodo();
        },
        error: (err) => {
          this.procesandoId = null;
          this.cdr.detectChanges();
          Swal.fire('Error', this.extraerError(err, 'No se pudo cambiar el estado.'), 'error');
        }
      });
    });
  }

  cambiarPlan(clinica: any, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const nuevoPlan = select.value;
    if (nuevoPlan === clinica.plan) return;

    Swal.fire({
      title: '¿Cambiar plan de suscripción?',
      text: `Se cambiará "${clinica.nombre}" de Plan ${clinica.plan} a Plan ${nuevoPlan} y se ajustará su límite de especialidades.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#2563eb',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Confirmar cambio',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) {
        select.value = clinica.plan;
        return;
      }

      this.procesandoId = clinica.id;
      this.cdr.detectChanges();

      this.http.put<any>(`${this.apiBase}/clinicas/${clinica.id}/plan`, { plan: nuevoPlan }).subscribe({
        next: (res) => {
          this.procesandoId = null;
          Swal.fire({
            title: 'Plan actualizado',
            text: res?.mensaje || `Plan cambiado a ${nuevoPlan}.`,
            icon: 'success',
            timer: 1600,
            showConfirmButton: false
          });
          this.cargarTodo();
        },
        error: (err) => {
          select.value = clinica.plan;
          this.procesandoId = null;
          this.cdr.detectChanges();
          Swal.fire('Error', this.extraerError(err, 'No se pudo actualizar el plan.'), 'error');
        }
      });
    });
  }

  eliminarClinica(clinica: any): void {
    Swal.fire({
      title: `¿Eliminar "${clinica.nombre}"?`,
      text: 'Se borrará el consultorio, sus especialidades, insumos y cuentas de personal. Esta acción no se puede deshacer.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (!result.isConfirmed) return;
      this.ejecutarEliminacion(clinica, false);
    });
  }

  private ejecutarEliminacion(clinica: any, forzar: boolean): void {
    this.procesandoId = clinica.id;
    this.cdr.detectChanges();

    const url = forzar
      ? `${this.apiBase}/clinicas/${clinica.id}?forzar=true`
      : `${this.apiBase}/clinicas/${clinica.id}`;

    this.http.delete<any>(url).subscribe({
      next: (res) => {
        this.procesandoId = null;
        Swal.fire({
          title: 'Consultorio eliminado',
          text: res?.mensaje || 'Se eliminó permanentemente.',
          icon: 'success',
          timer: 1800,
          showConfirmButton: false
        });
        this.cargarTodo();
      },
      error: (err) => {
        this.procesandoId = null;
        this.cdr.detectChanges();

        if (err?.status === 409 && err?.error?.requiereConfirmacion) {
          Swal.fire({
            title: 'Esta clínica ya tiene historial',
            html: `<p style="margin-bottom:0.75rem">${err.error.mensaje}</p><small style="color:#b91c1c"><strong>Nota:</strong> Los pacientes conservan su cuenta global, pero sus citas y notas médicas de esta clínica se borrarán.</small>`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc2626',
            cancelButtonColor: '#64748b',
            confirmButtonText: 'Eliminar de todos modos',
            cancelButtonText: 'Cancelar (mejor suspender)'
          }).then((confirm2) => {
            if (confirm2.isConfirmed) {
              this.ejecutarEliminacion(clinica, true);
            }
          });
          return;
        }

        Swal.fire('No se pudo eliminar', this.extraerError(err, 'Ocurrió un error al eliminar el consultorio.'), 'error');
      }
    });
  }

  verPerfilPublico(clinicaId: number): void {
    this.router.navigate(['/clinica', clinicaId]);
  }

  irAlSitio(): void {
    this.router.navigate(['/']);
  }

  cerrarSesion(): void {
    localStorage.removeItem('token_medical_staff');
    localStorage.removeItem('correo_usuario');
    localStorage.removeItem('rol_usuario');
    localStorage.removeItem('nombre_usuario');
    localStorage.removeItem('clinica_id');
    localStorage.removeItem('paciente_id');
    this.router.navigate(['/']);
  }
}