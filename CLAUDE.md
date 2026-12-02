# Zentralia / Kaizen IA — instrucciones para cualquier sesión de Claude

Este repositorio es el sistema Zentralia (Oficina central, paneles de empresas, panel del cliente) y **la memoria del proyecto**.
Lo que no está escrito aquí no se recuerda entre sesiones: al terminar cada tarea, se anota en `memoria/`.

## Antes de empezar, leer
0. `memoria/PLAN-DICIEMBRE.md` — **el plan por fechas de diciembre 2026 (manda sobre el orden)**.
1. `memoria/MEMORIA-PROYECTO.md` — historia y decisiones del proyecto (lo más reciente está al final).
2. `memoria/PLAN-MAESTRO-PENDIENTES.md` — **lista única de todo lo que falta** (1 dic): lo que hace Claude solo (paquete unificado), lo que se hace juntos y lo que depende de Meta.
3. `memoria/CHECKLIST-META.md` — lista única de lo que falta con Meta (WhatsApp, Facebook, Instagram, anuncios), paso a paso.
4. `memoria/PLAN-REDES-SOMOS-VIAJES.md` — plan de redes, permisos de Meta, pruebas hechas, prioridades y recordatorios.
5. Según la tarea: `memoria/PLAN-CAJA.md` (caja, recibos, socios), `memoria/PLAN-PANEL-CLIENTE.md` (panel del cliente, PEX), `memoria/INSTALAR-PANEL.md` (cómo se instala en el servidor).

## Cómo trabajar con el dueño (Christian, Kaizen IA)
- Todo en **español**, sencillo, sin jerga. Pasos numerados y guiados uno por uno; nunca varias tareas mezcladas.
- Antes de algo complejo: 3–4 preguntas como lista de opciones, con la recomendada primero.
- No inventar datos. Si algo no se puede verificar, decirlo.
- **Nunca** pedir ni pegar claves, tokens o contraseñas en el chat ni en el repositorio. Los números de cuentas bancarias los pone el dueño en Oficina, no van al repositorio.
- Cada cambio se entrega como paquete `zentralia-actualizacion.zip` **con el comando completo de instalación** (está en `memoria/INSTALAR-PANEL.md`).
- No poner identificadores de modelos de IA en commits ni en el código.
- Probar antes de entregar (pruebas con datos de prueba; nunca mandar correos de prueba a operaciones@).
- Guardar cada avance en el repositorio (commit y push a la rama de trabajo).

## Prioridades actuales (30 nov)
1. Meta y WhatsApp completos (ver `memoria/CHECKLIST-META.md`).
2. Ideas: recordatorios por WhatsApp, encuestas, enlace de pago, menciones/historias, publicidad automatizada.
3. Al final (recordárselo al dueño): chat de páginas web y TikTok.

## Si trabajan dos sesiones a la vez
- Antes de empezar: `git pull` de la rama. Al terminar: commit y push.
- No tocar a la vez los mismos archivos; anotar en `memoria/MEMORIA-PROYECTO.md` qué está haciendo cada sesión.
