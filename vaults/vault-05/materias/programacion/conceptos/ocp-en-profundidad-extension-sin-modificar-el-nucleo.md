---
materia: Programación
tipo: concepto
fuente: chatgpt
fecha: 2026-12-09
---
# OCP en profundidad: extensión sin modificar el núcleo

El Principio Abierto/Cerrado (OCP) propone que una unidad de software esté abierta a extender su comportamiento y cerrada a modificaciones repetidas cada vez que aparece una variante nueva. No significa que el código jamás se modifique: los cambios por errores o nuevas reglas siguen siendo posibles. La intención es proteger el código estable de cambios frecuentes y previsibles. Para lograrlo se puede depender de contratos estables y variar las implementaciones mediante polimorfismo, composición o funciones intercambiables. Así, agregar una variante suele requerir añadir código, no reescribir el módulo central.

## Conceptos relacionados
- [[principio-abierto-cerrado-ocp|Principio abierto/cerrado]]
- [[ocp-aplicado-con-polimorfismo-y-duck-typing-en-javascript|Polimorfismo]]
- [[composicion|Composición]]
- [[silabo-programacion|Programación]]