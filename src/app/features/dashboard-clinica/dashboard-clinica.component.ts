import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '../../core/config/api.config';
import { extraerMensajeError } from '../../core/utils/validaciones';
import { TabPersonalComponent } from './tabs/tab-personal/tab-personal.component';
import { TabInventarioComponent } from './tabs/tab-inventario/tab-inventario.component';
import { TabPacientesComponent } from './tabs/tab-pacientes/tab-pacientes.component';
import { TabHistorialComponent } from './tabs/tab-historial/tab-historial.component';

interface CitaOfflinePendiente {
  tempId: number;
  payload: any;
  meta: {
    pacienteNombre: string;
    curpPaciente: string;
    telefonoPaciente?: string;
    nombreDoctor: string;
    rolDoctor: string;
    colorDoctor: string;
  };
}

interface ConsultaOfflinePendiente {
  tempId: number;
  citaIdOriginal: number | null;
  necesitaCitaExpress: boolean;
  citaExpressPayload: any | null;
  payloadNota: any;
  payloadAlergias: { pacienteId: number; payload: any } | null;
  meta: {
    pacienteNombre: string;
    nombreDoctor: string;
    fechaRegistro: string;
  };
}

interface HorarioDiaClinica {
  dia: number;
  nombre: string;
  abierto: boolean;
  apertura: string;
  cierre: string;
}

@Component({
  selector: 'app-dashboard-clinica',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TabPersonalComponent,
    TabInventarioComponent,
    TabPacientesComponent,
    TabHistorialComponent
  ],
  templateUrl: './dashboard-clinica.component.html',
  styleUrls: ['./dashboard-clinica.component.scss']
})
export class DashboardClinicaComponent implements OnInit, OnDestroy {
  configClinica = {
    id: 0,
    nombre: 'Clínica Medical Staff',
    logo: '🏥',
    direccion: 'Av. Miguel Alemán 153 Sur, Cd. Obregón',
    telefono: '644 415 3044',
    horariosJson: ''
  };

  horariosClinica: HorarioDiaClinica[] = this.obtenerHorariosPorDefecto();

  estadisticasAdmin = {
    totalCitasHoy: 0,
    citasPendientes: 0,
    totalPacientes: 0
  };

  activeTab: string = 'resumen';
  abrirNuevoPacienteAlEntrar: boolean = false;

  paletaColoresAgenda: string[] = [
    '#2563eb', '#7c3aed', '#059669', '#dc2626', '#d97706',
    '#db2777', '#0891b2', '#4f46e5', '#65a30d', '#475569'
  ];
  doctorFiltroAgenda: number = 0;
  verTodasCitasConsulta: boolean = false;
  private filtroDoctorInicializado: boolean = false;

  doctorActual: any = {
    id: 0,
    nombre: 'Cargando...',
    especialidad: 'Personal Clínico',
    cedula: 'En trámite',
    rol: '',
    iniciales: 'MS',
    colorAgenda: '#2563eb'
  };

  fechaHoy = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
  fechaHoyISO = this.obtenerFechaLocalISO(new Date());

  // Calendario y Agenda
  mesDesplegado = new Date();
  mesActualTitulo: string = '';
  diasCalendario: any[] = [];
  nombresMeses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  fechaFiltroAgenda: string = this.fechaHoyISO;
  citasFiltradasAgenda: any[] = [];

  // Modales compartidos (Citas, Consulta, Expediente rápido)
  mostrarModalCita: boolean = false;
  mostrarModalDetalleConsulta: boolean = false;
  consultaSeleccionada: any = null;
  mostrarModalDetalleCita: boolean = false;
  citaSeleccionada: any = null;
  mostrarModalExpedientePaciente: boolean = false;
  pacienteExpediente: any = null;
  expedienteNotas: any[] = [];
  cargandoExpediente: boolean = false;
  mostrarModalProximaCita: boolean = false;
  borradorProximaCita = { fecha: '', hora: '', duracion: 30 };

  // Consulta Activa
  pacienteEnConsulta: any = null;
  alergiasOriginalesConsulta: string = '';
  historialPacienteActual: any[] = [];
  signosVitales = {
    motivoConsulta: '',
    frecuenciaCardiaca: '',
    frecuenciaRespiratoria: '',
    temperatura: null as number | null,
    saturacionOxigeno: '',
    peso: null as number | null,
    talla: null as number | null,
    imc: null as number | null,
    exploracionFisica: '',
    diagnostico: '',
    codigoCIE10: '',
    planTerapeutico: '',
    recetaMedicamentos: '',
    estudiosAuxiliares: '',
    fechaProximaCita: '',
    horaProximaCita: '',
    duracionProximaCita: 30
  };

  nuevaCitaForm: any = {
    pacienteId: 0,
    doctorId: 1,
    fecha: this.fechaHoyISO,
    hora: '',
    duracion: 30,
    motivoConsulta: '',
    notasRecepcion: ''
  };

  // Listas principales (compartidas con los tabs hijos)
  private citasServidor: any[] = [];
  private notasServidor: any[] = [];
  todasLasCitas: any[] = [];
  citasDeHoy: any[] = [];
  directorioPacientes: any[] = [];
  consultasRealizadas: any[] = [];
  inventario: any[] = [];
  listaPersonal: any[] = [];
  listaDoctores: any[] = [];

  consultasDeHoy: number = 0;
  inventarioCritico: number = 0;

  // PWA / Modo Offline
  private readonly KEY_CACHE = 'cache_dashboard_medical_staff';
  private readonly KEY_COLA_CITAS = 'cola_offline_citas_ms';
  private readonly KEY_COLA_CONSULTAS = 'cola_offline_consultas_ms';

  colaCitasOffline: CitaOfflinePendiente[] = [];
  colaConsultasOffline: ConsultaOfflinePendiente[] = [];
  isOffline: boolean = !navigator.onLine;
  sincronizando: boolean = false;

  private readonly onOfflineHandler = () => {
    this.isOffline = true;
    this.cdr.detectChanges();
  };

  private readonly onOnlineHandler = () => {
    this.isOffline = false;
    this.cdr.detectChanges();
    if (this.totalPendientesSync > 0) this.sincronizarPendientes();
    else this.cargarDatosReales();
  };

  private apiBase = API_BASE_URL;
  apiUsuarios = `${this.apiBase}/Usuarios`;
  apiPacientes = `${this.apiBase}/Pacientes`;
  apiCitas = `${this.apiBase}/Citas`;
  apiNotas = `${this.apiBase}/NotasMedicas`;
  apiInsumos = `${this.apiBase}/Insumos`;
  apiClinicas = `${this.apiBase}/Clinicas`;
  apiAdmin = `${this.apiBase}/Admin`;

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  get totalPendientesSync(): number {
    return this.colaCitasOffline.length + this.colaConsultasOffline.length;
  }

  ngOnInit() {
    const token = localStorage.getItem('token_medical_staff');
    if (!token) {
      this.router.navigate(['/']);
      return;
    }

    this.inicializarUsuarioDesdeToken(token);
    if (this.obtenerRolActual() === 'paciente') {
      this.router.navigate(['/']);
      return;
    }

    const configGuardada = localStorage.getItem('config_clinica_medical_staff');
    if (configGuardada) {
      try {
        this.configClinica = { ...this.configClinica, ...JSON.parse(configGuardada) };
        this.horariosClinica = this.parsearHorariosClinica(this.configClinica.horariosJson);
      } catch {
        localStorage.removeItem('config_clinica_medical_staff');
      }
    }

    this.cargarColasOffline();
    this.cargarCacheLocal();

    window.addEventListener('offline', this.onOfflineHandler);
    window.addEventListener('online', this.onOnlineHandler);

    if (!this.isOffline && this.totalPendientesSync > 0) this.sincronizarPendientes();
    else if (!this.isOffline) this.cargarDatosReales();
    this.cdr.detectChanges();
  }

  ngOnDestroy() {
    window.removeEventListener('offline', this.onOfflineHandler);
    window.removeEventListener('online', this.onOnlineHandler);
  }

