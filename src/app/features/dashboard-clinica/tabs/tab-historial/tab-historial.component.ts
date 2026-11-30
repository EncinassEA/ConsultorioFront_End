import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-tab-historial',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tab-historial.component.html',
  styleUrls: ['./tab-historial.component.scss']
})
export class TabHistorialComponent {
  @Input() consultasRealizadas: any[] = [];
  @Input() nombreDoctorDefault: string = '';
  @Input() fechaHoyISO: string = '';
  @Output() verDetalleConsulta = new EventEmitter<any>();

  fechaFiltro: string = '';

  get consultasFiltradas(): any[] {
    const base = this.consultasRealizadas || [];
    if (!this.fechaFiltro) return base;
    return base.filter(c => c.fechaLocalISO === this.fechaFiltro);
  }

  exportarHistorialCSV() {
    const lista = this.consultasFiltradas;
    if (!lista.length) {
      Swal.fire('Sin datos', 'No hay consultas para exportar.', 'info');
      return;
    }
    const encabezados = ['ID,Fecha,EstadoSync,Paciente,Medico,Motivo,Diagnostico,CIE10,PlanTerapeutico'];
    const filas = lista.map(c =>
      `${c.id},"${new Date(c.fechaConsultaSegura).toLocaleDateString()}","${c.pendienteSync ? 'Pendiente de subir' : 'Sincronizado'}","${c.pacienteNombre}","${c.nombreDoctor || ''}","${(c.motivoConsulta || '').replace(/"/g, '""')}","${(c.diagnostico || '').replace(/"/g, '""')}","${c.codigoCIE10 || ''}","${(c.planTerapeutico || '').replace(/"/g, '""')}"`
    );
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + encabezados.concat(filas).join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Historial_Clinico_${this.fechaHoyISO || 'export'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}