import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Usuario } from '../../core/models/usuario';
import { environment } from '../../../environments/environment';

// ====== Interfaces y clases de apoyo ======

// Interfaz mínima tipo Storage (para usar localStorage o un fallback en memoria)
interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

// Fallback en memoria si no estamos en navegador (SSR)
class MemoryStorage implements SimpleStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

@Injectable({ providedIn: 'root' })
export class AutenticacionService {
  private readonly API_URL = environment.clientesUrl;
  private readonly API_NUMERO = environment.clientesApiGrupo;
  private readonly USE_MOCK = !!(environment as any).USE_MOCK_AUTH;

  private static readonly STORAGE_KEY = 'mock_users_v1';

  private readonly isBrowser: boolean;
  private readonly storage: SimpleStorage;

  private mockUsers: Usuario[] = [];

  constructor(@Inject(PLATFORM_ID) platformId: Object) {
    this.isBrowser = isPlatformBrowser(platformId);

    // Usar localStorage si estamos en navegador; si no, usar memoria
    this.storage =
      this.isBrowser && typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? (globalThis.localStorage as unknown as SimpleStorage)
        : new MemoryStorage();

    if (this.USE_MOCK) {
      this.mockUsers = this.loadMockUsers();

      // Semilla inicial opcional para no empezar vacío
      if (this.mockUsers.length === 0) {
        this.mockUsers = [
          new Usuario(1, 'Dev One', 'uno@demo.test'),
          new Usuario(2, 'Dev Two', 'dos@demo.test'),
        ];
        this.saveMockUsers();
      }
    }
  }

  // ===== Helpers para modo MOCK =====
  private loadMockUsers(): Usuario[] {
    try {
      const raw = this.storage.getItem(AutenticacionService.STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw) as { id: number; name: string; email: string }[];
      return arr.map(u => new Usuario(u.id ?? 0, u.name ?? '', u.email ?? ''));
    } catch {
      return [];
    }
  }

  private saveMockUsers(): void {
    try {
      this.storage.setItem(
        AutenticacionService.STORAGE_KEY,
        JSON.stringify(this.mockUsers.map(u => ({ id: u.id, name: u.nombre, email: u.email })))
      );
    } catch {
      // Si falla (raro en memoria), no hacemos nada
    }
  }

  // ===== API pública usada por la app =====

  /** Crear un usuario (mock o real) */
  async crearUsuario(correo: string, nombre: string) {
    const email = (correo || '').trim();
    const name = (nombre || '').trim();
    if (!email) return;

    if (this.USE_MOCK) {
      const existe = await this.correoExiste(email);
      if (existe) return;
      const newId = this.mockUsers.length ? Math.max(...this.mockUsers.map(u => u.id)) + 1 : 1;
      const nuevo = new Usuario(newId, name, email);
      this.mockUsers.push(nuevo);
      this.saveMockUsers();
      console.log('[MOCK] Usuario creado:', nuevo);
      return;
    }

    if (!name) return; // la API real requiere nombre
    const respuesta = await fetch(this.API_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Group-Id': this.API_NUMERO as any,
      },
      body: JSON.stringify({
        name,
        contactEmail: email,
        revenue: 1.0,
        startDate: new Date().toISOString().split('.')[0] + '.000Z',
      }),
    });
    if (!respuesta.ok) console.log('Error creando usuario en API:', respuesta.status);
  }

  /** Leer todos los usuarios */
  async leerUsuarios(): Promise<Usuario[]> {
    if (this.USE_MOCK) return [...this.mockUsers];

    const respuesta = await fetch(this.API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'text/plain',
        'X-Group-Id': this.API_NUMERO as any,
      },
    });

    const usuarios: Usuario[] = [];
    if (respuesta.ok) {
      const cuerpo = await respuesta.json();
      cuerpo.forEach((e: { id: number; name: string; contactEmail: string }) =>
        usuarios.push(new Usuario(e.id, e.name, e.contactEmail))
      );
    } else {
      console.log('ERROR leyendo usuarios:', respuesta.status);
    }
    return usuarios;
  }

  /** ¿Existe el correo? */
  async correoExiste(correo: string): Promise<boolean> {
    const email = (correo || '').trim();
    if (this.USE_MOCK) return this.mockUsers.some(u => u.email === email);
    const usuarios = await this.leerUsuarios();
    return usuarios.some(u => u.email === email);
  }

  /** Buscar usuario por correo */
  async obtenerUsuarioPorCorreo(correo: string): Promise<Usuario | null> {
    const email = (correo || '').trim();
    if (this.USE_MOCK) return this.mockUsers.find(u => u.email === email) ?? null;
    const usuarios = await this.leerUsuarios();
    return usuarios.find(u => u.email === email) ?? null;
  }

  /** Actualizar usuario */
  async actualizarUsuario(id: number, nombre: string, email: string): Promise<boolean> {
    const name = (nombre || '').trim();
    const mail = (email || '').trim();

    if (this.USE_MOCK) {
      const idx = this.mockUsers.findIndex(u => u.id === id);
      if (idx === -1) return false;
      this.mockUsers[idx].nombre = name;
      this.mockUsers[idx].email = mail;
      this.saveMockUsers();
      return true;
    }

    const res = await fetch(`${this.API_URL}/${id}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Group-Id': this.API_NUMERO as any,
      },
      body: JSON.stringify({
        name,
        contactEmail: mail,
        revenue: 1.0,
        startDate: new Date().toISOString().split('.')[0] + '.000Z',
      }),
    });
    return res.ok;
  }

  /** Eliminar usuario */
  async eliminarUsuario(id: number): Promise<boolean> {
    if (this.USE_MOCK) {
      const len = this.mockUsers.length;
      this.mockUsers = this.mockUsers.filter(u => u.id !== id);
      const changed = this.mockUsers.length !== len;
      if (changed) this.saveMockUsers();
      return changed;
    }

    const res = await fetch(`${this.API_URL}/${id}`, {
      method: 'DELETE',
      headers: { 'X-Group-Id': this.API_NUMERO as any },
    });
    return res.ok;
  }

  // Getters usados en otras partes
  getApiUrl(): string {
    return this.API_URL as string;
  }
  getApiGrupo(): string {
    return this.API_NUMERO as string;
  }
}