  private inicializarUsuarioDesdeToken(token: string) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
      );
      const payload = JSON.parse(jsonPayload);

      const id = Number(payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] || payload['nameid'] || 0);
      const nombre = payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || payload['name'] || localStorage.getItem('nombre_usuario') || 'Usuario';
      const rol = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || payload['role'] || localStorage.getItem('rol_usuario') || '';
      const clinicaId = Number(payload['ClinicaId'] || localStorage.getItem('clinica_id') || 0);

      if (rol) localStorage.setItem('rol_usuario', rol);
      if (clinicaId > 0) localStorage.setItem('clinica_id', String(clinicaId));

      const partes = String(nombre).trim().split(/\s+/);
      const iniciales = partes.length > 1 ? (partes[0][0] + partes[1][0]).toUpperCase() : String(nombre).substring(0, 2).toUpperCase();

      this.doctorActual = { ...this.doctorActual, id, nombre, rol, especialidad: rol || 'Personal Clínico', iniciales };
      if (rol.toLowerCase() === 'doctor' && id > 0) {
        this.doctorFiltroAgenda = id;
        this.filtroDoctorInicializado = true;
      }
    } catch {}
  }

  // ================= CACHÉ Y COLAS OFFLINE =================
  private cargarColasOffline() {
    try { this.colaCitasOffline = JSON.parse(localStorage.getItem(this.KEY_COLA_CITAS) || '[]'); } catch { this.colaCitasOffline = []; }
    try { this.colaConsultasOffline = JSON.parse(localStorage.getItem(this.KEY_COLA_CONSULTAS) || '[]'); } catch { this.colaConsultasOffline = []; }
  }

  private guardarColasOffline() {
    localStorage.setItem(this.KEY_COLA_CITAS, JSON.stringify(this.colaCitasOffline));
    localStorage.setItem(this.KEY_COLA_CONSULTAS, JSON.stringify(this.colaConsultasOffline));
  }

  private actualizarCacheLocal(parcial: Record<string, any>) {
    try {
      const actual = JSON.parse(localStorage.getItem(this.KEY_CACHE) || '{}');
      localStorage.setItem(this.KEY_CACHE, JSON.stringify({ ...actual, ...parcial }));
    } catch {}
  }

  private cargarCacheLocal() {
    try {
      const cache = JSON.parse(localStorage.getItem(this.KEY_CACHE) || '{}');
      if (cache.stats) this.estadisticasAdmin = cache.stats;
      if (Array.isArray(cache.usuarios) && cache.usuarios.length) this.procesarUsuarios(cache.usuarios);
      if (Array.isArray(cache.pacientes)) this.procesarPacientes(cache.pacientes);
      if (Array.isArray(cache.insumos)) this.procesarInventario(cache.insumos);
      if (Array.isArray(cache.citas)) this.citasServidor = cache.citas;
      if (Array.isArray(cache.notas) && this.permisos.verHistorial) this.notasServidor = cache.notas;
      this.combinarCitasConOffline();
      if (this.permisos.verHistorial) this.combinarNotasConOffline();
    } catch {}
    this.cdr.detectChanges();
  }

  private combinarCitasConOffline() {
    const citasCompletadasOffline = new Set(
      this.colaConsultasOffline.map(q => q.citaIdOriginal).filter((id): id is number => id !== null && id !== undefined)
    );

    const mapeadasServidor = this.citasServidor.map(cita => ({
      ...cita,
      estado: citasCompletadasOffline.has(Number(cita.id)) ? 'Completada' : cita.estado,
      fechaHoraSegura: cita.fechaHora,
      fechaLocalISO: this.obtenerFechaLocalISO(cita.fechaHora),
      pacienteNombre: cita.nombrePaciente || 'Paciente',
      telefonoPaciente: cita.telefonoPaciente || '',
      motivo: cita.motivoConsulta || 'Consulta general',
      motivoCancelacion: cita.motivoCancelacion || '',
      colorDoctor: this.obtenerColorDoctor(cita.doctorId, cita.colorDoctor),
      pendienteSync: false
    }));

    const mapeadasOffline = this.colaCitasOffline.map(item => ({
      id: item.tempId,
      folio: 'PENDIENTE',
      pacienteId: item.payload.pacienteId,
      nombrePaciente: item.meta.pacienteNombre,
      curpPaciente: item.meta.curpPaciente,
      telefonoPaciente: item.meta.telefonoPaciente || '',
      doctorId: item.payload.doctorId,
      nombreDoctor: item.meta.nombreDoctor,
      rolDoctor: item.meta.rolDoctor,
      colorDoctor: this.obtenerColorDoctor(item.payload.doctorId, item.meta.colorDoctor),
      fechaHora: item.payload.fechaHora,
      fechaHoraSegura: item.payload.fechaHora,
      fechaLocalISO: this.obtenerFechaLocalISO(item.payload.fechaHora),
      pacienteNombre: item.meta.pacienteNombre,
      motivoConsulta: item.payload.motivoConsulta,
      motivo: item.payload.motivoConsulta || 'Consulta general',
      estado: citasCompletadasOffline.has(item.tempId) ? 'Completada' : (item.payload.estado || 'Agendada'),
      notasRecepcion: item.payload.notasRecepcion,
      motivoCancelacion: '',
      pendienteSync: true
    }));

    this.todasLasCitas = [...mapeadasServidor, ...mapeadasOffline].sort(
      (a, b) => new Date(a.fechaHoraSegura).getTime() - new Date(b.fechaHoraSegura).getTime()
    );

    const esDoctor = this.obtenerRolActual() === 'doctor' && Number(this.doctorActual.id) > 0;
    const baseResumen = esDoctor
      ? this.todasLasCitas.filter(c => Number(c.doctorId) === Number(this.doctorActual.id))
      : this.todasLasCitas;

    this.citasDeHoy = baseResumen.filter(c => c.fechaLocalISO === this.fechaHoyISO);
    this.estadisticasAdmin.citasPendientes = baseResumen.filter(c => c.estado === 'Pendiente' || c.estado === 'Agendada').length;

    this.filtrarAgendaPorDia(this.fechaFiltroAgenda);
    this.generarCalendario();
    this.cdr.detectChanges();
  }

  private combinarNotasConOffline() {
    const mapeadasServidor = this.notasServidor.map(nota => ({
      ...nota,
      pacienteNombre: nota.nombrePaciente,
      fechaConsultaSegura: nota.fechaRegistro,
      fechaLocalISO: this.obtenerFechaLocalISO(nota.fechaRegistro),
      pendienteSync: false
    }));

    const mapeadasOffline = this.colaConsultasOffline.map(item => ({
      id: item.tempId,
      ...item.payloadNota,
      nombrePaciente: item.meta.pacienteNombre,
      pacienteNombre: item.meta.pacienteNombre,
      nombreDoctor: item.meta.nombreDoctor,
      fechaRegistro: item.meta.fechaRegistro,
      fechaConsultaSegura: item.meta.fechaRegistro,
      fechaLocalISO: this.obtenerFechaLocalISO(item.meta.fechaRegistro),
      pendienteSync: true
    }));

    this.consultasRealizadas = [...mapeadasOffline, ...mapeadasServidor].sort(
      (a, b) => new Date(b.fechaConsultaSegura).getTime() - new Date(a.fechaConsultaSegura).getTime()
    );

    const esDoctor = this.obtenerRolActual() === 'doctor' && Number(this.doctorActual.id) > 0;
    this.consultasDeHoy = this.consultasRealizadas.filter(c => {
      const esHoy = c.fechaLocalISO === this.fechaHoyISO;
      return esDoctor ? esHoy && Number(c.doctorId) === Number(this.doctorActual.id) : esHoy;
    }).length;

    this.cdr.detectChanges();
  }

  manejarClickSincronizacion() {
    if (this.isOffline || !navigator.onLine) {
      this.isOffline = !navigator.onLine;
      this.cdr.detectChanges();
      if (this.isOffline) {
        Swal.fire(
          'Sin conexión a internet',
          this.totalPendientesSync > 0
            ? `Tienes ${this.totalPendientesSync} registro(s) guardados en este dispositivo. Se subirán automáticamente al reconectar.`
            : 'Puedes seguir agendando citas y realizando consultas. Todo se guardará localmente hasta recuperar internet.',
          'info'
        );
        return;
      }
    }
    if (this.totalPendientesSync > 0) this.sincronizarPendientes();
    else this.cargarDatosReales();
  }

  async sincronizarPendientes() {
    if (this.sincronizando || this.isOffline || !navigator.onLine || this.totalPendientesSync === 0) return;

    this.sincronizando = true;
    this.cdr.detectChanges();
    let subidos = 0;
    let errores = 0;
    const mapaCitasIds = new Map<number, number>();

    for (const item of [...this.colaCitasOffline]) {
      try {
        const citaCreada: any = await firstValueFrom(this.http.post(this.apiCitas, item.payload));
        if (citaCreada?.id) mapaCitasIds.set(item.tempId, citaCreada.id);
        this.colaCitasOffline = this.colaCitasOffline.filter(c => c.tempId !== item.tempId);
        this.guardarColasOffline();
        subidos++;
      } catch (err: any) {
        if (err?.status === 0) { this.isOffline = true; break; }
        errores++;
      }
    }

    if (!this.isOffline) {
      for (const item of [...this.colaConsultasOffline]) {
        try {
          if (item.payloadAlergias) {
            try { await firstValueFrom(this.http.put(`${this.apiPacientes}/${item.payloadAlergias.pacienteId}`, item.payloadAlergias.payload)); } catch {}
          }
          let citaIdReal = item.citaIdOriginal;
          if (item.necesitaCitaExpress && item.citaExpressPayload) {
            const citaExpressCreada: any = await firstValueFrom(this.http.post(this.apiCitas, item.citaExpressPayload));
            citaIdReal = citaExpressCreada.id;
          } else if (citaIdReal !== null && citaIdReal < 0) {
            const idMapeado = mapaCitasIds.get(citaIdReal);
            if (!idMapeado) { errores++; continue; }
            citaIdReal = idMapeado;
          }
          await firstValueFrom(this.http.post(this.apiNotas, { ...item.payloadNota, citaId: Number(citaIdReal) }));
          this.colaConsultasOffline = this.colaConsultasOffline.filter(q => q.tempId !== item.tempId);
          this.guardarColasOffline();
          subidos++;
        } catch (err: any) {
          if (err?.status === 0) { this.isOffline = true; break; }
          errores++;
        }
      }
    }

    this.sincronizando = false;
    this.cdr.detectChanges();

    if (subidos > 0) {
      Swal.fire({
        title: '☁️ Datos sincronizados',
        text: errores > 0 ? `Se subieron ${subidos} registro(s). ${errores} quedaron pendientes.` : `Se subieron ${subidos} registro(s) a la nube.`,
        icon: errores > 0 ? 'warning' : 'success',
        timer: 2600,
        showConfirmButton: false
      });
    }

    if (!this.isOffline) this.cargarDatosReales();
    else {
      this.combinarCitasConOffline();
      if (this.permisos.verHistorial) this.combinarNotasConOffline();
    }
  }

  private esErrorDeRed(err: any): boolean {
    return this.isOffline || !navigator.onLine || err?.status === 0;
  }

  // ================= HORARIOS Y DISPONIBILIDAD =================
  obtenerHorariosPorDefecto(): HorarioDiaClinica[] {
    return [
      { dia: 1, nombre: 'Lunes',     abierto: true,  apertura: '08:00', cierre: '19:00' },
      { dia: 2, nombre: 'Martes',    abierto: true,  apertura: '08:00', cierre: '19:00' },
      { dia: 3, nombre: 'Miércoles', abierto: true,  apertura: '08:00', cierre: '19:00' },
      { dia: 4, nombre: 'Jueves',    abierto: true,  apertura: '08:00', cierre: '19:00' },
      { dia: 5, nombre: 'Viernes',   abierto: true,  apertura: '08:00', cierre: '19:00' },
      { dia: 6, nombre: 'Sábado',    abierto: true,  apertura: '09:00', cierre: '14:00' },
      { dia: 0, nombre: 'Domingo',   abierto: false, apertura: '09:00', cierre: '14:00' }
    ];
  }

  parsearHorariosClinica(json: string | null | undefined): HorarioDiaClinica[] {
    const base = this.obtenerHorariosPorDefecto();
    if (!json) return base;
    try {
      const parsed = JSON.parse(json);
      if (!Array.isArray(parsed) || parsed.length !== 7) return base;
      return base.map(def => {
        const enc = parsed.find((x: any) => Number(x.dia) === def.dia);
        return enc ? { dia: def.dia, nombre: def.nombre, abierto: Boolean(enc.abierto), apertura: enc.apertura || def.apertura, cierre: enc.cierre || def.cierre } : def;
      });
    } catch { return base; }
  }

  private horaTextoAMinutos(hhmm: string): number {
    if (!hhmm || !hhmm.includes(':')) return 0;
    const [h, m] = hhmm.split(':').map(Number);
    return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
  }

  obtenerHorarioDeFecha(fechaISO: string | null | undefined): HorarioDiaClinica | null {
    if (!fechaISO || !fechaISO.includes('-')) return null;
    const [y, m, d] = fechaISO.substring(0, 10).split('-').map(Number);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    return this.horariosClinica.find(h => h.dia === new Date(y, m - 1, d).getDay()) || null;
  }

  esDiaCerrado(fechaISO: string | null | undefined): boolean {
    const h = this.obtenerHorarioDeFecha(fechaISO);
    return !h || !h.abierto;
  }

  etiquetaHorarioFecha(fechaISO: string | null | undefined): string {
    const h = this.obtenerHorarioDeFecha(fechaISO);
    return (!h || !h.abierto) ? 'Cerrado' : `${this.formatearHora24A12(h.apertura)} – ${this.formatearHora24A12(h.cierre)}`;
  }

  private formatearHora12(totalMin: number): string {
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  }

  private formatearHora24(totalMin: number): string {
    return `${String(Math.floor(totalMin / 60)).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`;
  }

  formatearHora24A12(hora24: string | null | undefined): string {
    if (!hora24 || !hora24.includes(':')) return '';
    const [h, m] = hora24.split(':').map(Number);
    return (isNaN(h) || isNaN(m)) ? hora24 : this.formatearHora12(h * 60 + m);
  }

  formatearFechaCorta(fechaISO: string | null | undefined): string {
    if (!fechaISO || !fechaISO.includes('-')) return '';
    const [y, m, d] = fechaISO.substring(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }

  obtenerHorariosDisponibles(doctorId: number, fechaISO: string, duracionMin: number = 30) {
    if (!fechaISO || !doctorId) return [];
    const horarioDia = this.obtenerHorarioDeFecha(fechaISO);
    if (!horarioDia || !horarioDia.abierto) return [];

    const inicioMin = this.horaTextoAMinutos(horarioDia.apertura);
    const finMin = this.horaTextoAMinutos(horarioDia.cierre);
    if (finMin <= inicioMin) return [];

    const duracion = [30, 60, 120].includes(Number(duracionMin)) ? Number(duracionMin) : 30;
    const hoyISO = this.obtenerFechaLocalISO(new Date());
    const ahora = new Date();
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();

    const citasDoctorDia = this.todasLasCitas
      .filter(c => Number(c.doctorId) === Number(doctorId) && c.fechaLocalISO === fechaISO && c.estado !== 'Cancelada')
      .map(c => {
        const dt = new Date(c.fechaHoraSegura || c.fechaHora);
        const inicio = dt.getHours() * 60 + dt.getMinutes();
        const notas = String(c.notasRecepcion || '');
        const durCita = notas.includes('[120 min]') ? 120 : (notas.includes('[60 min]') ? 60 : 30);
        return { inicio, fin: inicio + durCita, pacienteNombre: c.pacienteNombre || c.nombrePaciente || 'Paciente' };
      });

    const slots: any[] = [];
    for (let m = inicioMin; m + duracion <= finMin; m += duracion) {
      const finSlot = m + duracion;
      const pasado = fechaISO < hoyISO || (fechaISO === hoyISO && m <= minutosAhora);
      const citaEmpalmada = citasDoctorDia.find(c => m < c.fin && finSlot > c.inicio);
      slots.push({
        valor: this.formatearHora24(m),
        etiqueta: this.formatearHora12(m),
        etiquetaFin: this.formatearHora12(finSlot),
        ocupado: !!citaEmpalmada,
        pasado,
        pacienteOcupante: citaEmpalmada ? citaEmpalmada.pacienteNombre : ''
      });
    }
    return slots;
  }

  get horariosModalCita() {
    return this.obtenerHorariosDisponibles(Number(this.nuevaCitaForm.doctorId), this.nuevaCitaForm.fecha, Number(this.nuevaCitaForm.duracion || 30));
  }

  get tieneHorariosLibresModalCita(): boolean {
    return this.horariosModalCita.some(s => !s.ocupado && !s.pasado);
  }

  seleccionarPrimerHorarioLibreAgenda() {
    const libre = this.horariosModalCita.find(s => !s.ocupado && !s.pasado);
    this.nuevaCitaForm.hora = libre ? libre.valor : '';
  }

  cambiarDuracionModalCita(duracion: number) {
    this.nuevaCitaForm.duracion = duracion;
    this.seleccionarPrimerHorarioLibreAgenda();
  }

  // Próxima cita en Consulta
  get horariosBorradorProximaCita() {
    return this.obtenerHorariosDisponibles(Number(this.doctorActual.id || 1), this.borradorProximaCita.fecha, Number(this.borradorProximaCita.duracion || 30));
  }

  get tieneHorariosLibresBorradorProximaCita(): boolean {
    return this.horariosBorradorProximaCita.some(s => !s.ocupado && !s.pasado);
  }

  get totalCitasDiaBorrador(): number {
    if (!this.borradorProximaCita.fecha) return 0;
    return this.todasLasCitas.filter(c =>
      Number(c.doctorId) === Number(this.doctorActual.id || 1) &&
      c.fechaLocalISO === this.borradorProximaCita.fecha &&
      c.estado !== 'Cancelada'
    ).length;
  }

  abrirModalProximaCita() {
    const siguienteAbierto = new Date();
    siguienteAbierto.setDate(siguienteAbierto.getDate() + 1);
    for (let i = 0; i < 7; i++) {
      if (!this.esDiaCerrado(this.obtenerFechaLocalISO(siguienteAbierto))) break;
      siguienteAbierto.setDate(siguienteAbierto.getDate() + 1);
    }

    this.borradorProximaCita = {
      fecha: this.signosVitales.fechaProximaCita || this.obtenerFechaLocalISO(siguienteAbierto),
      hora: this.signosVitales.horaProximaCita || '',
      duracion: this.signosVitales.duracionProximaCita || 30
    };

    if (!this.horariosBorradorProximaCita.some(s => s.valor === this.borradorProximaCita.hora && !s.ocupado && !s.pasado)) {
      this.alCambiarFechaBorradorProximaCita();
    }
    this.mostrarModalProximaCita = true;
    this.cdr.detectChanges();
  }

  cerrarModalProximaCita() {
    this.mostrarModalProximaCita = false;
    this.cdr.detectChanges();
  }

  alCambiarFechaBorradorProximaCita() {
    const libre = this.horariosBorradorProximaCita.find(s => !s.ocupado && !s.pasado);
    this.borradorProximaCita.hora = libre ? libre.valor : '';
  }

  cambiarDuracionBorradorProximaCita(duracion: number) {
    this.borradorProximaCita.duracion = duracion;
    this.alCambiarFechaBorradorProximaCita();
  }

  confirmarProximaCitaDesdeModal() {
    if (this.esDiaCerrado(this.borradorProximaCita.fecha)) {
      Swal.fire('Día cerrado', 'La clínica permanece cerrada esa fecha. Selecciona otro día.', 'warning');
      return;
    }
    if (!this.borradorProximaCita.fecha || !this.borradorProximaCita.hora) {
      Swal.fire('Elige un horario', 'Selecciona una fecha y una hora disponible antes de confirmar.', 'warning');
      return;
    }
    this.signosVitales.fechaProximaCita = this.borradorProximaCita.fecha;
    this.signosVitales.horaProximaCita = this.borradorProximaCita.hora;
    this.signosVitales.duracionProximaCita = this.borradorProximaCita.duracion;
    this.mostrarModalProximaCita = false;
    this.cdr.detectChanges();
  }

  quitarProximaCita() {
    this.signosVitales.fechaProximaCita = '';
    this.signosVitales.horaProximaCita = '';
    this.signosVitales.duracionProximaCita = 30;
    this.cdr.detectChanges();
  }

  // Utilidades
  obtenerColorDoctor(doctorId: number, colorDesdeCita?: string | null): string {
    if (colorDesdeCita && colorDesdeCita.trim().length > 0) return colorDesdeCita.trim();
    const medico = this.listaPersonal.find(u => Number(u.id) === Number(doctorId));
    if (medico?.colorAgenda) return medico.colorAgenda;
    return this.paletaColoresAgenda[Math.abs(Number(doctorId) || 0) % this.paletaColoresAgenda.length];
  }

  obtenerFechaLocalISO(valor: Date | string | null | undefined): string {
    if (!valor) return '';
    if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor.trim())) return valor.trim();
    const fecha = valor instanceof Date ? valor : new Date(valor);
    if (isNaN(fecha.getTime())) return '';
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  }

  construirFechaSoloDiaISO(fechaYMD: string | null | undefined): string | null {
    if (!fechaYMD) return null;
    const limpia = fechaYMD.substring(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(limpia) ? `${limpia}T12:00:00.000Z` : null;
  }

  calcularEdad(fechaNacimientoStr: string): number {
    if (!fechaNacimientoStr) return 0;
    const partes = fechaNacimientoStr.substring(0, 10).split('-').map(Number);
    if (partes.length !== 3 || partes.some(isNaN)) return 0;
    const hoy = new Date();
    const cumple = new Date(partes[0], partes[1] - 1, partes[2]);
    let edad = hoy.getFullYear() - cumple.getFullYear();
    const m = hoy.getMonth() - cumple.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < cumple.getDate())) edad--;
    return edad >= 0 ? edad : 0;
  }

  calcularIMC() {
    const peso = Number(this.signosVitales.peso);
    const talla = Number(this.signosVitales.talla);
    if (peso > 0 && talla > 0) {
      const tallaMetros = talla > 3 ? talla / 100 : talla;
      this.signosVitales.imc = Number((peso / (tallaMetros * tallaMetros)).toFixed(2));
    } else {
      this.signosVitales.imc = null;
    }
  }

  // Procesadores de listas
  private procesarUsuarios(usuarios: any[]) {
    this.listaPersonal = usuarios.map((u, idx) => ({
      ...u,
      colorAgenda: u.colorAgenda || this.paletaColoresAgenda[idx % this.paletaColoresAgenda.length]
    }));

    const doctoresActivos = this.listaPersonal.filter(
      u => (u.rol?.toLowerCase() === 'doctor' || u.rol?.toLowerCase() === 'admin') && u.estado !== 'Suspendido'
    );
    this.listaDoctores = doctoresActivos.length > 0 ? doctoresActivos : this.listaPersonal.filter(u => u.estado !== 'Suspendido');

    const correoLogueado = (localStorage.getItem('correo_usuario') || '').trim().toLowerCase();
    const usuarioActivo =
      this.listaPersonal.find(u => (u.correo || '').trim().toLowerCase() === correoLogueado) ||
      this.listaDoctores[0] || this.listaPersonal[0];

    if (usuarioActivo) {
      const partes = (usuarioActivo.nombre || 'MS').trim().split(/\s+/);
      const iniciales = partes.length > 1 ? (partes[0][0] + partes[1][0]).toUpperCase() : partes[0].substring(0, 2).toUpperCase();
      this.doctorActual = {
        id: usuarioActivo.id,
        nombre: usuarioActivo.nombre,
        especialidad: usuarioActivo.estudios || usuarioActivo.rol,
        cedula: usuarioActivo.cedulaProfesional ? `CED. PROF: ${usuarioActivo.cedulaProfesional}` : 'Personal Autorizado',
        rol: usuarioActivo.rol,
        iniciales,
        colorAgenda: usuarioActivo.colorAgenda || '#2563eb'
      };
      localStorage.setItem('rol_usuario', usuarioActivo.rol);
      this.nuevaCitaForm.doctorId = usuarioActivo.id;
      if (!this.filtroDoctorInicializado && usuarioActivo.rol?.toLowerCase() === 'doctor') {
        this.doctorFiltroAgenda = usuarioActivo.id;
        this.filtroDoctorInicializado = true;
      }
    }
    this.cdr.detectChanges();
  }

  private procesarPacientes(res: any[]) {
    this.directorioPacientes = res.map(p => {
      const fechaLimpia = p.fechaNacimiento ? String(p.fechaNacimiento).substring(0, 10) : '';
      return {
        ...p,
        nombreCompleto: `${p.nombre || ''} ${p.apellidos || ''}`.trim(),
        fechaNacimiento: fechaLimpia,
        edad: this.calcularEdad(fechaLimpia),
        alergias: p.alergias || 'Ninguna'
      };
    });
    this.estadisticasAdmin.totalPacientes = this.directorioPacientes.length;
    this.cdr.detectChanges();
  }

  private procesarInventario(res: any[]) {
    this.inventario = res.map(i => ({
      ...i,
      nombreProducto: i.nombre,
      unidad: i.unidadMedida || 'Piezas',
      estado: i.cantidad < 10 ? 'Crítico' : (i.estado || 'Óptimo')
    }));
    this.inventarioCritico = this.inventario.filter(i => i.cantidad < 10).length;
    this.cdr.detectChanges();
  }

  // Carga general
  cargarDatosReales() {
    this.fechaHoyISO = this.obtenerFechaLocalISO(new Date());
    if (this.isOffline || !navigator.onLine) {
      this.isOffline = true;
      this.cargarCacheLocal();
      return;
    }

    this.http.get<any[]>(this.apiClinicas).subscribe({
      next: (clinicas) => {
        if (clinicas?.length) {
          const c = clinicas[0];
          this.configClinica = {
            id: c.id,
            nombre: c.nombre || 'Clínica Medical Staff',
            logo: c.logo || '🏥',
            direccion: c.direccion || 'Av. Miguel Alemán 153 Sur, Cd. Obregón',
            telefono: c.telefono || '644 415 3044',
            horariosJson: c.horariosJson || ''
          };
          this.horariosClinica = this.parsearHorariosClinica(c.horariosJson);
          localStorage.setItem('config_clinica_medical_staff', JSON.stringify(this.configClinica));
          this.generarCalendario();
          this.cdr.detectChanges();
        }
      },
      error: (err) => { if (err?.status === 0) { this.isOffline = true; this.cargarCacheLocal(); } }
    });

    this.http.get<any>(`${this.apiAdmin}/estadisticas`).subscribe({
      next: (stats) => {
        if (stats) {
          this.estadisticasAdmin = {
            totalCitasHoy: stats.totalCitasHoy ?? 0,
            citasPendientes: stats.citasPendientes ?? this.estadisticasAdmin.citasPendientes,
            totalPacientes: stats.totalPacientes ?? this.directorioPacientes.length
          };
          this.actualizarCacheLocal({ stats: this.estadisticasAdmin });
          this.cdr.detectChanges();
        }
      },
      error: () => {}
    });

    this.http.get<any[]>(this.apiUsuarios).subscribe({
      next: (usuarios) => {
        this.procesarUsuarios(usuarios);
        this.actualizarCacheLocal({ usuarios });
        this.combinarCitasConOffline();
      },
      error: (err) => {
        if (err.status === 401) this.cerrarSesion();
        if (err.status === 0) { this.isOffline = true; this.cargarCacheLocal(); }
      }
    });

    this.http.get<any[]>(this.apiPacientes).subscribe({
      next: (res) => {
        this.procesarPacientes(res);
        this.actualizarCacheLocal({ pacientes: res });
        this.cargarCitas();
        if (this.permisos.verHistorial) this.cargarHistorialConsultas();
      },
      error: (err) => { if (err.status === 0) { this.isOffline = true; this.cargarCacheLocal(); } }
    });

    this.http.get<any[]>(this.apiInsumos).subscribe({
      next: (res) => {
        this.procesarInventario(res);
        this.actualizarCacheLocal({ insumos: res });
      },
      error: () => {}
    });
  }

  cargarCitas() {
    this.http.get<any[]>(this.apiCitas).subscribe({
      next: (res) => {
        this.citasServidor = res;
        this.actualizarCacheLocal({ citas: res });
        this.combinarCitasConOffline();
      },
      error: (err) => { if (err.status === 0) { this.isOffline = true; this.combinarCitasConOffline(); } }
    });
  }

  cargarHistorialConsultas() {
    if (!this.permisos.verHistorial) return;
    this.http.get<any[]>(this.apiNotas).subscribe({
      next: (res) => {
        this.notasServidor = res;
        this.actualizarCacheLocal({ notas: res });
        this.combinarNotasConOffline();
      },
      error: (err) => { if (err.status === 0) { this.isOffline = true; this.combinarNotasConOffline(); } }
    });
  }

  cambiarPestana(pestana: string) {
    if (pestana === 'citas' && !this.permisos.verAgenda) return;
    if (pestana === 'consulta' && !this.permisos.verConsulta) return;
    if (pestana === 'historial' && !this.permisos.verHistorial) return;
    if (pestana === 'pacientes' && !this.permisos.verPacientes) return;
    if (pestana === 'inventario' && !this.permisos.verInventario) return;
    if (pestana === 'personal' && !this.permisos.verPersonal) return;

    this.activeTab = pestana;
    this.pacienteEnConsulta = null;
    this.mostrarModalProximaCita = false;
    if (!this.isOffline && navigator.onLine) this.cargarDatosReales();
    else {
      this.combinarCitasConOffline();
      if (this.permisos.verHistorial) this.combinarNotasConOffline();
      this.cdr.detectChanges();
    }
  }

  irANuevoPaciente() {
    this.abrirNuevoPacienteAlEntrar = true;
    this.cambiarPestana('pacientes');
  }

  abrirPerfilClinica() {
    if (!this.permisos.verClinica) return;
    this.router.navigate(['/clinica', this.configClinica?.id > 0 ? this.configClinica.id : 1]);
  }

  esImagenLogo(valor: string | null | undefined): boolean {
    if (!valor) return false;
    return valor.startsWith('http://') || valor.startsWith('https://') || valor.startsWith('data:image/');
  }

  // Permisos
  private obtenerRolActual(): string {
    const rolDirecto = this.doctorActual?.rol || localStorage.getItem('rol_usuario');
    if (rolDirecto) return String(rolDirecto).trim().toLowerCase();
    const token = localStorage.getItem('token_medical_staff');
    if (!token) return '';
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return String(payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || payload['role'] || '').trim().toLowerCase();
    } catch { return ''; }
  }

  get permisos() {
    const rol = this.obtenerRolActual();
    const esAdmin = rol === 'admin';
    const esDoctor = rol === 'doctor';
    const esRecepcion = rol === 'recepcionista';
    return {
      esAdmin,
      verClinica: esAdmin,
      verAgenda: esAdmin || esDoctor || esRecepcion,
      verConsulta: esAdmin || esDoctor,
      verHistorial: esAdmin || esDoctor,
      verPacientes: esAdmin || esDoctor || esRecepcion,
      verInventario: esAdmin || esDoctor || esRecepcion,
      verPersonal: esAdmin,
      aceptarCitas: esAdmin || esRecepcion,
      eliminarCitas: esAdmin || esRecepcion,
      eliminarPacientes: esAdmin,
      editarInventario: esAdmin || esRecepcion,
      borrarInventario: esAdmin
    };
  }

  get citasConsultaHoy(): any[] {
    if (this.permisos.esAdmin && this.verTodasCitasConsulta) return this.citasDeHoy;
    return this.citasDeHoy.filter(c => Number(c.doctorId) === Number(this.doctorActual.id));
  }

  cerrarSesion() {
    localStorage.removeItem('token_medical_staff');
    localStorage.removeItem('correo_usuario');
    localStorage.removeItem('rol_usuario');
    localStorage.removeItem('nombre_usuario');
    localStorage.removeItem('clinica_id');
    localStorage.removeItem('paciente_id');
    this.router.navigate(['/']);
  }

  // Detalle de Cita, WhatsApp y Expediente rápido
  abrirDetalleCita(cita: any, event?: Event) {
    if (event) event.stopPropagation();
    this.citaSeleccionada = cita;
    this.mostrarModalDetalleCita = true;
    this.cdr.detectChanges();
  }

  obtenerTelefonoCita(cita: any): string {
    if (!cita) return '';
    if (cita.telefonoPaciente && String(cita.telefonoPaciente).trim()) return String(cita.telefonoPaciente).trim();
    const pac = this.directorioPacientes.find(p => Number(p.id) === Number(cita.pacienteId));
    return pac?.telefono ? String(pac.telefono).trim() : '';
  }

  private formatearTelefonoWhatsApp(telefono: string): string {
    const digitos = (telefono || '').replace(/\D/g, '');
    if (!digitos) return '';
    return digitos.length === 10 ? `52${digitos}` : digitos;
  }

  generarLinkWhatsAppCita(cita: any): string {
    const tel = this.formatearTelefonoWhatsApp(this.obtenerTelefonoCita(cita));
    if (!tel) return '';
    const fechaTxt = new Date(cita.fechaHoraSegura || cita.fechaHora).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
    return `https://wa.me/${tel}?text=${encodeURIComponent(`Hola ${cita.pacienteNombre}, te contactamos de ${this.configClinica.nombre} para confirmar tu cita del ${fechaTxt} con ${cita.nombreDoctor}. ¿Nos confirmas tu asistencia?`)}`;
  }

  generarLinkWhatsAppPaciente(paciente: any): string {
    const tel = this.formatearTelefonoWhatsApp(paciente?.telefono || '');
    if (!tel) return '';
    return `https://wa.me/${tel}?text=${encodeURIComponent(`Hola ${paciente.nombreCompleto || paciente.nombre}, te saludamos de ${this.configClinica.nombre}.`)}`;
  }

  verExpedienteDesdeCita(cita: any) {
    const pac = this.directorioPacientes.find(p => Number(p.id) === Number(cita?.pacienteId));
    if (!pac) {
      Swal.fire('Paciente no encontrado', 'No se encontró el expediente completo en el directorio.', 'info');
      return;
    }
    this.mostrarModalDetalleCita = false;
    this.abrirExpedientePaciente(pac);
  }

  abrirExpedientePaciente(paciente: any) {
    this.pacienteExpediente = { ...paciente };
    this.expedienteNotas = [];
    this.mostrarModalExpedientePaciente = true;

    if (!this.permisos.verHistorial) {
      this.cargandoExpediente = false;
      this.cdr.detectChanges();
      return;
    }

    this.cargandoExpediente = true;
    this.cdr.detectChanges();

    if (this.isOffline || !navigator.onLine) {
      this.expedienteNotas = this.consultasRealizadas.filter(c => Number(c.pacienteId) === Number(paciente.id));
      this.cargandoExpediente = false;
      this.cdr.detectChanges();
      return;
    }

    this.http.get<any[]>(`${this.apiNotas}/historial/${paciente.id}`).subscribe({
      next: (notas) => {
        const remotas = (Array.isArray(notas) ? notas : []).map(n => ({
          ...n,
          pacienteNombre: n.nombrePaciente || paciente.nombreCompleto,
          fechaConsultaSegura: n.fechaRegistro,
          pendienteSync: false
        }));
        const locales = this.consultasRealizadas.filter(c => c.pendienteSync && Number(c.pacienteId) === Number(paciente.id));
        this.expedienteNotas = [...locales, ...remotas];
        this.cargandoExpediente = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.expedienteNotas = this.consultasRealizadas.filter(c => Number(c.pacienteId) === Number(paciente.id));
        this.cargandoExpediente = false;
        this.cdr.detectChanges();
      }
    });
  }

  abrirDetalleConsulta(consulta: any) {
    this.consultaSeleccionada = consulta;
    this.mostrarModalDetalleConsulta = true;
    this.cdr.detectChanges();
  }

  // Agenda y Citas
  seleccionarDoctorAgenda(doctorId: number) {
    this.doctorFiltroAgenda = doctorId;
    this.filtrarAgendaPorDia(this.fechaFiltroAgenda);
    this.generarCalendario();
  }

  filtrarAgendaPorDia(fecha: string) {
    this.fechaFiltroAgenda = fecha;
    this.citasFiltradasAgenda = this.todasLasCitas.filter(
      c => c.fechaLocalISO === fecha && (this.doctorFiltroAgenda === 0 || Number(c.doctorId) === Number(this.doctorFiltroAgenda))
    );
  }

  aceptarCita(cita: any) {
    if (!cita?.id || cita.pendienteSync || !this.permisos.aceptarCitas) return;
    this.http.put<any>(`${this.apiCitas}/${cita.id}/aceptar`, {}).subscribe({
      next: (res) => {
        cita.estado = 'Agendada';
        if (this.citaSeleccionada?.id === cita.id) this.citaSeleccionada = { ...this.citaSeleccionada, estado: 'Agendada' };
        this.cargarCitas();
        this.cdr.detectChanges();
        Swal.fire({ title: 'Cita aceptada', text: res?.mensaje || 'La cita quedó confirmada.', icon: 'success', timer: 1400, showConfirmButton: false });
      },
      error: (err) => Swal.fire('Error', extraerMensajeError(err, 'No se pudo aceptar la cita.'), 'error')
    });
  }

  abrirModalAgendarCita() {
    this.nuevaCitaForm = {
      pacienteId: this.directorioPacientes.length ? this.directorioPacientes[0].id : 0,
      doctorId: this.doctorFiltroAgenda > 0 ? this.doctorFiltroAgenda : (this.listaDoctores.length ? this.listaDoctores[0].id : (this.doctorActual.id || 1)),
      fecha: this.fechaFiltroAgenda || this.fechaHoyISO,
      hora: '',
      duracion: 30,
      motivoConsulta: '',
      notasRecepcion: ''
    };
    this.seleccionarPrimerHorarioLibreAgenda();
    this.mostrarModalCita = true;
  }

  private encolarCitaOffline(payloadCita: any, mostrarAlerta: boolean = true): number {
    const pac = this.directorioPacientes.find(p => Number(p.id) === Number(payloadCita.pacienteId));
    const doc = this.listaPersonal.find(u => Number(u.id) === Number(payloadCita.doctorId));
    const tempId = -Date.now() - Math.floor(Math.random() * 1000);

    this.colaCitasOffline.push({
      tempId,
      payload: payloadCita,
      meta: {
        pacienteNombre: pac?.nombreCompleto || 'Paciente',
        curpPaciente: pac?.curp || '',
        telefonoPaciente: pac?.telefono || '',
        nombreDoctor: doc?.nombre || this.doctorActual.nombre,
        rolDoctor: doc?.rol || 'Doctor',
        colorDoctor: this.obtenerColorDoctor(payloadCita.doctorId, doc?.colorAgenda)
      }
    });
    this.guardarColasOffline();
    this.combinarCitasConOffline();

    if (mostrarAlerta) {
      this.mostrarModalCita = false;
      Swal.fire({ title: '⏳ Cita guardada sin conexión', text: 'Se subirá automáticamente al reconectar.', icon: 'info', timer: 2500, showConfirmButton: false });
    }
    return tempId;
  }

  guardarNuevaCita() {
    if (this.esDiaCerrado(this.nuevaCitaForm.fecha)) {
      Swal.fire('Día cerrado', 'La clínica permanece cerrada esa fecha. Selecciona otro día.', 'warning');
      return;
    }
    if (!this.nuevaCitaForm.pacienteId || !this.nuevaCitaForm.fecha || !this.nuevaCitaForm.hora || !this.nuevaCitaForm.motivoConsulta) {
      Swal.fire('Datos incompletos', 'Selecciona paciente, fecha, un horario disponible y motivo de consulta.', 'warning');
      return;
    }

    const duracion = [30, 60, 120].includes(Number(this.nuevaCitaForm.duracion)) ? Number(this.nuevaCitaForm.duracion) : 30;
    const fechaHoraISO = new Date(`${this.nuevaCitaForm.fecha}T${this.nuevaCitaForm.hora}:00`).toISOString();
    const notaBase = (this.nuevaCitaForm.notasRecepcion || 'Agendada desde panel').trim();

    const payloadCita = {
      pacienteId: Number(this.nuevaCitaForm.pacienteId),
      doctorId: Number(this.nuevaCitaForm.doctorId),
      fechaHora: fechaHoraISO,
      motivoConsulta: this.nuevaCitaForm.motivoConsulta.trim(),
      estado: 'Agendada',
      notasRecepcion: notaBase.includes(`[${duracion} min]`) ? notaBase : `[${duracion} min] ${notaBase}`
    };

    if (this.isOffline || !navigator.onLine) {
      this.isOffline = true;
      this.encolarCitaOffline(payloadCita, true);
      return;
    }

    this.http.post(this.apiCitas, payloadCita).subscribe({
      next: () => {
        this.mostrarModalCita = false;
        Swal.fire({ title: 'Cita Agendada', icon: 'success', timer: 1500, showConfirmButton: false });
        this.cargarDatosReales();
      },
      error: (err) => {
        if (this.esErrorDeRed(err)) { this.isOffline = true; this.encolarCitaOffline(payloadCita, true); }
        else Swal.fire('No se pudo agendar', extraerMensajeError(err, 'No se pudo registrar la cita.'), 'error');
      }
    });
  }

  cancelarCita(cita: any) {
    if (cita.pendienteSync) { this.eliminarCita(cita.id); return; }
    Swal.fire({
      title: 'Cancelar cita',
      html: `<p style="font-size:0.9rem;color:#475569;margin-bottom:0.5rem;">Paciente: <strong>${cita.pacienteNombre}</strong></p>`,
      input: 'textarea',
      inputLabel: 'Motivo / nota de cancelación (obligatorio)',
      inputPlaceholder: 'Ej. El paciente avisó que no puede asistir...',
      showCancelButton: true,
      confirmButtonColor: '#d97706',
      confirmButtonText: 'Confirmar cancelación',
      cancelButtonText: 'Volver',
      inputValidator: (v) => (!v || !v.trim()) ? 'Escribe una nota o razón de cancelación.' : null
    }).then(r => {
      if (!r.isConfirmed) return;
      const motivo = String(r.value).trim();
      this.http.put<any>(`${this.apiCitas}/${cita.id}/cancelar`, { motivo }).subscribe({
        next: (resp) => {
          cita.estado = 'Cancelada';
          cita.motivoCancelacion = resp?.motivoCancelacion || motivo;
          if (this.citaSeleccionada?.id === cita.id) this.citaSeleccionada = { ...cita };
          this.cdr.detectChanges();
          Swal.fire({ title: 'Cita Cancelada', icon: 'success', timer: 1400, showConfirmButton: false });
          this.cargarDatosReales();
        },
        error: (err) => Swal.fire('Error', extraerMensajeError(err, 'No se pudo cancelar la cita.'), 'error')
      });
    });
  }

  eliminarCita(id: number) {
    if (!this.permisos.eliminarCitas && id >= 0) return;
    Swal.fire({
      title: '¿Eliminar cita?',
      text: id < 0 ? 'Se eliminará esta cita local pendiente de subir.' : 'Se eliminará permanentemente de la agenda.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Eliminar'
    }).then(r => {
      if (!r.isConfirmed) return;
      if (id < 0) {
        this.colaCitasOffline = this.colaCitasOffline.filter(c => c.tempId !== id);
        this.guardarColasOffline();
        this.combinarCitasConOffline();
        Swal.fire({ title: 'Cita local eliminada', icon: 'success', timer: 1000, showConfirmButton: false });
        return;
      }
      this.http.delete(`${this.apiCitas}/${id}`).subscribe({
        next: () => {
          if (this.citaSeleccionada?.id === id) this.mostrarModalDetalleCita = false;
          Swal.fire({ title: 'Cita Eliminada', icon: 'success', timer: 1000, showConfirmButton: false });
          this.cargarDatosReales();
        },
        error: (err) => Swal.fire('Error', extraerMensajeError(err, 'No se pudo eliminar la cita.'), 'error')
      });
    });
  }

  // Consulta Médica y Receta
  limpiarSignosVitales(motivoPorDefecto: string = '') {
    this.signosVitales = {
      motivoConsulta: motivoPorDefecto,
      frecuenciaCardiaca: '80 lpm',
      frecuenciaRespiratoria: '18 rpm',
      temperatura: 36.6,
      saturacionOxigeno: '98%',
      peso: null, talla: null, imc: null,
      exploracionFisica: '', diagnostico: '', codigoCIE10: '',
      planTerapeutico: '', recetaMedicamentos: '', estudiosAuxiliares: '',
      fechaProximaCita: '', horaProximaCita: '', duracionProximaCita: 30
    };
  }

  private cargarHistorialPacienteEnConsulta(pacienteId: number) {
    if (this.isOffline || !navigator.onLine) {
      this.historialPacienteActual = this.consultasRealizadas.filter(c => Number(c.pacienteId) === Number(pacienteId));
      this.cdr.detectChanges();
      return;
    }
    this.http.get<any[]>(`${this.apiNotas}/historial/${pacienteId}`).subscribe({
      next: (notas) => {
        const remotas = notas.map(n => ({ ...n, pacienteNombre: n.nombrePaciente, fechaConsultaSegura: n.fechaRegistro, pendienteSync: false }));
        const locales = this.consultasRealizadas.filter(c => c.pendienteSync && Number(c.pacienteId) === Number(pacienteId));
        this.historialPacienteActual = [...locales, ...remotas];
        this.cdr.detectChanges();
      },
      error: () => {
        this.historialPacienteActual = this.consultasRealizadas.filter(c => Number(c.pacienteId) === Number(pacienteId));
        this.cdr.detectChanges();
      }
    });
  }

  iniciarConsultaDesdeCita(cita: any) {
    if (!this.permisos.verConsulta) return;
    if (cita.estado === 'Completada') { Swal.fire('Cita ya atendida', 'Esta cita ya tiene una nota médica registrada.', 'info'); return; }
    if (cita.estado === 'Cancelada') { Swal.fire('Cita cancelada', 'No se puede iniciar consulta en una cita cancelada.', 'warning'); return; }

    const esCitaAjena = Number(cita.doctorId) > 0 && Number(cita.doctorId) !== Number(this.doctorActual.id);
    if (esCitaAjena && !this.permisos.esAdmin) {
      Swal.fire('Cita de otro especialista', `Esta cita está asignada a ${cita.nombreDoctor || 'otro médico'}.`, 'warning');
      return;
    }
    if (esCitaAjena && this.permisos.esAdmin) {
      Swal.fire({
        title: 'Cita asignada a otro médico',
        text: `Esta cita pertenece a ${cita.nombreDoctor || 'otro especialista'}. ¿Deseas atenderla tú?`,
        icon: 'question', showCancelButton: true, confirmButtonColor: '#2563eb',
        confirmButtonText: 'Sí, atender yo', cancelButtonText: 'Cancelar'
      }).then(r => { if (r.isConfirmed) this.abrirConsultaDeCita(cita); });
      return;
    }
    this.abrirConsultaDeCita(cita);
  }

  private abrirConsultaDeCita(cita: any) {
    const pac = this.directorioPacientes.find(p => Number(p.id) === Number(cita.pacienteId));
    if (!pac) { Swal.fire('Aviso', 'No se encontró el expediente base del paciente.', 'warning'); return; }
    this.mostrarModalDetalleCita = false;
    this.pacienteEnConsulta = { ...pac, citaIdActiva: cita.id };
    this.alergiasOriginalesConsulta = pac.alergias || 'Ninguna';
    this.cargarHistorialPacienteEnConsulta(pac.id);
    this.limpiarSignosVitales(cita.motivoConsulta || cita.motivo || 'Consulta programada');
    this.activeTab = 'consulta';
    this.cdr.detectChanges();
  }

  iniciarConsultaDesdePaciente(pac: any) {
    if (!this.permisos.verConsulta) return;
    this.mostrarModalExpedientePaciente = false;
    this.pacienteEnConsulta = { ...pac, citaIdActiva: null };
    this.alergiasOriginalesConsulta = pac.alergias || 'Ninguna';
    this.cargarHistorialPacienteEnConsulta(pac.id);
    this.limpiarSignosVitales('Revisión médica general');
    this.activeTab = 'consulta';
    this.cdr.detectChanges();
  }

  terminarConsulta() {
    this.pacienteEnConsulta = null;
    this.mostrarModalProximaCita = false;
  }

  private construirPayloadAlergiasSiCambio(): { pacienteId: number; payload: any } | null {
    const alergiasActuales = (this.pacienteEnConsulta.alergias || 'Ninguna').trim();
    if (alergiasActuales === this.alergiasOriginalesConsulta) return null;
    const payloadPac: any = {
      id: this.pacienteEnConsulta.id,
      fotoUrl: this.pacienteEnConsulta.fotoUrl || null,
      nombre: this.pacienteEnConsulta.nombre,
      apellidos: this.pacienteEnConsulta.apellidos,
      curp: this.pacienteEnConsulta.curp,
      sexo: this.pacienteEnConsulta.sexo,
      fechaNacimiento: this.construirFechaSoloDiaISO(this.pacienteEnConsulta.fechaNacimiento),
      direccion: this.pacienteEnConsulta.direccion || null,
      telefono: this.pacienteEnConsulta.telefono || null,
      contactoEmergencia: this.pacienteEnConsulta.contactoEmergencia || null,
      antecedentesHeredoFamiliares: this.pacienteEnConsulta.antecedentesHeredoFamiliares || 'Negados',
      antecedentesPatologicos: this.pacienteEnConsulta.antecedentesPatologicos || 'Negados',
      alergias: alergiasActuales,
      antecedentesNoPatologicos: this.pacienteEnConsulta.antecedentesNoPatologicos || 'Negados'
    };
    if (this.pacienteEnConsulta.fechaRegistro) payloadPac.fechaRegistro = this.pacienteEnConsulta.fechaRegistro;
    return { pacienteId: this.pacienteEnConsulta.id, payload: payloadPac };
  }

  private construirPayloadNota(citaId: number) {
    return {
      pacienteId: Number(this.pacienteEnConsulta.id),
      citaId: Number(citaId),
      doctorId: Number(this.doctorActual.id || 1),
      motivoConsulta: this.signosVitales.motivoConsulta,
      frecuenciaCardiaca: this.signosVitales.frecuenciaCardiaca,
      frecuenciaRespiratoria: this.signosVitales.frecuenciaRespiratoria,
      temperatura: this.signosVitales.temperatura ? Number(this.signosVitales.temperatura) : null,
      saturacionOxigeno: this.signosVitales.saturacionOxigeno,
      peso: this.signosVitales.peso ? Number(this.signosVitales.peso) : null,
      talla: this.signosVitales.talla ? Number(this.signosVitales.talla) : null,
      imc: this.signosVitales.imc ? Number(this.signosVitales.imc) : null,
      exploracionFisica: this.signosVitales.exploracionFisica || 'Sin hallazgos anormales',
      diagnostico: this.signosVitales.diagnostico,
      codigoCIE10: this.signosVitales.codigoCIE10 || 'Z00.0',
      planTerapeutico: this.signosVitales.planTerapeutico,
      recetaMedicamentos: this.signosVitales.recetaMedicamentos || '',
      estudiosAuxiliares: this.signosVitales.estudiosAuxiliares || 'Ninguno'
    };
  }

  private construirPayloadProximaCita(offline: boolean) {
    const durProx = [30, 60, 120].includes(Number(this.signosVitales.duracionProximaCita)) ? Number(this.signosVitales.duracionProximaCita) : 30;
    return {
      pacienteId: Number(this.pacienteEnConsulta.id),
      doctorId: Number(this.doctorActual.id || 1),
      fechaHora: new Date(`${this.signosVitales.fechaProximaCita}T${this.signosVitales.horaProximaCita || '09:00'}:00`).toISOString(),
      motivoConsulta: 'Cita de seguimiento: ' + this.signosVitales.diagnostico,
      estado: 'Agendada',
      notasRecepcion: offline ? `[${durProx} min] Seguimiento agendado sin conexión` : `[${durProx} min] Seguimiento agendado al finalizar consulta`
    };
  }

  private guardarConsultaOffline() {
    const citaIdOriginal = this.pacienteEnConsulta.citaIdActiva ?? null;
    const necesitaCitaExpress = !citaIdOriginal;
    const payloadAlergias = this.construirPayloadAlergiasSiCambio();
    if (payloadAlergias) {
      const pacLocal = this.directorioPacientes.find(p => Number(p.id) === Number(this.pacienteEnConsulta.id));
      if (pacLocal) pacLocal.alergias = payloadAlergias.payload.alergias;
    }

    this.colaConsultasOffline.push({
      tempId: -Date.now() - Math.floor(Math.random() * 1000),
      citaIdOriginal,
      necesitaCitaExpress,
      citaExpressPayload: necesitaCitaExpress ? {
        pacienteId: Number(this.pacienteEnConsulta.id),
        doctorId: Number(this.doctorActual.id || 1),
        fechaHora: new Date().toISOString(),
        motivoConsulta: this.signosVitales.motivoConsulta,
        estado: 'Agendada',
        notasRecepcion: 'Consulta directa en consultorio (modo sin conexión)'
      } : null,
      payloadNota: this.construirPayloadNota(citaIdOriginal || 0),
      payloadAlergias,
      meta: { pacienteNombre: this.pacienteEnConsulta.nombreCompleto, nombreDoctor: this.doctorActual.nombre, fechaRegistro: new Date().toISOString() }
    });
    this.guardarColasOffline();

    if (this.signosVitales.fechaProximaCita) this.encolarCitaOffline(this.construirPayloadProximaCita(true), false);
    this.combinarCitasConOffline();
    this.combinarNotasConOffline();

    Swal.fire({ title: '⏳ Consulta guardada sin conexión', text: 'Se subirá automáticamente al reconectar.', icon: 'info', timer: 2800, showConfirmButton: false });
    this.terminarConsulta();
    if (!this.isOffline && navigator.onLine) this.sincronizarPendientes();
  }

  guardarConsultaCompleta() {
    if (!this.signosVitales.motivoConsulta || !this.signosVitales.diagnostico || !this.signosVitales.planTerapeutico) {
      Swal.fire('Campos requeridos', 'Motivo de consulta, Diagnóstico y Plan Terapéutico son obligatorios.', 'warning');
      return;
    }
    if (this.signosVitales.fechaProximaCita && (!this.signosVitales.horaProximaCita || this.esDiaCerrado(this.signosVitales.fechaProximaCita))) {
      Swal.fire('Sin horario disponible', 'Elige una fecha abierta y una hora libre para la próxima cita.', 'warning');
      return;
    }

    const citaEsOffline = this.pacienteEnConsulta.citaIdActiva && Number(this.pacienteEnConsulta.citaIdActiva) < 0;
    if (this.isOffline || !navigator.onLine || citaEsOffline) {
      if (!navigator.onLine) this.isOffline = true;
      this.guardarConsultaOffline();
      return;
    }

    const alergiasCambio = this.construirPayloadAlergiasSiCambio();
    if (alergiasCambio) {
      this.http.put(`${this.apiPacientes}/${alergiasCambio.pacienteId}`, alergiasCambio.payload).subscribe({ error: () => {} });
    }

    if (!this.pacienteEnConsulta.citaIdActiva) {
      this.http.post<any>(this.apiCitas, {
        pacienteId: this.pacienteEnConsulta.id,
        doctorId: this.doctorActual.id || 1,
        fechaHora: new Date().toISOString(),
        motivoConsulta: this.signosVitales.motivoConsulta,
        estado: 'Agendada',
        notasRecepcion: 'Consulta directa en consultorio'
      }).subscribe({
        next: (citaCreada) => this.enviarNotaMedicaAlServidor(citaCreada.id),
        error: (err) => {
          if (this.esErrorDeRed(err)) { this.isOffline = true; this.guardarConsultaOffline(); }
          else Swal.fire('Error', extraerMensajeError(err, 'No se pudo generar el folio de cita.'), 'error');
        }
      });
    } else {
      this.enviarNotaMedicaAlServidor(this.pacienteEnConsulta.citaIdActiva);
    }
  }

  private enviarNotaMedicaAlServidor(citaId: number) {
    this.http.post(this.apiNotas, this.construirPayloadNota(citaId)).subscribe({
      next: () => {
        if (this.signosVitales.fechaProximaCita) {
          const proxCita = this.construirPayloadProximaCita(false);
          this.http.post(this.apiCitas, proxCita).subscribe({
            next: () => {
              Swal.fire({ title: '¡Consulta y Seguimiento Guardados!', icon: 'success', timer: 1800, showConfirmButton: false });
              this.finalizarYRecargarTodo();
            },
            error: (err) => {
              if (this.esErrorDeRed(err)) { this.isOffline = true; this.encolarCitaOffline(proxCita, false); }
              Swal.fire('Expediente guardado con aviso', `Nota guardada, seguimiento pendiente: ${extraerMensajeError(err, 'Conflicto de horario')}`, 'warning');
              this.finalizarYRecargarTodo();
            }
          });
        } else {
          Swal.fire({ title: '¡Expediente Guardado!', icon: 'success', timer: 1800, showConfirmButton: false });
          this.finalizarYRecargarTodo();
        }
      },
      error: (err) => {
        if (this.esErrorDeRed(err)) { this.isOffline = true; this.guardarConsultaOffline(); }
        else Swal.fire('Error', extraerMensajeError(err, 'Ocurrió un problema al guardar la nota médica.'), 'error');
      }
    });
  }

  finalizarYRecargarTodo() {
    this.terminarConsulta();
    this.cargarDatosReales();
  }

  // Calendario Visual
  imprimirReceta() { window.print(); }

  generarCalendario() {
    const year = this.mesDesplegado.getFullYear();
    const month = this.mesDesplegado.getMonth();
    this.mesActualTitulo = `${this.nombresMeses[month]} ${year}`;
    this.diasCalendario = [];
    const primerDia = new Date(year, month, 1).getDay();
    const diasEnMes = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < primerDia; i++) {
      this.diasCalendario.push({ numero: '', inactivo: true, cerrado: false, citas: [], fechaCompleta: '' });
    }
    for (let i = 1; i <= diasEnMes; i++) {
      const fechaStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      this.diasCalendario.push({
        numero: i,
        inactivo: false,
        cerrado: this.esDiaCerrado(fechaStr),
        citas: this.todasLasCitas.filter(c => c.fechaLocalISO === fechaStr && (this.doctorFiltroAgenda === 0 || Number(c.doctorId) === Number(this.doctorFiltroAgenda))),
        fechaCompleta: fechaStr
      });
    }
  }

  mesAnterior() { this.mesDesplegado.setMonth(this.mesDesplegado.getMonth() - 1); this.generarCalendario(); }
  mesSiguiente() { this.mesDesplegado.setMonth(this.mesDesplegado.getMonth() + 1); this.generarCalendario(); }
  cerrarModalCita() { this.mostrarModalCita = false; }
}