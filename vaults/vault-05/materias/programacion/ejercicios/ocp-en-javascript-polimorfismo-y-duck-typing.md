---
materia: Programación
tipo: ejercicio
fuente: chatgpt
fecha: 2026-12-09
---
# OCP en JavaScript: polimorfismo y duck typing

class PagoTarjeta { pagar(cantidad) { console.log('Tarjeta:', cantidad); } } class PagoPayPal { pagar(cantidad) { console.log('PayPal:', cantidad); } } class ProcesadorPagos { procesar(pasarela, cantidad) { pasarela.pagar(cantidad); } }. Uso: const procesador = new ProcesadorPagos(); procesador.procesar(new PagoTarjeta(), 100); procesador.procesar(new PagoPayPal(), 200). Para extender: class PagoTransferencia { pagar(cantidad) { console.log('Transferencia:', cantidad); } }; procesador.procesar(new PagoTransferencia(), 300). El procesador solo espera un objeto con pagar(cantidad): ese contrato implícito es duck typing y las implementaciones intercambiables muestran polimorfismo.

## Conceptos relacionados
- [[principio-abierto-cerrado-ocp|Principio abierto/cerrado]]
- [[ocp-aplicado-con-polimorfismo-y-duck-typing-en-javascript|Polimorfismo]]
- [[srp-en-javascript-ejemplo-antes-y-despues|JavaScript]]
- [[silabo-programacion|Programación]]