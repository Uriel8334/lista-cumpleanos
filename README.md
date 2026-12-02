# Mi Lista de Deseos

Página web estática con estética botánica editorial y sincronización en tiempo real mediante **Firebase Cloud Firestore**, lista para desplegar en **GitHub Pages**.

## Características
- Registro de regalos con **nombre**, **referencia o descripción opcional**, **enlace web opcional** y **nivel de deseo** (`Favorito`, `Me encantaría`, `Idea`).
- Edición y eliminación en vivo compartida entre dispositivos mediante `onSnapshot`.
- Búsqueda por texto, filtros por nivel de deseo y ordenamiento (`Más recientes`, `Por nivel de deseo`, `Alfabético`).
- Reglas de seguridad en `firestore.rules` con validación estricta de campos, longitudes, esquema URL (`http://` / `https://`) y valores permitidos.

## Estructura
- `index.html`: Estructura semántica y modales accesibles.
- `styles.css`: Sistema visual botánico editorial con paleta marfil/esmeralda/salvia/ámbar.
- `app.js`: Lógica CRUD y renderizado seguro con `textContent`.
- `firebase-config.js`: Inicialización de Firebase Web SDK v11.6.0.
- `firestore.rules` & `firestore.indexes.json`: Reglas e índices de Cloud Firestore.
- `assets/images/`: Ilustraciones personalizadas en acuarela botánica.
