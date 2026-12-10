---
materia: Programación
tipo: concepto
fuente: claude
fecha: 2026-12-09
---
# Future, async y await en Dart

En Dart, una función async devuelve un Future, que representa un valor que llegará más tarde. Con await se espera ese resultado sin bloquear el programa. Ejemplo: await Future.delayed(Duration(seconds: 1)) simula una espera de 1 segundo; main puede ser Future<void> main() async para usar await.

## Conceptos relacionados
- [[future|Future]]
- [[async|Async]]
- [[await|Await]]
- [[silabo-programacion|Programación]]