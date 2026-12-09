---
materia: Programación
tipo: ejercicio
fuente: chatgpt
fecha: 2026-12-09
---
# Ejemplo de código OCP: procesador de pagos

Implementación en JavaScript:

class PagoTarjeta {
    pagar(cantidad) {
        console.log(`Pagando $${cantidad} con tarjeta`);
    }
}

class PagoPayPal {
    pagar(cantidad) {
        console.log(`Pagando $${cantidad} con PayPal`);
    }
}

class ProcesadorPagos {
    procesar(pasarela, cantidad) {
        pasarela.pagar(cantidad);
    }
}

const procesador = new ProcesadorPagos();
procesador.procesar(new PagoTarjeta(), 100);
procesador.procesar(new PagoPayPal(), 200);

Para agregar otro medio de pago, se crea una nueva clase que implemente pagar(cantidad), sin modificar ProcesadorPagos. Ejemplo de extensión:

class PagoTransferencia {
    pagar(cantidad) {
        console.log(`Pagando $${cantidad} mediante transferencia`);
    }
}

procesador.procesar(new PagoTransferencia(), 300);

El procesador depende del contrato implícito pagar(cantidad), no de clases concretas. Esto aplica OCP mediante polimorfismo y duck typing.

## Conceptos relacionados
- [[principio-abierto-cerrado-ocp|Principio abierto/cerrado]]
- [[ocp-aplicado-con-polimorfismo-y-duck-typing-en-javascript|Polimorfismo]]
- [[silabo-programacion|Programación]]