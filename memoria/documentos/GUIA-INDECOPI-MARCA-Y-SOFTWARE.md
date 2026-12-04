# Guía para INDECOPI: registrar la marca y el software (4 dic 2026)

Para: Christian (Kaizen Consulting IA). Llévala al abogado de marcas.
**No es asesoría legal.** Los montos salen de guías publicadas para 2026 y **no coinciden todos**; confírmalos en gob.pe / INDECOPI antes de pagar.

---

## A. Registrar las marcas

**Qué se registra:** «Zentralia App» y «Kaizen Consulting IA».
**Clases (Clasificación de Niza):**

| Clase | Para qué |
|---|---|
| 9 | Software (programas descargables o instalables). |
| 42 | Software en la nube (SaaS), desarrollo y diseño de software. |
| 35 | Publicidad, marketing y gestión de negocios (lo que hace Kaizen con redes y anuncios). |

Cada marca en cada clase se paga aparte: **2 marcas × 3 clases = 6 pagos**.

**Costo aproximado (según guías 2026, verificar):**

| | Por clase | 6 clases |
|---|---|---|
| Tasa normal | S/ 534.90 | ≈ S/ 3,209 |
| Tasa MYPE (Ley 31724, con RUC activo y REMYPE vigente) | S/ 401.20 | ≈ S/ 2,407 |

Algunas guías dan montos un poco menores para las clases adicionales de una misma solicitud. A esto se suman los honorarios del abogado. La tasa **no se devuelve** si la marca se niega, por eso conviene buscar antecedentes primero.

**Pasos:**
1. **Buscar antes (gratis):** en «BuscaTuMarca» de INDECOPI, revisar si ya hay marcas parecidas a «Zentralia» o «Kaizen» en las clases 9, 42 y 35. Ojo: «Kaizen» es una palabra muy usada; el abogado dirá si conviene registrar la marca con logo (mixta) en vez de solo el nombre.
2. **Decidir el tipo:** solo nombre (denominativa) o nombre con logo (mixta). Con logo se protege también el diseño.
3. **Tener listo:** RUC de Kaizen Consulting IA (y REMYPE si se pide el descuento), datos del titular y el logo en buena calidad.
4. **Pagar** la tasa (Págalo.pe o Banco de la Nación) y **presentar** la solicitud por la plataforma virtual de INDECOPI (trámite «Registrar la marca de producto o servicio de tu negocio»).
5. **Publicación:** si está bien, se publica gratis en la Gaceta Electrónica y hay **30 días hábiles** para oposiciones.
6. **Resolución:** si nadie se opone y no hay problemas, INDECOPI otorga el registro (dura 10 años y se renueva).
7. **Después:** recién ahí se pone **®** en «Zentralia App» y «Kaizen Consulting IA». En el sistema es un cambio de una línea (avísame y lo hago).

---

## B. Registrar el software como obra (derecho de autor)

**Qué se registra:** el programa «Zentralia App» (Oficina, panel de correo con IA y Operaciones, Zentralia Desk y Zentralia WB) a nombre de **Kaizen Consulting IA**.
**Dónde:** INDECOPI, Dirección de Derecho de Autor, **Registro Virtual de Obras** (acepta software en línea).
**Costo:** las guías dan cifras distintas (entre ≈ S/ 195 y ≈ S/ 390). **Confirmar en el TUPA vigente.**

**Qué suelen pedir y qué ya tenemos listo:**

| Piden | Estado |
|---|---|
| Datos del titular (RUC y representante si es empresa) | Lo pones tú. |
| Datos de quienes hicieron el programa | Lo defines con el abogado (ver punto C). |
| Código fuente (o una parte) | Está en el repositorio; se puede sacar una copia del día. |
| Manual o descripción del programa | **Listo:** `memoria/documentos/Arquitectura-Zentralia-App.pdf` (anexo técnico, 24 páginas) y los manuales del alta. |
| Título, fecha de creación y versión | «Zentralia App», creado en 2026; la historia del repositorio muestra las fechas de cada cambio. |

---

## C. Preguntas para llevar al abogado

1. ¿Conviene registrar las marcas solo con nombre o con logo? ¿«Kaizen» tiene riesgo de choque con marcas existentes?
2. ¿Kaizen Consulting IA califica para la tasa MYPE?
3. El sistema se hizo con ayuda de herramientas de inteligencia artificial, bajo la dirección y decisiones del dueño. ¿Cómo se declara la autoría en el registro del software?
4. ¿Qué parte del código conviene presentar (todo o una muestra) y cómo se protege la confidencialidad?
5. Revisar y ajustar el borrador `LICENCIA.md` (licencia de uso para los clientes) y agregar una cláusula de propiedad intelectual en los contratos.
6. ¿Registrar también el dominio y los nombres en redes sociales a nombre de la empresa?

---

## D. Lo técnico que ya quedó hecho en el sistema (4 dic)

- Sello «© Kaizen Consulting IA · Zentralia App» en pantallas de entrada, Desk, PDF, recibos, vouchers, proformas, cierres de caja, manuales y correos del sistema.
- Código de verificación **ZEN-XXXX-XXXX + QR** en cada documento; quien lo escanea ve en `/v/<código>` que es auténtico.
- Datos de autor dentro de los PDF y de las imágenes que crea la IA; marca de agua opcional en los PDF (y la que ya tenía Operaciones en Plantillas).
- Licencia de uso (`LICENCIA.md`) y aviso de autoría al inicio de cada archivo del código.

## Fuentes consultadas (4 dic 2026)
- gob.pe — Registrar la marca de producto o servicio de tu negocio en Indecopi: https://www.gob.pe/333-registrar-la-marca-de-producto-o-servicio-de-tu-negocio-en-indecopi
- gob.pe — Indecopi habilita el registro de software en el Registro Virtual de Obras: https://www.gob.pe/institucion/indecopi/noticias/906591-el-indecopi-habilita-servicio-para-que-creadores-de-software-registren-sus-programas-a-traves-de-la-plataforma-de-registro-virtual-de-obras
- Brandlima (tasas por clase y MYPE): https://brandlima.com/blog/como-registrar-marca-indecopi-costo/
- Rozas Abogados (tasa MYPE): https://rozasabogados.pe/registrar-marca
- Trámites Perú (registro de obra): https://tramitesperu.com/indecopi/registro-obra/
- Legaly (requisitos del registro de software): https://www.legaly.pe/servicios/registro-de-software
