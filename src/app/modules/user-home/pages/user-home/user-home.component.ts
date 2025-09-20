import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SesionService } from '../../../../shared/services/sesion.service';
import { Usuario } from '../../../../core/models/usuario';
import { AutenticacionService } from '../../../../shared/services/autenticacion.service';


@Component({
selector: 'app-user-home',
templateUrl: './user-home.component.html',
styleUrls: ['./user-home.component.css'],
imports: [CommonModule, FormsModule]
})
export class UserHomeComponent {
constructor(private router: Router, private sesionService: SesionService, private authService: AutenticacionService) {}
usuario: Usuario | null = null;
usuarioEditable: Usuario | null = null;
modoEdicion = false;


ngOnInit(): void {
this.usuario = this.sesionService.getUsuario();
}


cerrarSesion(): void {
this.sesionService.limpiarSesion();
this.router.navigate(['/']);
}


async guardarCambios() {
if (!this.usuarioEditable || !this.usuario) return;


const ok = await this.authService.actualizarUsuario(
this.usuario.id,
this.usuarioEditable.nombre,
this.usuarioEditable.email
);


if (ok) {
// Actualizamos sesión local
this.usuario.nombre = this.usuarioEditable.nombre;
this.usuario.email = this.usuarioEditable.email;
this.sesionService.setUsuario(this.usuario);
this.modoEdicion = false;
} else {
alert('Error al actualizar los datos');
}
}


async eliminarCuenta() {
if (!this.usuario) return;
if (!confirm('¿Estás seguro de que quieres eliminar tu cuenta?')) return;


const ok = await this.authService.eliminarUsuario(this.usuario.id);


if (ok) {
alert('Cuenta eliminada');
this.sesionService.limpiarSesion();
this.router.navigate(['/']);
} else {
alert('Error al eliminar la cuenta');
}
}


activarEdicion() {
this.usuarioEditable = this.usuario
? new Usuario(this.usuario.id, this.usuario.nombre, this.usuario.email)
: null;
this.modoEdicion = true;
}


cancelarEdicion() {
this.modoEdicion = false;
}
}