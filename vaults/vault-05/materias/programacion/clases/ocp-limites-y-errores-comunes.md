---
materia: Programación
tipo: resumen
fuente: chatgpt
fecha: 2026-12-09
---
# OCP: límites y errores comunes

OCP no obliga a eliminar todos los if ni a crear una jerarquía de clases para cada caso. Aplicarlo sin necesidad puede producir abstracciones prematuras y más complejidad que beneficio. Conviene identificar primero qué parte cambia con frecuencia y qué comportamiento se mantiene estable; después definir un contrato pequeño alrededor de esa variación. En JavaScript el contrato puede ser una función o un método esperado, aunque el lenguaje no lo imponga mediante interfaces. Comprueba que una nueva variante pueda incorporarse sin editar el núcleo que coordina el proceso.

## Conceptos relacionados
- [[principio-abierto-cerrado-ocp|Principio abierto/cerrado]]
- [[abstraccion|Abstracción]]
- [[ocp-en-javascript-polimorfismo-y-duck-typing|Duck typing]]
- [[silabo-programacion|Programación]]