// -------------------------------------------------------------
// Componente de AUTENTICACIÓN (login/registro). Este componente muestra un formulario
// y, según el modo (login o registro), llama al servicio de
// autenticación. Además respeta el flag environment.USE_MOCK_AUTH:
//  - true  → modo desarrollo (mock): deja entrar con cualquier email
//  - false → modo real: comprueba contra la API
// -------------------------------------------------------------

import {
  Component,
  signal,
  ChangeDetectorRef,
  ChangeDetectionStrategy,
  OnInit,
} from '@angular/core';

import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AutenticacionService } from '../../../shared/services/autenticacion.service';
import { SesionService } from '../../../shared/services/sesion.service';
import { Usuario } from '../../../core/models/usuario';

// IMPORTANTE: importamos environment para leer USE_MOCK_AUTH
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'auth',
  standalone: true,                           // Componente standalone (sin módulo)
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './auth.html',                 // Vista HTML (plantilla)
  styleUrl: './auth.css',                     // Estilos del componente
  changeDetection: ChangeDetectionStrategy.OnPush // Optimización de rendimiento
})
export class AuthComponent implements OnInit {
  private fb = new FormBuilder();

  // -----------------------
  // ESTADO (Signals)
  // -----------------------
  // isLoginMode: true → estamos en el formulario de "Iniciar sesión"
  // isLoginMode: false → estamos en el formulario de "Registrarse"
  isLoginMode = signal(true);

  // Mostrar/ocultar contraseña (si la usas en tu HTML)
  showPassword = signal(false);

  // isLoading: true → mostrar spinner / botón deshabilitado
  isLoading = signal(false);

  // Mensaje de error a mostrar (si algo falla)
  errorMessage = signal('');

  // FormGroup que contiene los campos del formulario
  authForm: FormGroup;

  constructor(
    private cd: ChangeDetectorRef,           // Para forzar detección de cambios cuando toque
    private router: Router,                  // Para navegar entre pantallas
    private authService: AutenticacionService, // Servicio que gestiona login/registro
    private sesionService: SesionService       // Servicio que guarda el usuario logueado
  ) {
    // Creamos el formulario al construir el componente
    this.authForm = this.createForm();
    // Ajustamos validadores según el modo inicial (login/registro)
    this.updateFormValidators();
  }

  ngOnInit(): void {
    // Cada vez que cambia el email, si había error lo limpiamos
    this.authForm.get('email')?.valueChanges.subscribe(() => {
      if (this.errorMessage()) {
        this.errorMessage.set('');
        this.cd.detectChanges();
      }
    });
  }

  // ------------------------------------------------------------------
  // createForm(): define los campos del formulario y sus validaciones
  // ------------------------------------------------------------------
  private createForm(): FormGroup {
    return this.fb.group({
      // name: solo obligatorio en REGISTRO
      name: ['', []],

      // email: siempre requerido y debe tener formato de email
      email: ['', [Validators.required, Validators.email]],

      // acceptTerms: solo obligatorio en REGISTRO (checkbox de términos)
      acceptTerms: [false, []]
    });
  }

  // ---------------------------------------------------------
  // toggleMode(): cambia entre LOGIN y REGISTRO
  // ---------------------------------------------------------
  toggleMode(): void {
    // Invertimos el modo actual (true → false, false → true)
    this.isLoginMode.set(!this.isLoginMode());

    // Cambiamos validaciones según el modo
    this.updateFormValidators();

    // Forzamos que Angular vuelva a pintar
    this.cd.detectChanges();
  }

  // -------------------------------------------------------------------
  // updateFormValidators(): activa/desactiva validaciones según el modo
  // -------------------------------------------------------------------
  private updateFormValidators(): void {
    const nameControl = this.authForm.get('name');
    const acceptTermsControl = this.authForm.get('acceptTerms');

    if (this.isLoginMode()) {
      // MODO LOGIN:
      //  - name y acceptTerms NO son obligatorios
      nameControl?.clearValidators();
      acceptTermsControl?.clearValidators();
    } else {
      // MODO REGISTRO:
      //  - name es obligatorio (mínimo 2 caracteres)
      //  - acceptTerms debe estar marcado (true)
      nameControl?.setValidators([Validators.required, Validators.minLength(2)]);
      acceptTermsControl?.setValidators([Validators.requiredTrue]);
    }

    // Aplicamos los cambios de validación
    nameControl?.updateValueAndValidity();
    acceptTermsControl?.updateValueAndValidity();
  }

