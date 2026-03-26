## Recommendation Engine

### 📌 Descripción corta
`Recommendation Engine` es un backend de recomendación de libros basado en collaborative filtering clásico.  
Se enfoca en uso productivo: batch processing, read model optimizado y endpoint de baja latencia.

---

## 1. En qué consiste
 
Sistema backend para sugerir libros a usuarios:

- PostgreSQL como source of truth (users, books, purchases)
- Worker batch (Node.js) para precomputar recomendaciones
- MongoDB como read model rápido
- API Express para `GET /users/:id/recommendations`

---

## 2. Problema (por qué no hacerlo en tiempo real)

- Cálculo en tiempo real en cada request:
  - JOIN masivos + agregaciones en tablas transaccionales
  - Bloqueo en PostgreSQL y escalabilidad limitada
  - Latencia variable según tamaño de dataset
- Recomendaciones deben ser consistentes y con SLA bajo carga
- En una API pública, cada `GET` no puede depender de un pipeline de filtrado pesado

Decisión de diseño:
- separar procesamiento de recomendación (offline) y lectura (online)
- garantizar endpoints estables incluso con picos de tráfico

---

## 3. Solución (batch + precomputación)

- Ingesta: compras del usuario en PostgreSQL
- Batch worker Node.js ejecuta periódicamente:
  1. lee historial compras
  2. calcula vecinos y scores (collab filtering)
  3. escribe recomendaciones en MongoDB
- API lee desde MongoDB con baja latencia

Diseño:
- no ML = menos complejidad en stack, fácil explicación y mantenimiento
- cadencia (cada cuánto ejecuta el worker) ajustable según necesidad (minutos, horas, nocturno)

---

## 4. Arquitectura

![Diagrama](Diagrama.png)

Componentes principales:
- PostgreSQL: transaccional, normalizado, punto único de verdad
- Batch worker: lógica de precomputación
- MongoDB: documento por usuario + ranking prevalidado
- API Express: read-only sobre MongoDB

---

## 5. Data flow

1. Usuario compra libro → registro en PostgreSQL `purchases`
2. Evento cron (o scheduler) activa batch worker
3. Worker extrae:
   - `users`, `books`, `purchases` desde PostgreSQL
4. Worker calcula proximidades:
   - usuarios que comparten libros
   - libros equivalentes para recomendaciones
5. Worker escribe en MongoDB:
   - colección `recommendations` por `userId`
   - `[{ bookId, score, source }]`
6. Cliente consulta:
   - `GET /users/:id/recommendations`
   - API lee `recommendations` en MongoDB y responde

---

## 6. Lógica de colaboración (collaborative filtering simple)

El sistema utiliza una versión simple de collaborative filtering:
- Para un usuario, buscamos otros usuarios con compras similares
- Vemos qué libros han comprado ellos que este usuario no tiene
- Recomendamos los más repetidos (los más populares entre usuarios similares)

Reglas básicas:
- No recomendar libros ya comprados
- Devolver solo los mejores (top K)

Decisión técnica:
- usar lógica determinista, vectorizable, fácil
- precomputación evita cálculos in-line

---

## 7. Trade-offs e índices

### Latencia vs frescura
- + latencia muy baja en API (lectura desde read model)
- - frescura eventual: recomendaciones reflejan último batch, no cada compra instantáneamente
- + estabilidad bajo carga picos

### Consistencia
- CQRS light:
  - Write side: PostgreSQL (source of truth)
  - Read side: MongoDB (query-optimized)
  - Asíncrono → eventual consistency

### Índices y optimizaciones
- PostgreSQL:
  - `purchases(user_id, book_id)`
  - `purchases(book_id)`
  - `users(id)`, `books(id)`
- MongoDB:
  - `recommendations(userId)`
  - `recommendations(userId, "items.bookId")` si hay filtros

---

## 8. Stack

- Node.js
- Express (API)
- PostgreSQL (source of truth)
- MongoDB (read model / recomendation store)
- SQL scripts (`tablaData.sql`, `tablas.sql`)

---

## 9. How to run (setup básico)

1. clonar repo
2. instalar dependencias
   - `npm install`
3. configurar env:
    - `MONGO_URI=mongodb://...`
    - `PG_USER=`
    - `PG_PASSWORD=`
    - `PG_HOST=`
    - `PG_PORT=5432`
    - `PG_DATABASE=`
4. iniciar DB y datos:
   - ejecutar `tablaData.sql` / `tablas.sql` en PostgreSQL
5. ejecutar batch worker
   - `node recomendador.js`
6. iniciar API
   - `node server.js` (expone `GET /users/:id/recommendations`)
7. test manual:
   - `curl http://localhost:3000/users/1/recommendations`

---

## 11. Limitaciones:
- Llamada adicional a la API en el endpoint
- Podría ser optimizada embebiendo los datos de los libros en Mongo
- Trade-off entre consistencia y latencia

---

## 12. Mejoras futuras

- Mejorar el ranking:
    - dar más peso a compras recientes
    - afinar cómo se ordenan las recomendaciones
- Mezclar enfoques:
    - combinar comportamiento de usuarios con categorías/libros similares
- Actualizaciones más rápidas:
    - en lugar de recalcular todo, actualizar solo lo necesario cuando haya nuevas compras
- Cache:
    - usar Redis para servir recomendaciones aún más rápido
- Métricas:
    - medir latencia, frescura de los datos y cobertura de recomendaciones