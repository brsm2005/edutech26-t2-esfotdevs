---
materia: Programación
tipo: ejercicio
fuente: chatgpt
fecha: 2026-12-09
---
# OCP en JavaScript: ejemplo rígido con condicionales

Ejemplo inicial: class ProcesadorPagos { procesar(tipo, cantidad) { if (tipo === 'tarjeta') console.log('Tarjeta', cantidad); else if (tipo === 'paypal') console.log('PayPal', cantidad); else if (tipo === 'transferencia') console.log('Transferencia', cantidad); } }. Cada nuevo medio obliga a editar el procesador y añadir otra rama. El problema no es que if sea malo: es que el módulo central conoce cada variante y cambia por cada incorporación. Para un conjunto pequeño y estable de opciones, un condicional puede ser perfectamente razonable; OCP importa cuando las variantes crecen o cambian con frecuencia.

## Conceptos relacionados
- [[principio-abierto-cerrado-ocp|Principio abierto/cerrado]]
- [[condicional|Condicional]]
- [[acoplamiento|Acoplamiento]]
- [[silabo-programacion|Programación]]