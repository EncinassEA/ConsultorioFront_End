import { Component, OnInit, HostListener, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '../../core/config/api.config';

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inicio.component.html',
  styleUrls: ['./inicio.component.scss']
})
export class InicioComponent implements OnInit {
  private apiBase = API_BASE_URL;

  // Estado de sesión en la landing
  usuarioLogueado: { nombre: string; correo: string; rol: string } | null = null;

  // Estadísticas reales desde Neon
  statsReales = {
    totalClinicas: 0,
    totalPacientes: 0,
    totalConsultas: 0,
    totalEspecialistas: 0
  };

  // Modal de Login / Registro de Paciente
  mostrarModalLogin: boolean = false;
  modoAuth: 'login' | 'registro' = 'login';
  credenciales = { correo: '', password: '' };
  registroPaciente = {
    nombre: '',
    apellidos: '',
    curp: '',
    sexo: 'Masculino',
    fechaNacimiento: '',
    telefono: '',
    correo: '',
    password: ''
  };
  cargandoLogin: boolean = false;

  // Paso 2 OTP: Verificación de correo para Paciente
  pasoVerificacionPaciente: boolean = false;
  codigoPaciente: string = '';
  verificandoCodigoPaciente: boolean = false;

  // Visibilidad de contraseñas (ojito)
  verPasswordLogin: boolean = false;
  verPasswordRegistro: boolean = false;
  verPasswordClinica: boolean = false;

  // Modal de Registro de Nueva Clínica (Planes SaaS + RFC + Logo PNG/JPG)
  mostrarModalRegistroClinica: boolean = false;
  cargandoClinica: boolean = false;
  arrastrandoLogoRegistro: boolean = false;
  subiendoLogoRegistro: boolean = false;
  registroClinica = {
    nombreClinica: '',
    rfc: '',
    logo: '',
    direccion: '',
    telefono: '',
    descripcion: '',
    plan: 'Basico',
    nombreAdmin: '',
    correoAdmin: '',
    passwordAdmin: ''
  };

  // Paso 2 OTP: Verificación de correo para Clínica
  pasoVerificacionClinica: boolean = false;
  codigoClinica: string = '';
  verificandoCodigoClinica: boolean = false;

  // ================= PORTAL DEL PACIENTE =================
  mostrarPortalPaciente: boolean = false;
  tabPortalPaciente: 'citas' | 'historial' | 'perfil' = 'citas';
  cargandoPortal: boolean = false;
  guardandoPerfil: boolean = false;
  misCitas: any[] = [];
  miHistorial: any[] = [];
  miPerfilForm: any = {
    nombre: '',
    apellidos: '',
    curp: '',
    sexo: 'Masculino',
    fechaNacimiento: '',
    telefono: '',
    direccion: '',
    contactoEmergencia: '',
    alergias: 'Ninguna'
  };

  // ================= BUSCADOR + SELECTOR DE ESPECIALIDADES =================
  terminoBusqueda: string = '';
  especialidadSeleccionada: string = '';
  iconoEspecialidadSeleccionada: string = '🩺';
  mostrarSelectorEspecialidades: boolean = false;
  filtroDropdownEspecialidad: string = '';
  ciudadFija: string = 'Ciudad Obregón, Son.';

  especialidadesDisponibles: { nombre: string; icono: string; totalClinicas: number }[] = [];

  private temasTarjetas = ['blue-theme', 'teal-theme', 'purple-theme', 'orange-theme'];

  consultorios: any[] = [];
  consultoriosFiltrados: any[] = [];

 beneficiosPacientes = [
    { titulo: 'Agenda 24/7', desc: 'Reserva tu cita en cualquier momento, sin esperar a que abran la clínica.', icono: 'schedule' },
    { titulo: 'Historial Digital', desc: 'Tus recetas y diagnósticos guardados de forma segura en tu celular.', icono: 'smartphone' },
    { titulo: 'Cero Filas', desc: 'Llega directo a tu consulta. El sistema avisa cuando es tu turno real.', icono: 'directions_walk' },
    { titulo: 'Especialistas Certificados', desc: 'Verificamos las cédulas de todos los médicos en nuestra plataforma.', icono: 'verified' }
  ];

