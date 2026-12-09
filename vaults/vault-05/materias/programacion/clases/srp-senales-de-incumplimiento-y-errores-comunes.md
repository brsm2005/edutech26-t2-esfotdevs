---
materia: Programación
tipo: resumen
fuente: chatgpt
fecha: 2026-12-09
---
# SRP: señales de incumplimiento y errores comunes

Señales de alerta: una clase cambia cuando cambia la base de datos y también cuando cambia el formato de un correo; contiene lógica de negocio, acceso a infraestructura y presentación mezclados; o acumula métodos sin relación. Error común: interpretar SRP como 'una clase debe tener un solo método'. Otra equivocación es crear una clase por cada pequeña operación, generando complejidad innecesaria. Pregunta práctica: ¿qué razones independientes podrían obligarme a modificar este módulo? Si hay varias, evalúa separar responsabilidades.

## Conceptos relacionados
- [[principio-de-responsabilidad-unica-srp|Principio de responsabilidad única]]
- [[cohesion|Cohesión]]
- [[mantenibilidad|Mantenibilidad]]
- [[silabo-programacion|Programación]]