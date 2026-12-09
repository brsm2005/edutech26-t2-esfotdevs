---
materia: Programación
tipo: resumen
fuente: chatgpt
fecha: 2026-12-09
---
# OCP aplicado con polimorfismo y duck typing en JavaScript

Ejemplo: en vez de hacer que ProcesadorPagos tenga condiciones para tarjeta, PayPal y transferencia, cada implementación ofrece un método pagar(cantidad). El procesador recibe cualquier objeto que cumpla ese contrato y delega en pasarela.pagar(cantidad). Así se agregan nuevos medios de pago sin modificar el procesador. JavaScript permite este contrato implícito mediante duck typing; el ejemplo también utiliza polimorfismo. OCP no prohíbe los if: busca evitar que el módulo central deba cambiar por cada nueva variante.

## Conceptos relacionados
- [[principio-abierto-cerrado-ocp|Principio abierto/cerrado]]
- [[polimorfismo|Polimorfismo]]
- [[duck-typing|Duck typing]]
- [[contrato|Contrato]]
- [[silabo-programacion|Programación]]