  planesSaaS = [
    {
      id: 'Basico',
      nombre: 'Plan Básico',
      precio: '$499',
      periodo: '/mes',
      badge: 'Ideal para empezar',
      destacado: false,
      limite: 'Hasta 3 especialidades',
      beneficios: [
        'Perfil público personalizado de tu clínica',
        'Hasta 3 áreas o especialidades activas',
        'Agenda multi-médico con colores',
        'Expediente clínico NOM-004 y recetas',
        'Modo PWA sin conexión (Offline)'
      ]
    },
    {
      id: 'Profesional',
      nombre: 'Plan Profesional',
      precio: '$999',
      periodo: '/mes',
      badge: 'Más popular',
      destacado: true,
      limite: 'Hasta 6 especialidades',
      beneficios: [
        'Todo lo incluido en el Plan Básico',
        'Hasta 6 especialidades simultáneas',
        'Control de inventario y alertas de stock',
        'Gestión de personal y recepción',
        'Sincronización con app móvil para pacientes'
      ]
    },
    {
      id: 'Empresarial',
      nombre: 'Plan Empresarial',
      precio: '$1,999',
      periodo: '/mes',
      badge: 'Clínicas grandes',
      destacado: false,
      limite: 'Hasta 15 especialidades',
      beneficios: [
        'Todo lo incluido en el Plan Profesional',
        'Hasta 15 especialidades y áreas médicas',
        'Múltiples doctores y recepcionistas',
        'Exportación de historial clínico (CSV)',
        'Soporte prioritario e integración de mapa'
      ]
    }
  ];

  constructor(
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  get esPaciente(): boolean {
    return !!this.usuarioLogueado && this.usuarioLogueado.rol.toLowerCase() === 'paciente';
  }

  get esSuperAdmin(): boolean {
    return !!this.usuarioLogueado && this.usuarioLogueado.rol.toLowerCase() === 'superadmin';
  }

  get especialidadesFiltradasDropdown() {
    const t = this.filtroDropdownEspecialidad.trim().toLowerCase();
    if (!t) return this.especialidadesDisponibles;
    return this.especialidadesDisponibles.filter(e => e.nombre.toLowerCase().includes(t));
  }

  get citasActivasPaciente() {
    return this.misCitas.filter(c => c.estado === 'Pendiente' || c.estado === 'Agendada');
  }

  get citasPasadasPaciente() {
    return this.misCitas.filter(c => c.estado !== 'Pendiente' && c.estado !== 'Agendada');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.specialty-picker-group')) {
      this.mostrarSelectorEspecialidades = false;
    }
  }

  ngOnInit() {
    this.cargarSesionActual();
    this.cargarClinicasPublicas();
    this.cargarEstadisticasPublicas();
  }

  // ================= VALIDACIÓN DE CONTRASEÑA SEGURA =================
  evaluarPassword(pwd: string) {
    const valor = pwd || '';
    return {
      minLength: valor.length >= 8,
      mayuscula: /[A-ZÁÉÍÓÚÑ]/.test(valor),
      minuscula: /[a-záéíóúñ]/.test(valor),
      numero: /\d/.test(valor),
      especial: /[^A-Za-zÁÉÍÓÚáéíóúÑñ0-9\s]/.test(valor)
    };
  }

  esPasswordSegura(pwd: string): boolean {
    const r = this.evaluarPassword(pwd);
    return r.minLength && r.mayuscula && r.minuscula && r.numero && r.especial;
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

  private cargarSesionActual() {
    const token = localStorage.getItem('token_medical_staff');
    if (!token) {
      this.usuarioLogueado = null;
      return;
    }

    const payload = this.decodificarJwt(token);
    const rol =
      payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ||
      payload['role'] ||
      localStorage.getItem('rol_usuario') ||
      '';
    const nombre =
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
      payload['name'] ||
      localStorage.getItem('nombre_usuario') ||
      localStorage.getItem('correo_usuario') ||
      'Usuario';
    const correo =
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] ||
      payload['email'] ||
      localStorage.getItem('correo_usuario') ||
      '';

    if (rol) {
      this.usuarioLogueado = { nombre, correo, rol };
    }
  }

  private guardarSesionDesdeToken(tokenLimpio: string, correoFallback: string) {
    localStorage.setItem('token_medical_staff', tokenLimpio);
    localStorage.setItem('correo_usuario', correoFallback);

    const payload = this.decodificarJwt(tokenLimpio);
    const rol =
      payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ||
      payload['role'] ||
      'Doctor';
    const nombre =
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
      payload['name'] ||
      correoFallback;
    const clinicaId = Number(payload['ClinicaId'] || 0);
    const pacienteId = Number(payload['PacienteId'] || 0);

    localStorage.setItem('rol_usuario', rol);
    localStorage.setItem('nombre_usuario', nombre);
    if (clinicaId > 0) localStorage.setItem('clinica_id', String(clinicaId));
    if (pacienteId > 0) localStorage.setItem('paciente_id', String(pacienteId));

    this.usuarioLogueado = { nombre, correo: correoFallback, rol };
    return { rol, nombre, clinicaId, pacienteId };
  }

