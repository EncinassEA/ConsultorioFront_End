import { Component, Input, Output, EventEmitter, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '../../../../core/config/api.config';
import { extraerMensajeError } from '../../../../core/utils/validaciones';

@Component({
  selector: 'app-tab-inventario',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tab-inventario.component.html',
  styleUrls: ['./tab-inventario.component.scss']
})
export class TabInventarioComponent {
  @Input() inventario: any[] = [];
  @Input() puedeEditar: boolean = false;
  @Input() puedeBorrar: boolean = false;
  @Input() isOffline: boolean = false;
  @Output() datosActualizados = new EventEmitter<void>();

  private apiInsumos = `${API_BASE_URL}/Insumos`;

  vistaInventario: 'tarjetas' | 'lista' = 'tarjetas';
  get vista(): 'tarjetas' | 'lista' {
    return this.vistaInventario;
  }
  set vista(valor: 'tarjetas' | 'lista') {
    this.vistaInventario = valor;
  }

  terminoBusqueda: string = '';
  criterioOrden: string = 'defecto';
  mostrarModal: boolean = false;
  guardando: boolean = false;

  productoEditando: any = {
    id: 0,
    nombre: '',
    cantidad: null,
    unidadMedida: 'Piezas',
    fechaCaducidad: '',
    fechaRegistro: ''
  };

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  get inventarioFiltrado(): any[] {
    const q = this.terminoBusqueda.trim().toLowerCase();
    const lista = [...(this.inventario || [])].filter(i =>
      (i.nombreProducto || i.nombre || '').toLowerCase().includes(q)
    );
    if (this.criterioOrden === 'mayor') lista.sort((a, b) => b.cantidad - a.cantidad);
    else if (this.criterioOrden === 'menor') lista.sort((a, b) => a.cantidad - b.cantidad);
    else if (this.criterioOrden === 'critico') lista.sort((a, b) => (a.estado === 'Crítico' ? -1 : 1));
    return lista;
  }

  private fechaSoloDiaISO(fechaYMD: string | null | undefined): string | null {
    if (!fechaYMD) return null;
    const limpia = fechaYMD.substring(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(limpia) ? `${limpia}T12:00:00.000Z` : null;
  }

  abrirModalNuevo() {
    if (!this.puedeEditar) return;
    this.productoEditando = { id: 0, nombre: '', cantidad: null, unidadMedida: 'Piezas', fechaCaducidad: '', fechaRegistro: '' };
    this.mostrarModal = true;
  }

  abrirModalEditar(item: any) {
    if (!this.puedeEditar) return;
    this.productoEditando = {
      id: item.id,
      nombre: item.nombre || item.nombreProducto,
      cantidad: item.cantidad,
      unidadMedida: item.unidadMedida || item.unidad || 'Piezas',
      fechaCaducidad: item.fechaCaducidad ? String(item.fechaCaducidad).substring(0, 10) : '',
      fechaRegistro: item.fechaRegistro || ''
    };
    this.mostrarModal = true;
  }

  guardarProducto() {
    if (!this.puedeEditar) return;
    if (this.isOffline || !navigator.onLine) {
      Swal.fire('Sin conexión', 'Conéctate a internet para actualizar el inventario.', 'info');
      return;
    }
    if (!this.productoEditando.nombre?.trim()) {
      Swal.fire('Atención', 'Ingresa el nombre del insumo médico.', 'warning');
      return;
    }
    const cantidadNum = Number(this.productoEditando.cantidad);
    if (isNaN(cantidadNum) || cantidadNum < 0) {
      Swal.fire('Cantidad inválida', 'La cantidad debe ser un número mayor o igual a 0.', 'warning');
      return;
    }

    this.guardando = true;
    this.cdr.detectChanges();

    const payload: any = {
      id: this.productoEditando.id || 0,
      nombre: this.productoEditando.nombre.trim(),
      cantidad: cantidadNum,
      unidadMedida: this.productoEditando.unidadMedida?.trim() || 'Piezas',
      estado: cantidadNum < 10 ? 'Crítico' : 'Óptimo',
      fechaCaducidad: this.fechaSoloDiaISO(this.productoEditando.fechaCaducidad)
    };

    if (this.productoEditando.id > 0) {
      if (this.productoEditando.fechaRegistro) payload.fechaRegistro = this.productoEditando.fechaRegistro;
      this.http.put(`${this.apiInsumos}/${this.productoEditando.id}`, payload).subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarModal = false;
          Swal.fire({ title: 'Inventario Actualizado', icon: 'success', timer: 1200, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => {
          this.guardando = false;
          this.cdr.detectChanges();
          Swal.fire('Error', extraerMensajeError(err, 'No se pudo actualizar el insumo.'), 'error');
        }
      });
    } else {
      delete payload.id;
      this.http.post(this.apiInsumos, payload).subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarModal = false;
          Swal.fire({ title: 'Insumo Registrado', icon: 'success', timer: 1200, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => {
          this.guardando = false;
          this.cdr.detectChanges();
          Swal.fire('Error', extraerMensajeError(err, 'No se pudo guardar el insumo.'), 'error');
        }
      });
    }
  }

  borrarProducto(id: number) {
    if (!this.puedeBorrar) return;
    Swal.fire({
      title: '¿Eliminar insumo?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.http.delete(`${this.apiInsumos}/${id}`).subscribe({
        next: () => {
          Swal.fire({ title: 'Eliminado', icon: 'success', timer: 1000, showConfirmButton: false });
          this.datosActualizados.emit();
        },
        error: (err) => Swal.fire('Error', extraerMensajeError(err, 'No se pudo eliminar el insumo.'), 'error')
      });
    });
  }
}