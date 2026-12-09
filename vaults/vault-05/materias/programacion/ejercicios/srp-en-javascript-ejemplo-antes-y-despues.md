---
materia: Programación
tipo: ejercicio
fuente: chatgpt
fecha: 2026-12-09
---
# SRP en JavaScript: ejemplo antes y después

Diseño mezclado: class Estudiante { constructor(nombre) { this.nombre = nombre; } guardar() { console.log('Guardando en BD'); } generarReporte() { console.log('Creando PDF'); } }. La clase mezcla el modelo, la persistencia y la presentación del reporte. Separación: class Estudiante { constructor(nombre) { this.nombre = nombre; } }; class EstudianteRepository { guardar(estudiante) { console.log('Guardando', estudiante.nombre); } }; class ReporteEstudiante { generar(estudiante) { console.log('PDF de', estudiante.nombre); } }. Cada clase tiene un motivo de cambio más claro; el repositorio guarda y el generador presenta.

## Conceptos relacionados
- [[principio-de-responsabilidad-unica-srp|Principio de responsabilidad única]]
- [[ocp-aplicado-con-polimorfismo-y-duck-typing-en-javascript|JavaScript]]
- [[separacion-de-responsabilidades|Separación de responsabilidades]]
- [[silabo-programacion|Programación]]