  cargarEstadisticasPublicas() {
    this.http.get<any>(`${this.apiBase}/Clinicas/estadisticas-publicas`).subscribe({
      next: (res) => {
        if (res) {
          this.statsReales = {
            totalClinicas: res.totalClinicas ?? 0,
            totalPacientes: res.totalPacientes ?? 0,
            totalConsultas: res.totalConsultas ?? 0,
            totalEspecialistas: res.totalEspecialistas ?? 0
          };
          if (Array.isArray(res.especialidadesDisponibles) && res.especialidadesDisponibles.length > 0) {
            this.especialidadesDisponibles = res.especialidadesDisponibles;
          }
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  cargarClinicasPublicas() {
    this.http.get<any[]>(`${this.apiBase}/Clinicas/publicas`).subscribe({
      next: (lista) => {
        if (Array.isArray(lista)) {
          this.consultorios = lista.map((c, idx) => {
            const listaEsp = Array.isArray(c.especialidades)
              ? c.especialidades.map((e: any) => ({
                  id: e.id,
                  nombre: e.nombre,
                  icono: e.icono || '🩺',
                  estado: e.estado || 'Activa'
                }))
              : [];

            return {
              id: c.id,
              nombre: c.nombre || 'Clínica Médica',
              direccion: c.direccion || 'Ciudad Obregón, Sonora',
              telefono: c.telefono || '',
              descripcion: c.descripcion || 'Atención médica profesional y citas digitales.',
              especialidades: listaEsp,
              totalEspecialistas: c.totalEspecialistas ?? 0,
              estado: 'Abierto',
              theme: this.temasTarjetas[idx % this.temasTarjetas.length],
              icono: c.logo || '🏥'
            };
          });

          if (!this.statsReales.totalClinicas) {
            this.statsReales.totalClinicas = this.consultorios.length;
          }

          if (!this.especialidadesDisponibles.length) {
            const mapa = new Map<string, { nombre: string; icono: string; totalClinicas: number }>();
            this.consultorios.forEach(cl => {
              cl.especialidades.forEach((e: any) => {
                const key = (e.nombre || '').trim().toLowerCase();
                if (!key) return;
                if (mapa.has(key)) {
                  mapa.get(key)!.totalClinicas++;
                } else {
                  mapa.set(key, { nombre: e.nombre.trim(), icono: e.icono || '🩺', totalClinicas: 1 });
                }
              });
            });
            this.especialidadesDisponibles = Array.from(mapa.values());
          }
        }
        this.aplicarFiltrosClinicas(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.consultorios = [];
        this.consultoriosFiltrados = [];
        this.cdr.detectChanges();
      }
    });
  }

  esUrlImagen(valor: string | null | undefined): boolean {
    if (!valor) return false;
    return valor.startsWith('http://') || valor.startsWith('https://') || valor.startsWith('data:image/');
  }

  // ================= SUBIDA DE LOGOTIPO EN REGISTRO DE CLÍNICA =================
  onDragOverLogoRegistro(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.arrastrandoLogoRegistro = true;
  }

  onDragLeaveLogoRegistro(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.arrastrandoLogoRegistro = false;
  }

  onDropLogoRegistro(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.arrastrandoLogoRegistro = false;
    const archivo = event.dataTransfer?.files?.[0];
    if (archivo) this.procesarLogoRegistro(archivo);
  }

  onSelectLogoRegistro(event: Event) {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (archivo) this.procesarLogoRegistro(archivo);
    input.value = '';
  }

  private procesarLogoRegistro(archivo: File) {
    const tiposValidos = ['image/png', 'image/jpeg', 'image/jpg'];
    if (!tiposValidos.includes(archivo.type)) {
      Swal.fire('Formato no permitido', 'Sube una imagen en formato PNG o JPG.', 'warning');
      return;
    }

    if (archivo.size > 5 * 1024 * 1024) {
      Swal.fire('Imagen muy pesada', 'Selecciona una imagen menor a 5 MB.', 'warning');
      return;
    }

    this.subiendoLogoRegistro = true;
    this.cdr.detectChanges();

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 420;
        let width = img.width;
        let height = img.height;

        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0, width, height);

        const formatoSalida = archivo.type === 'image/png' ? 'image/png' : 'image/jpeg';
        this.registroClinica.logo = formatoSalida === 'image/png'
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.86);

        this.subiendoLogoRegistro = false;
        this.cdr.detectChanges();
      };

      img.onerror = () => {
        this.subiendoLogoRegistro = false;
        this.cdr.detectChanges();
        Swal.fire('Error', 'No se pudo leer la imagen seleccionada.', 'error');
      };

      img.src = reader.result as string;
    };

    reader.readAsDataURL(archivo);
  }

  quitarLogoRegistro() {
    this.registroClinica.logo = '';
  }

  // ================= SOLO NÚMEROS EN TELÉFONOS Y CÓDIGO OTP =================
  soloNumeros(event: KeyboardEvent) {
    const teclasPermitidas = ['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (
      teclasPermitidas.includes(event.key) ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    if (!/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  }

  limpiarTelefonoPaciente(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = limpio;
    this.registroPaciente.telefono = limpio;
  }

  limpiarTelefonoClinica(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = limpio;
    this.registroClinica.telefono = limpio;
  }

  limpiarTelefonoPerfil(event: Event) {
    const input = event.target as HTMLInputElement;
    const limpio = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = limpio;
    this.miPerfilForm.telefono = limpio;
  }

  limpiarCodigoOtp(event: Event, tipo: 'paciente' | 'clinica') {
    const input = event.target as HTMLInputElement;
    const limpio = input.value.replace(/\D/g, '').slice(0, 6);
    input.value = limpio;
    if (tipo === 'paciente') this.codigoPaciente = limpio;
    else this.codigoClinica = limpio;
  }

  // ================= FILTROS Y SELECTOR DE ESPECIALIDADES =================
  toggleSelectorEspecialidades(event: Event) {
    event.stopPropagation();
    this.mostrarSelectorEspecialidades = !this.mostrarSelectorEspecialidades;
  }

  seleccionarEspecialidad(esp: { nombre: string; icono: string } | null) {
    if (!esp) {
      this.especialidadSeleccionada = '';
      this.iconoEspecialidadSeleccionada = '🩺';
    } else {
      this.especialidadSeleccionada = esp.nombre;
      this.iconoEspecialidadSeleccionada = esp.icono || '🩺';
    }
    this.mostrarSelectorEspecialidades = false;
    this.filtroDropdownEspecialidad = '';
    this.aplicarFiltrosClinicas(false);
  }

  aplicarFiltroRapido(esp: { nombre: string; icono: string }) {
    if (this.especialidadSeleccionada.toLowerCase() === esp.nombre.toLowerCase()) {
      this.seleccionarEspecialidad(null);
    } else {
      this.seleccionarEspecialidad(esp);
      this.aplicarFiltrosClinicas(true);
    }
  }

  buscarClinica() {
    this.mostrarSelectorEspecialidades = false;
    this.aplicarFiltrosClinicas(true);
  }

  aplicarFiltrosClinicas(hacerScroll: boolean) {
    const t = this.terminoBusqueda.trim().toLowerCase();
    const esp = this.especialidadSeleccionada.trim().toLowerCase();

    this.consultoriosFiltrados = this.consultorios.filter(c => {
      const coincideTexto =
        !t ||
        (c.nombre || '').toLowerCase().includes(t) ||
        (c.direccion || '').toLowerCase().includes(t) ||
        (c.descripcion || '').toLowerCase().includes(t) ||
        (c.especialidades || []).some((e: any) => (e.nombre || '').toLowerCase().includes(t));

      const coincideEsp =
        !esp ||
        (c.especialidades || []).some((e: any) => (e.nombre || '').toLowerCase().includes(esp)) ||
        (c.descripcion || '').toLowerCase().includes(esp);

      return coincideTexto && coincideEsp;
    });

    if (hacerScroll) {
      const seccion = document.getElementById('clinicas');
      if (seccion) seccion.scrollIntoView({ behavior: 'smooth' });
    }
  }

  limpiarFiltros() {
    this.terminoBusqueda = '';
    this.especialidadSeleccionada = '';
    this.iconoEspecialidadSeleccionada = '🩺';
    this.filtroDropdownEspecialidad = '';
    this.consultoriosFiltrados = [...this.consultorios];
  }

  // ================= NAVEGACIÓN =================
  verPerfilClinica(clinica: any) {
    this.router.navigate(['/clinica', clinica.id || 1]);
  }

  irAPlanes() {
    const seccion = document.getElementById('planes');
    if (seccion) seccion.scrollIntoView({ behavior: 'smooth' });
  }

  abrirModalLogin(modo: 'login' | 'registro' = 'login') {
    this.modoAuth = modo;
    this.verPasswordLogin = false;
    this.verPasswordRegistro = false;
    this.pasoVerificacionPaciente = false;
    this.codigoPaciente = '';
    this.mostrarModalLogin = true;
  }

  abrirRegistroClinica(planId: string) {
    this.verPasswordClinica = false;
    this.pasoVerificacionClinica = false;
    this.codigoClinica = '';
    this.registroClinica = {
      nombreClinica: '',
      rfc: '',
      logo: '',
      direccion: '',
      telefono: '',
      descripcion: '',
      plan: planId || 'Basico',
      nombreAdmin: '',
      correoAdmin: '',
      passwordAdmin: ''
    };
    this.mostrarModalRegistroClinica = true;
  }

  irADashboard() {
    this.router.navigate(['/dashboard']);
  }

  irASuperAdmin() {
    this.router.navigate(['/superadmin']);
  }

  cerrarSesionInicio() {
    localStorage.removeItem('token_medical_staff');
    localStorage.removeItem('correo_usuario');
    localStorage.removeItem('rol_usuario');
    localStorage.removeItem('nombre_usuario');
    localStorage.removeItem('clinica_id');
    localStorage.removeItem('paciente_id');
    this.usuarioLogueado = null;
    this.mostrarPortalPaciente = false;
  }

  // ================= PORTAL DEL PACIENTE =================
  abrirPortalPaciente(tab: 'citas' | 'historial' | 'perfil') {
    this.tabPortalPaciente = tab;
    this.mostrarPortalPaciente = true;
    this.cargarDatosTabPortal(tab);
  }

  cambiarTabPortal(tab: 'citas' | 'historial' | 'perfil') {
    this.tabPortalPaciente = tab;
    this.cargarDatosTabPortal(tab);
  }

  private cargarDatosTabPortal(tab: 'citas' | 'historial' | 'perfil') {
    this.cargandoPortal = true;
    this.cdr.detectChanges();

    if (tab === 'citas') {
      this.http.get<any[]>(`${this.apiBase}/Citas/mis-citas`).subscribe({
        next: (lista) => {
          this.misCitas = Array.isArray(lista) ? lista : [];
          this.cargandoPortal = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.misCitas = [];
          this.cargandoPortal = false;
          this.cdr.detectChanges();
          Swal.fire('Error al cargar citas', this.extraerError(err, 'No se pudieron obtener tus citas.'), 'warning');
        }
      });
    } else if (tab === 'historial') {
      this.http.get<any[]>(`${this.apiBase}/NotasMedicas/mi-historial`).subscribe({
        next: (lista) => {
          this.miHistorial = Array.isArray(lista) ? lista : [];
          this.cargandoPortal = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.miHistorial = [];
          this.cargandoPortal = false;
          this.cdr.detectChanges();
          Swal.fire('Error al cargar historial', this.extraerError(err, 'No se pudo obtener tu historial.'), 'warning');
        }
      });
    } else if (tab === 'perfil') {
      this.http.get<any>(`${this.apiBase}/Pacientes/mi-perfil`).subscribe({
        next: (p) => {
          this.miPerfilForm = {
            nombre: p.nombre || '',
            apellidos: p.apellidos || '',
            curp: p.curp || '',
            sexo: p.sexo || 'Masculino',
            fechaNacimiento: p.fechaNacimiento ? String(p.fechaNacimiento).substring(0, 10) : '',
            telefono: p.telefono || '',
            direccion: p.direccion || '',
            contactoEmergencia: p.contactoEmergencia || '',
            alergias: p.alergias || 'Ninguna'
          };
          this.cargandoPortal = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.cargandoPortal = false;
          this.cdr.detectChanges();
          Swal.fire('Error al cargar perfil', this.extraerError(err, 'No se pudo cargar tu perfil.'), 'warning');
        }
      });
    }
  }

  guardarMiPerfil() {
    if (!this.miPerfilForm.nombre?.trim() || !this.miPerfilForm.apellidos?.trim()) {
      Swal.fire('Campos requeridos', 'Nombre y apellidos son obligatorios.', 'warning');
      return;
    }

    const tel = (this.miPerfilForm.telefono || '').replace(/\D/g, '');
    if (tel && tel.length !== 10) {
      Swal.fire('Teléfono inválido', 'El teléfono debe tener exactamente 10 dígitos.', 'warning');
      return;
    }

    this.guardandoPerfil = true;
    this.cdr.detectChanges();

    const payload = {
      nombre: this.miPerfilForm.nombre.trim(),
      apellidos: this.miPerfilForm.apellidos.trim(),
      sexo: this.miPerfilForm.sexo,
      fechaNacimiento: this.miPerfilForm.fechaNacimiento ? `${this.miPerfilForm.fechaNacimiento}T12:00:00.000Z` : null,
      telefono: tel || null,
      direccion: this.miPerfilForm.direccion?.trim() || null,
      contactoEmergencia: this.miPerfilForm.contactoEmergencia?.trim() || null
    };

    this.http.put<any>(`${this.apiBase}/Pacientes/mi-perfil`, payload).subscribe({
      next: () => {
        this.guardandoPerfil = false;
        const nuevoNombre = `${payload.nombre} ${payload.apellidos}`.trim();
        localStorage.setItem('nombre_usuario', nuevoNombre);
        if (this.usuarioLogueado) {
          this.usuarioLogueado = { ...this.usuarioLogueado, nombre: nuevoNombre };
        }
        this.cdr.detectChanges();
        Swal.fire({ title: 'Perfil actualizado', icon: 'success', timer: 1400, showConfirmButton: false });
      },
      error: (err) => {
        this.guardandoPerfil = false;
        this.cdr.detectChanges();
        Swal.fire('Error', this.extraerError(err, 'No se pudo actualizar tu perfil.'), 'error');
      }
    });
  }

  private extraerError(err: any, defecto: string): string {
    if (typeof err?.error === 'string' && err.error.trim().length > 0) {
      return err.error.replace(/^"|"$/g, '');
    }
    if (err?.error?.errors) {
      return Object.values(err.error.errors).flat().join(' | ');
    }
    return err?.error?.title || defecto;
  }

  // --- LOGIN UNIFICADO ---
  iniciarSesion() {
    const correoLimpio = this.credenciales.correo.trim().toLowerCase();
    if (!correoLimpio || !this.credenciales.password) {
      Swal.fire('Campos incompletos', 'Por favor ingresa tu correo y contraseña.', 'warning');
      return;
    }

    this.cargandoLogin = true;
    const payload = { correo: correoLimpio, password: this.credenciales.password };

    this.http.post(`${this.apiBase}/Usuarios/login`, payload, { responseType: 'text' }).subscribe({
      next: (token: string) => {
        this.cargandoLogin = false;
        const tokenLimpio = token.replace(/"/g, '');
        const sesion = this.guardarSesionDesdeToken(tokenLimpio, correoLimpio);

        this.mostrarModalLogin = false;
        this.credenciales = { correo: '', password: '' };
        this.cdr.detectChanges();

        if (sesion.rol.toLowerCase() === 'superadmin') {
          Swal.fire({
            title: 'Panel SuperAdmin',
            text: 'Acceso autorizado como Administrador General.',
            icon: 'success',
            timer: 1200,
            showConfirmButton: false
          }).then(() => {
            this.router.navigate(['/superadmin']);
          });
        } else if (sesion.rol.toLowerCase() === 'paciente') {
          Swal.fire({
            title: `¡Hola, ${sesion.nombre}!`,
            text: 'Ya puedes agendar citas, revisar tu historial o editar tu perfil desde la barra superior.',
            icon: 'success',
            timer: 1900,
            showConfirmButton: false
          });
        } else {
          Swal.fire({
            title: '¡Bienvenido!',
            text: 'Acceso autorizado al panel clínico.',
            icon: 'success',
            timer: 1200,
            showConfirmButton: false
          }).then(() => {
            this.router.navigate(['/dashboard']);
          });
        }
      },
      error: (err) => {
        this.cargandoLogin = false;
        this.cdr.detectChanges();
        Swal.fire('Acceso Denegado', this.extraerError(err, 'Correo o contraseña incorrectos.'), 'error');
      }
    });
  }

  // ================= REGISTRO DE PACIENTE (PASO 1: ENVIAR CÓDIGO OTP) =================
  registrarPaciente() {
    const r = this.registroPaciente;
    const curp = (r.curp || '').trim().toUpperCase();
    const telefono = (r.telefono || '').replace(/\D/g, '');
    const correo = (r.correo || '').trim().toLowerCase();

    if (!r.nombre.trim() || !r.apellidos.trim()) {
      Swal.fire('Campos obligatorios', 'Ingresa tu nombre y apellidos.', 'warning');
      return;
    }

    if (!/^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test(curp)) {
      Swal.fire('CURP inválida', 'La CURP debe tener exactamente 18 caracteres con formato oficial (ej. PELJ950101HSR...).', 'warning');
      return;
    }

    if (telefono.length !== 10) {
      Swal.fire('Teléfono obligatorio', 'Ingresa un número de teléfono válido de 10 dígitos.', 'warning');
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
      Swal.fire('Correo inválido', 'Ingresa un correo electrónico válido.', 'warning');
      return;
    }

    if (!this.esPasswordSegura(r.password)) {
      Swal.fire(
        'Contraseña poco segura',
        'Debe tener mínimo 8 caracteres e incluir al menos: 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial (ej. @, #, $, !, *, .).',
        'warning'
      );
      return;
    }

    this.cargandoLogin = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiBase}/Verificacion/enviar-codigo`, {
      correo,
      nombre: r.nombre.trim()
    }).subscribe({
      next: (res) => {
        this.cargandoLogin = false;
        this.pasoVerificacionPaciente = true;
        this.codigoPaciente = '';
        this.cdr.detectChanges();
        Swal.fire({
          title: 'Código enviado',
          text: res?.mensaje || `Revisa tu correo ${correo} e ingresa el código de 6 dígitos.`,
          icon: 'info',
          timer: 2200,
          showConfirmButton: false
        });
      },
      error: (err) => {
        this.cargandoLogin = false;
        this.cdr.detectChanges();
        Swal.fire('No se pudo enviar el código', this.extraerError(err, 'Verifica tu correo electrónico.'), 'error');
      }
    });
  }

  // ================= REGISTRO DE PACIENTE (PASO 2: VALIDAR OTP Y CREAR CUENTA) =================
  confirmarCodigoPaciente() {
    const r = this.registroPaciente;
    const correo = (r.correo || '').trim().toLowerCase();
    const codigo = (this.codigoPaciente || '').trim();

    if (codigo.length !== 6) {
      Swal.fire('Código incompleto', 'Ingresa los 6 dígitos que enviamos a tu correo.', 'warning');
      return;
    }

    this.verificandoCodigoPaciente = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiBase}/Verificacion/validar-codigo`, { correo, codigo }).subscribe({
      next: () => {
        const payload = {
          nombre: r.nombre.trim(),
          apellidos: r.apellidos.trim(),
          curp: (r.curp || '').trim().toUpperCase(),
          sexo: r.sexo || 'No especificado',
          fechaNacimiento: r.fechaNacimiento ? `${r.fechaNacimiento}T12:00:00.000Z` : null,
          telefono: (r.telefono || '').replace(/\D/g, ''),
          correo,
          password: r.password
        };

        this.http.post<any>(`${this.apiBase}/Usuarios/registro-paciente`, payload).subscribe({
          next: (res) => {
            this.verificandoCodigoPaciente = false;
            this.pasoVerificacionPaciente = false;
            this.codigoPaciente = '';
            if (res?.token) {
              this.guardarSesionDesdeToken(res.token, payload.correo);
            }
            this.mostrarModalLogin = false;
            this.cargarEstadisticasPublicas();
            this.cdr.detectChanges();
            Swal.fire({
              title: '¡Correo verificado y cuenta creada!',
              text: 'Tus datos quedaron listos para agendar citas en cualquier clínica.',
              icon: 'success',
              timer: 1900,
              showConfirmButton: false
            }).then(() => {
              const seccion = document.getElementById('clinicas');
              if (seccion) seccion.scrollIntoView({ behavior: 'smooth' });
            });
          },
          error: (err) => {
            this.verificandoCodigoPaciente = false;
            this.cdr.detectChanges();
            Swal.fire('No se pudo registrar', this.extraerError(err, 'Verifica los datos ingresados.'), 'error');
          }
        });
      },
      error: (err) => {
        this.verificandoCodigoPaciente = false;
        this.cdr.detectChanges();
        Swal.fire('Código inválido', this.extraerError(err, 'El código es incorrecto o ya expiró.'), 'error');
      }
    });
  }

  // ================= REGISTRO DE CLÍNICA (PASO 1: ENVIAR CÓDIGO OTP) =================
  registrarClinica() {
    const c = this.registroClinica;
    const rfc = (c.rfc || '').trim().toUpperCase();
    const telefono = (c.telefono || '').replace(/\D/g, '');
    const correo = (c.correoAdmin || '').trim().toLowerCase();

    if (!c.nombreClinica.trim() || !c.nombreAdmin.trim()) {
      Swal.fire('Datos incompletos', 'Completa el nombre de tu clínica y el nombre del director/admin.', 'warning');
      return;
    }

    if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) {
      Swal.fire('RFC inválido', 'Ingresa un RFC válido de 12 o 13 caracteres (ej. CDS200512AB1).', 'warning');
      return;
    }

    if (telefono.length !== 10) {
      Swal.fire('Teléfono obligatorio', 'El teléfono de la clínica debe tener exactamente 10 dígitos.', 'warning');
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
      Swal.fire('Correo inválido', 'Ingresa un correo electrónico válido para el administrador.', 'warning');
      return;
    }

    if (!this.esPasswordSegura(c.passwordAdmin)) {
      Swal.fire(
        'Contraseña poco segura',
        'Debe tener mínimo 8 caracteres e incluir al menos: 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial (ej. @, #, $, !, *, .).',
        'warning'
      );
      return;
    }

    this.cargandoClinica = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiBase}/Verificacion/enviar-codigo`, {
      correo,
      nombre: c.nombreAdmin.trim()
    }).subscribe({
      next: (res) => {
        this.cargandoClinica = false;
        this.pasoVerificacionClinica = true;
        this.codigoClinica = '';
        this.cdr.detectChanges();
        Swal.fire({
          title: 'Código enviado',
          text: res?.mensaje || `Revisa el correo ${correo} e ingresa el código de 6 dígitos.`,
          icon: 'info',
          timer: 2200,
          showConfirmButton: false
        });
      },
      error: (err) => {
        this.cargandoClinica = false;
        this.cdr.detectChanges();
        Swal.fire('No se pudo enviar el código', this.extraerError(err, 'Verifica el correo electrónico.'), 'error');
      }
    });
  }

  // ================= REGISTRO DE CLÍNICA (PASO 2: VALIDAR OTP Y CREAR CLÍNICA) =================
  confirmarCodigoClinica() {
    const c = this.registroClinica;
    const correo = (c.correoAdmin || '').trim().toLowerCase();
    const codigo = (this.codigoClinica || '').trim();

    if (codigo.length !== 6) {
      Swal.fire('Código incompleto', 'Ingresa los 6 dígitos que enviamos a tu correo.', 'warning');
      return;
    }

    this.verificandoCodigoClinica = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiBase}/Verificacion/validar-codigo`, { correo, codigo }).subscribe({
      next: () => {
        const payload = {
          nombreClinica: c.nombreClinica.trim(),
          rfc: (c.rfc || '').trim().toUpperCase(),
          logo: c.logo?.trim() || '🏥',
          direccion: c.direccion?.trim() || null,
          telefono: (c.telefono || '').replace(/\D/g, ''),
          descripcion: c.descripcion?.trim() || null,
          plan: c.plan || 'Basico',
          nombreAdmin: c.nombreAdmin.trim(),
          correoAdmin: correo,
          passwordAdmin: c.passwordAdmin
        };

        this.http.post<any>(`${this.apiBase}/Clinicas/registrar`, payload).subscribe({
          next: (res) => {
            this.verificandoCodigoClinica = false;
            this.pasoVerificacionClinica = false;
            this.codigoClinica = '';
            if (res?.token) {
              this.guardarSesionDesdeToken(res.token, payload.correoAdmin);
            }
            this.mostrarModalRegistroClinica = false;
            this.cdr.detectChanges();
            Swal.fire({
              title: `¡${res?.nombreClinica || 'Clínica'} registrada!`,
              text: `Correo verificado y plan ${res?.plan || c.plan} activo. Entrando a tu panel...`,
              icon: 'success',
              timer: 1800,
              showConfirmButton: false
            }).then(() => {
              this.router.navigate(['/dashboard']);
            });
          },
          error: (err) => {
            this.verificandoCodigoClinica = false;
            this.cdr.detectChanges();
            Swal.fire('Error al registrar clínica', this.extraerError(err, 'No se pudo completar el registro.'), 'error');
          }
        });
      },
      error: (err) => {
        this.verificandoCodigoClinica = false;
        this.cdr.detectChanges();
        Swal.fire('Código inválido', this.extraerError(err, 'El código es incorrecto o ya expiró.'), 'error');
      }
    });
  }
}