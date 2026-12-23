# Contexto del proyecto (para Claude)

App estática (GitHub Pages, `main` / raíz) para que una pareja (Ella / Yo) comparta listas de súper en
tiempo real. Móvil primero, interfaz en español, sin build ni npm. Commits en español.

**Nunca pedir ni escribir la palabra secreta ni su huella** (chat, código o commits).

| Archivo | Qué es |
|---|---|
| `js/app.js` | Datos, almacenamiento, diálogos y dibujo |
| `js/texto.js` | Pasillos y `entender()`: "2 libras de pollo (sin piel)" → nombre, cantidad, nota, pasillo |
| `js/config.js` | Firebase (mismo proyecto que descanso-navideno) o `null` = modo local. La apiKey no es secreta |
| `data/recetas.json` | Recetario: plantillas que se **copian** a un evento. Público |
| `sw.js` | Abre sin señal: red primero para archivos propios, caché para el SDK |
| `clave.html` | Calcula la huella; su `APP` debe ser igual al de `app.js` |

## Datos: `espacios/<huella>/…`
- `eventos/{id}`: nombre, emoji, color, archivado, t
- `recetas/{id}`: evento, nombre, emoji, nota, t
- `items/{id}`: evento, receta ("" = suelto), nombre, cant, nota, precio, pasillo, hecho, por, voy, t,
  `orden` (dentro de la receta) y `ordenP` (dentro del pasillo)

Claude no puede leer ni cambiar estos datos; para darle una receta a la pareja se agrega a `data/recetas.json`.

## Decisiones
- `cambiar` usa `updateDoc`, para no revivir algo ya borrado por la otra persona.
- La barra de agregar está fuera de `<main>`: redibujar no borra lo que se escribe.
- La vista (filtro, pendientes/todo, contraídos) es de cada teléfono, en localStorage.
- Todas las claves de localStorage y cachés llevan el prefijo `nuestro-super`: el dominio se comparte con otras apps.
- Al cambiar CSS o JS, subir `?v=` en `index.html`. Si cambia la lista de archivos, también `CACHE` y `BASE` en `sw.js`.
- Versión 2 pendiente: consultar precios de supermercados (el campo `precio` ya existe).
- Modo eliminar (`borrando`, no se guarda): muestra 🗑️ en productos y secciones y "Eliminar todo". `quitar()` borra y
  ofrece Deshacer. "Eliminar todo" vacía los eventos que se están viendo, pero no los elimina.