  // ---------------------------------------------------------
  // onSubmit(): se ejecuta al enviar el formulario (ngSubmit)
  // ---------------------------------------------------------
  onSubmit(): void {
    // Si el formulario no es válido, marcamos los campos para mostrar errores
    if (!this.authForm.valid) {
      Object.keys(this.authForm.controls).forEach(key => {
        this.authForm.get(key)?.markAsTouched();
      });
      return;
    }

    // Activamos el estado "cargando" (por ejemplo, para un spinner)
    this.isLoading.set(true);

    // Simulamos un pequeño retardo para que visualmente se note el "loading"
    setTimeout(() => {
      const formData = this.authForm.value;

      if (this.isLoginMode()) {
        // ==========================
        //      MODO: INICIAR SESIÓN
        // ==========================
        const email: string = (formData.email || '').trim();

        // Si USE_MOCK_AUTH es true → modo desarrollo:
        // - Dejamos entrar con cualquier email
        // - Si el email no existe en "mock", lo creamos automáticamente
        if (environment.USE_MOCK_AUTH) {
          this.authService.obtenerUsuarioPorCorreo(email)
            .then(async (usuario) => {
              // Si no existe el usuario, lo creamos "al vuelo"
              if (!usuario) {
                const defaultName = this.nombrePorDefectoDesdeEmail(email);
                await this.authService.crearUsuario(email, defaultName);
                usuario = await this.authService.obtenerUsuarioPorCorreo(email);
              }

              // Si ya tenemos un usuario (creado o existente), guardamos sesión y navegamos
              if (usuario) {
                this.sesionService.setUsuario(usuario);
                this.router.navigate(['/user-home']); // ← cambia esta ruta si tu home es otra
              } else {
                // Caso raro: algo falló al crear/leer el usuario en mock
                this.errorMessage.set('No se pudo crear el usuario en modo desarrollo.');
                this.resetErrorSoon();
              }

              // Quitamos "loading" y refrescamos pantalla
              this.isLoading.set(false);
              this.cd.detectChanges();
            })
            .catch(() => {
              // Error inesperado en modo mock
              this.errorMessage.set('Error de autenticación en modo desarrollo.');
              this.isLoading.set(false);
              this.cd.detectChanges();
              this.resetErrorSoon();
            });

        } else {
          // USE_MOCK_AUTH === false → modo real (producción / API habilitada)
          // Aquí SÍ comprobamos el email contra la API
          this.authService.obtenerUsuarioPorCorreo(email)
            .then(usuario => {
              if (usuario) {
                // Si la API devuelve usuario, guardamos sesión y entramos
                this.sesionService.setUsuario(usuario);
                this.router.navigate(['/user-home']);
              } else {
                // Si la API dice que no existe, mostramos error
                this.errorMessage.set('Correo no registrado');
                this.cd.detectChanges();
                this.resetErrorSoon();
              }
              // Quitamos "loading"
              this.isLoading.set(false);
            })
            .catch(() => {
              // Error de red/API
              this.errorMessage.set('Error al conectar con la API');
              this.isLoading.set(false);
              this.cd.detectChanges();
              this.resetErrorSoon();
            });
        }

      } else {
        // ==========================
        //         MODO: REGISTRO
        // ==========================
        const nombre: string = (formData.name || '').trim();
        const email: string = (formData.email || '').trim();

        // Primero comprobamos si ese correo ya existe
        this.authService.correoExiste(email).then(existe => {
          if (existe) {
            // Si ya existe, mostramos mensaje y paramos
            this.errorMessage.set('Este correo ya está registrado');
            this.cd.detectChanges();
            this.resetErrorSoon();
            this.isLoading.set(false);
          } else {
            // Si NO existe, lo creamos
            this.authService.crearUsuario(email, nombre).then(() => {
              // Guardamos el usuario en sesión (id 0 por defecto; el real te lo da la API)
              this.sesionService.setUsuario(new Usuario(0, nombre, email));

              // Entramos a la pantalla principal del usuario
              this.router.navigate(['/user-home']);

              // Quitamos "loading"
              this.isLoading.set(false);
            }).catch(() => {
              // Fallo al registrar (mock o real)
              this.errorMessage.set('Error al registrar el usuario');
              this.cd.detectChanges();
              this.resetErrorSoon();
              this.isLoading.set(false);

              // Opcional: volver al modo login automáticamente
              this.toggleMode();
            });
          }
        });
      }
    }, 2000); // 2 segundos para que se vea el "loading"
  }

  // ==========================
  //       FUNCIONES EXTRA
  // ==========================

  // resetErrorSoon(): borra el mensaje de error tras unos segundos
  private resetErrorSoon() {
    setTimeout(() => {
      this.errorMessage.set('');
      this.cd.detectChanges();
    }, 3000);
  }

  // nombrePorDefectoDesdeEmail(): crea un nombre simple a partir del correo
  // Ejemplo: "pepe.garcia@dominio.com" → "Pepe.garcia"
  private nombrePorDefectoDesdeEmail(email: string): string {
    const beforeAt = email.split('@')[0] || 'Usuario';
    return beforeAt.charAt(0).toUpperCase() + beforeAt.slice(1);
  }
}
