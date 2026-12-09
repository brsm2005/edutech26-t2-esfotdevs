---
materia: Programación
tipo: concepto
fuente: chatgpt
fecha: 2026-12-09
---
# SRP en profundidad: responsabilidad y motivo de cambio

El Principio de Responsabilidad Única (SRP) indica que un módulo debe tener una sola razón principal para cambiar. Una responsabilidad no equivale a un método: agrupa tareas que sirven al mismo propósito y cambian por el mismo actor o necesidad. Por ejemplo, representar los datos de un estudiante, persistirlos y generar un PDF responden a motivos de cambio distintos. Separarlas reduce el acoplamiento entre tareas y permite modificar una parte sin afectar innecesariamente a las demás. SRP busca alta cohesión y cambios localizados, no multiplicar clases sin criterio.

## Conceptos relacionados
- [[principio-de-responsabilidad-unica-srp|Principio de responsabilidad única]]
- [[cohesion|Cohesión]]
- [[acoplamiento|Acoplamiento]]
- [[silabo-programacion|Programación]]