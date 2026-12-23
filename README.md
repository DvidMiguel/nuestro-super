# 🛒 Nuestro Súper

Listas de súper compartidas en tiempo real: **Evento → Receta → Productos**.

- App: https://dvidmiguel.github.io/nuestro-super/
- Se entra con una palabra secreta; no hace falta cuenta.

## Activar el modo compartido (una sola vez)

1. En GitHub: **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.
2. Abre https://dvidmiguel.github.io/nuestro-super/clave.html, escribe la palabra secreta, toca **Calcular** y **Copiar**.
3. En Firebase Console → proyecto `descanso-navideno` → Firestore → **Reglas**, agrega al final de la condición
   `|| clave == 'AQUÍ_LA_HUELLA'` (sin borrar las que ya están) y toca **Publicar**.

No compartas la palabra ni la huella, y no las subas a este repositorio.

## Agregar una receta al recetario

Se agrega en `data/recetas.json`. En la app aparece en **＋ Receta → Del recetario**.
Este repositorio es público, así que las recetas de ese archivo también. Lo que se escribe en la app no.
