import type { LegalTexts } from "./types";

/**
 * Textos legales de Cortame en castellano (RF-61, ADR 0018). Versión del 1 de diciembre de 2026.
 * BORRADOR: tiene que revisarlo una persona con formación jurídica (docs/legal/revision-juridica.md).
 * Lo marcado con [COMPLETAR: ...] son datos del titular que no se inventan.
 * Si cambia el contrato de encargo, cambia también PROCESSING_AGREEMENT_VERSION (packages/core).
 */
export const legalEs: LegalTexts = {
  privacy: {
    title: "Política de privacidad",
    intro:
      "Aquí te contamos qué datos trata Cortame, para qué, cuánto tiempo y qué puedes hacer. Si reservas en un salón, el responsable de tus datos es el salón y Cortame solo los guarda por su cuenta.",
    sections: [
      {
        heading: "Quién es el responsable",
        content: [
          "Responsable del tratamiento de los datos de las cuentas de Cortame y de esta web: [COMPLETAR: nombre o razón social], con NIF [COMPLETAR: NIF] y domicilio en [COMPLETAR: domicilio]. Contacto para privacidad: [COMPLETAR: email de contacto].",
          "Cortame no tiene delegado de protección de datos porque no está obligado a nombrarlo (artículo 37 del RGPD y artículo 34 de la LOPDGDD). [COMPLETAR: confirmar con el jurista].",
        ],
      },
      {
        heading: "Dos papeles distintos",
        content: [
          "Cortame es una agenda online para peluquerías y barberías. Según de quién sean los datos, Cortame tiene un papel u otro:",
          {
            list: [
              "Datos de los salones y de su equipo (cuentas, email, salón, horarios): Cortame es el responsable. Esta política explica ese tratamiento.",
              "Datos de los clientes de cada salón (nombre, móvil, email y citas): el responsable es el salón y Cortame es su encargado del tratamiento (artículo 28 del RGPD). Cortame solo los trata siguiendo las instrucciones del salón, según el contrato de encargo. La información para los clientes está en la página de privacidad de cada salón, enlazada desde su página de reservas.",
            ],
          },
        ],
      },
      {
        heading: "Qué datos tratamos y para qué",
        content: [
          {
            list: [
              "Cuenta de peluquería: email, contraseña (guardada cifrada por el proveedor de autenticación, nunca en claro), el segundo factor de verificación si lo activas y el idioma. Sirve para que entres en tu panel y para enviarte los correos de acceso.",
              "Salón: nombre, dirección de la página, teléfono, dirección postal, zona horaria, horarios, servicios y equipo. Sirve para prestar el servicio de agenda y reservas.",
              "Equipo: nombre de cada profesional y, si el salón le invita, su email. La invitación caduca a los 7 días.",
              "Seguridad: para frenar abusos, la web cuenta los intentos de reserva por dirección IP. La IP no se guarda en claro, solo un código cifrado (HMAC) que se descarta al cabo de 1 día. El proveedor de alojamiento guarda registros técnicos de las peticiones durante un tiempo corto [COMPLETAR: confirmar plazos con el jurista, ver el registro de tratamientos].",
              "Avisos en tu dispositivo (opcional): si los activas, guardamos la dirección que el servicio de avisos de tu navegador (Google, Apple o Mozilla) da a ese dispositivo y las claves para cifrarle los avisos, junto a tu cuenta y tu idioma. Sirve para avisarte de una cita nueva o cancelada. El aviso dice el día, la hora y el servicio, nunca el nombre ni el teléfono del cliente. Puedes desactivarlos cuando quieras y se borran.",
              "Registro de actividad del salón: quién descargó datos, cambió el equipo o suprimió a un cliente, y cuándo. Guarda el identificador de la cuenta, nunca datos de los clientes. Solo lo ve el propietario y nadie puede cambiarlo, para poder demostrar quién hizo qué.",
              "Buscador de salones: lo que escribes para buscar no se guarda.",
            ],
          },
          "Cortame no hace perfiles, no toma decisiones automatizadas sobre nadie (artículo 22 del RGPD), no vende datos y no usa analítica ni publicidad.",
        ],
      },
      {
        heading: "Por qué podemos tratarlos",
        content: [
          {
            list: [
              "Para darte el servicio que pides al crear tu cuenta y tu salón: es necesario para ejecutar el contrato (artículo 6.1.b del RGPD).",
              "Para proteger la web y las cuentas frente a abusos: interés legítimo en la seguridad del servicio (artículo 6.1.f y considerando 49 del RGPD).",
              "Para cumplir obligaciones legales, por ejemplo fiscales si hay facturas: obligación legal (artículo 6.1.c del RGPD).",
            ],
          },
        ],
      },
      {
        heading: "Cuánto tiempo los guardamos",
        content: [
          {
            list: [
              "Datos de la cuenta y del salón: mientras la cuenta esté activa. Si pides la baja, se borran en un plazo máximo de 30 días, salvo lo que la ley obligue a conservar, que queda bloqueado (artículo 32 de la LOPDGDD).",
              "Invitaciones al equipo: 7 días como máximo.",
              "Contadores de seguridad por IP: 1 día.",
              "Datos de los clientes de los salones: según las instrucciones del salón. Por defecto, un cliente sin ninguna cita en 24 meses se borra con su historial.",
            ],
          },
          "Cortame no guarda copias de seguridad propias de la base de datos [COMPLETAR: revisar si cambia el plan del proveedor].",
        ],
      },
      {
        heading: "A quién se comunican",
        content: [
          "No cedemos datos a terceros salvo obligación legal. Para funcionar, Cortame usa estos proveedores, que tratan los datos por cuenta de Cortame (encargados o subencargados):",
          {
            list: [
              "Supabase, Inc.: base de datos y autenticación. Los datos se alojan en Fráncfort (Alemania).",
              "Vercel Inc.: alojamiento de la web. Las funciones se ejecutan en Fráncfort (Alemania).",
              "Resend: envío de los correos. Envía desde Irlanda, pero guarda datos de la cuenta y registros en EE. UU.",
            ],
          },
          "Estas empresas son de Estados Unidos, así que puede haber transferencias internacionales. Se amparan en las cláusulas contractuales tipo de la Comisión Europea (artículo 46.2.c del RGPD) y, cuando la empresa está adherida, en el Marco de Privacidad de Datos UE-EE. UU. (artículo 45 del RGPD). La lista completa y actualizada está en el contrato de encargo.",
        ],
      },
      {
        heading: "Tus derechos",
        content: [
          "Puedes pedir el acceso a tus datos, su rectificación o supresión, la limitación del tratamiento, la portabilidad y oponerte al tratamiento (artículos 15 a 22 del RGPD). Escribe a [COMPLETAR: email de contacto]. Respondemos en un mes como máximo (artículo 12.3 del RGPD).",
          "Si eres cliente de un salón, pide tus derechos al salón. Si nos escribes a nosotros, se lo pasaremos al salón sin demora.",
          "Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos, en https://www.aepd.es (artículo 77 del RGPD).",
        ],
      },
      {
        heading: "Menores",
        content: [
          "Las cuentas de peluquería son para personas mayores de edad que gestionan un negocio. Cortame no está pensado para que lo usen menores de 14 años por su cuenta (artículo 7 de la LOPDGDD).",
        ],
      },
      {
        heading: "Seguridad",
        content: [
          "Aplicamos medidas técnicas y organizativas adecuadas al riesgo (artículo 32 del RGPD): conexión cifrada, permisos por salón en la base de datos, verificación en dos pasos disponible para propietarios, enlaces de gestión de cita aleatorios de los que solo guardamos un resumen cifrado, y ningún dato personal en los registros de errores. Si hay una brecha de seguridad, actuaremos según los artículos 33 y 34 del RGPD.",
        ],
      },
      {
        heading: "Cambios",
        content: [
          "Si cambia esta política, lo indicaremos aquí con la nueva fecha. Versión del 1 de diciembre de 2026.",
        ],
      },
    ],
  },

  legalNotice: {
    title: "Aviso legal",
    intro:
      "Los datos de quién está detrás de Cortame y las condiciones básicas para usar esta web, como pide la ley de servicios de la sociedad de la información.",
    sections: [
      {
        heading: "Titular de la web",
        content: [
          "En cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI-CE):",
          {
            list: [
              "Titular: [COMPLETAR: nombre o razón social].",
              "NIF: [COMPLETAR: NIF].",
              "Domicilio: [COMPLETAR: domicilio].",
              "Email de contacto: [COMPLETAR: email de contacto].",
              "Datos registrales: [COMPLETAR: inscripción en el Registro Mercantil, si es una sociedad; si es una persona autónoma, borrar esta línea].",
            ],
          },
          "La actividad no necesita autorización administrativa previa ni es una profesión regulada [COMPLETAR: confirmar con el jurista].",
        ],
      },
      {
        heading: "Qué es Cortame",
        content: [
          "Cortame es una agenda online y un sistema de reservas para peluquerías y barberías pequeñas. Los salones gestionan sus citas y sus clientes reservan sin crear cuenta. Cortame no cobra comisión por las citas de los clientes del salón. Precio para los salones: [COMPLETAR: precio y forma de pago, o indicar que es gratuito durante las pruebas].",
        ],
      },
      {
        heading: "Uso de la web",
        content: [
          "Quien usa la web se compromete a hacerlo de buena fe y conforme a la ley: no introducir datos de otras personas sin derecho a hacerlo, no intentar entrar en cuentas ajenas ni saltarse las medidas de seguridad, y no usar el servicio para enviar comunicaciones no solicitadas.",
          "Cada salón es responsable de la información que publica (servicios, precios, horarios) y de las citas con sus clientes. Cortame no presta los servicios de peluquería.",
        ],
      },
      {
        heading: "Propiedad intelectual",
        content: [
          "El diseño, los textos y el código de Cortame son de su titular, salvo los componentes de terceros con su propia licencia. Las fuentes tipográficas se usan con la licencia SIL Open Font License. Los nombres, logos y textos de cada salón son de su salón.",
        ],
      },
      {
        heading: "Responsabilidad",
        content: [
          "Cortame trabaja para que el servicio funcione siempre, pero puede haber interrupciones por mantenimiento o fallos de los proveedores. Cortame no responde de los daños causados por un mal uso de la web por parte de terceros.",
        ],
      },
      {
        heading: "Ley aplicable",
        content: [
          "Se aplica la ley española. Para cualquier conflicto, son competentes los juzgados que correspondan según la ley; si eres consumidor, los de tu domicilio [COMPLETAR: revisar con el jurista].",
          "Más información: política de privacidad, política de cookies y declaración de accesibilidad, enlazadas al pie de cada página.",
        ],
      },
    ],
  },

  cookies: {
    title: "Política de cookies",
    intro:
      "Cortame solo usa las cookies imprescindibles para que puedas entrar en tu cuenta, y una más si tú pides que te recordemos. No usa cookies de analítica ni de publicidad, y por eso no hay banner.",
    sections: [
      {
        heading: "Qué es una cookie",
        content: [
          "Una cookie es un pequeño archivo que una web guarda en tu navegador. La ley española la regula en el artículo 22.2 de la LSSI-CE, que también se aplica a tecnologías parecidas.",
        ],
      },
      {
        heading: "Qué cookies usamos",
        content: [
          "Solo cookies técnicas y propias. Si solo miras la web o reservas una cita, Cortame no guarda ninguna cookie en tu navegador (salvo la del modo claro u oscuro si tú la cambias). Si entras en tu cuenta de peluquería, son de sesión y se borran al cerrar el navegador, salvo que marques «Recordarme en este dispositivo».",
          {
            list: [
              "sb-…-auth-token (puede ir dividida en sb-…-auth-token.0, .1…): guarda la sesión cuando entras en tu cuenta de peluquería. Propia. Dura hasta que cierras el navegador o la sesión; con «Recordarme», hasta 400 días.",
              "cortame_recordar: guarda que pediste que te recordemos en este navegador. Propia. Solo existe si marcas la casilla. Mientras esperas el enlace de acceso dura 15 minutos, y solo vale si lo abres en este mismo navegador; después, 400 días o hasta que cierras la sesión.",
              "cortame_tema: guarda si prefieres el modo claro o el oscuro. Propia. Solo existe si pulsas el botón de modo oscuro o claro. Dura 1 año. Es una cookie de personalización de la interfaz que eliges tú, exenta de consentimiento según la Guía de la AEPD (2024); no se usa para nada más.",
              "sb-…-auth-token-code-verifier: comprueba que el enlace de acceso que te enviamos por correo lo abres tú (flujo PKCE). Propia. Se borra al terminar de entrar o al cerrar el navegador.",
            ],
          },
          "Los puntos suspensivos son un código fijo del proyecto. Cortame no usa almacenamiento local del navegador (localStorage) ni técnicas de huella digital.",
          "Si activas los avisos de citas en tu panel, el navegador guarda en ese dispositivo un pequeño programa de Cortame (service worker) y una suscripción para recibirlos. Es una tecnología parecida a las cookies que solo se usa para el servicio que tú pides al pulsar «Activar avisos», así que no necesita consentimiento aparte (artículo 22.2 de la LSSI-CE). Se borra al pulsar «Desactivar avisos» o al borrar los datos del sitio en tu navegador.",
        ],
      },
      {
        heading: "Por qué no hay banner",
        content: [
          "La ley no pide consentimiento para las cookies estrictamente necesarias para prestar un servicio que tú pides, como mantener abierta tu sesión (artículo 22.2 de la LSSI-CE). La Guía sobre el uso de las cookies de la AEPD (2024) incluye entre ellas las de autenticación de sesión. Aun así, te informamos de ellas, como recomienda esa guía.",
          "Si algún día usamos otras cookies, te pediremos permiso antes y podrás rechazarlas igual de fácil que aceptarlas.",
        ],
      },
      {
        heading: "Si marcas «Recordarme en este dispositivo»",
        content: [
          "Al entrar puedes marcar la casilla «Recordarme en este dispositivo». Entonces la sesión dura más que el navegador: hasta 400 días. La Guía de la AEPD solo exime de consentimiento a las cookies de autenticación de sesión, así que te lo pedimos con esa casilla, que empieza sin marcar (RGPD art. 4.11 y considerando 32).",
          "Puedes retirar el consentimiento en cualquier momento y con la misma facilidad (RGPD art. 7.3): pulsa «Cerrar sesión» y borraremos la cookie cortame_recordar, o bórrala desde tu navegador. La próxima vez que entres, si no marcas la casilla, la sesión volverá a cerrarse al cerrar el navegador.",
          "No la marques en un ordenador que usen otras personas.",
        ],
      },
      {
        heading: "Cómo borrarlas",
        content: [
          "Puedes borrar o bloquear las cookies desde los ajustes de tu navegador. Si bloqueas las de sesión, no podrás entrar en tu cuenta de peluquería, pero sí reservar.",
        ],
      },
      {
        heading: "Cambios",
        content: ["Versión del 1 de diciembre de 2026."],
      },
    ],
  },

  accessibility: {
    title: "Declaración de accesibilidad",
    intro:
      "Queremos que cualquier persona pueda reservar y gestionar su salón con Cortame, también con lector de pantalla, solo con teclado o con el texto grande.",
    sections: [
      {
        heading: "Compromiso",
        content: [
          "Cortame se diseña para cumplir el nivel AA de las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2 del W3C. Lo hacemos de forma voluntaria: el Real Decreto 1112/2018 se aplica al sector público, y la aplicación a Cortame de la Ley 11/2023, que traspone la Directiva (UE) 2019/882, está pendiente de revisión [COMPLETAR: confirmar con el jurista; la directiva excluye a las microempresas que prestan servicios, considerando 70].",
          "Esta declaración se aplica a la web de Cortame: portada, buscador, páginas de reserva de los salones, gestión de citas y panel de los salones.",
        ],
      },
      {
        heading: "Situación de cumplimiento",
        content: [
          "Parcialmente conforme con WCAG 2.2 AA. Cada cambio pasa pruebas automáticas con axe en móvil y escritorio, pero aún falta una revisión manual completa con lectores de pantalla.",
          "Lo que sabemos que aún no es accesible del todo:",
          {
            list: [
              "Los textos legales solo están en castellano y catalán. En los demás idiomas se muestra la versión en castellano.",
              "Las traducciones al inglés, al alemán y al árabe son automáticas y pueden tener errores. Se avisa en cada página.",
              "Falta la revisión manual con VoiceOver y TalkBack.",
            ],
          },
        ],
      },
      {
        heading: "Qué hacemos para que sea accesible",
        content: [
          {
            list: [
              "Botones y enlaces de al menos 44 píxeles y foco siempre visible.",
              "Contraste suficiente en modo claro y oscuro.",
              "Formularios con etiquetas y errores que se leen junto a cada campo.",
              "Respeto de la preferencia de reducir el movimiento.",
              "Un enlace para saltar al contenido principal en cada página.",
              "Tipografía Atkinson Hyperlegible, pensada para leerse bien con baja visión.",
            ],
          },
        ],
      },
      {
        heading: "Cuéntanos si algo no funciona",
        content: [
          "Si encuentras una barrera o necesitas la información en otro formato, escríbenos a [COMPLETAR: email de contacto]. Te responderemos en un plazo máximo de 20 días hábiles [COMPLETAR: confirmar plazo con el jurista].",
        ],
      },
      {
        heading: "Preparación de esta declaración",
        content: [
          "Preparada el 1 de diciembre de 2026 mediante autoevaluación, con las pruebas automáticas de cada cambio. Se revisará con cada versión importante y, como mínimo, una vez al año.",
        ],
      },
    ],
  },

  processingAgreement: {
    title: "Contrato de encargo del tratamiento",
    intro:
      "Tu salón es el responsable de los datos de tus clientes y Cortame los guarda por tu cuenta. La ley obliga a firmar este contrato (artículo 28 del RGPD). Lo aceptas al crear el salón. Resumen: Cortame solo usa los datos para darte la agenda, los protege, no los vende y los borra cuando tú lo pidas o te des de baja.",
    sections: [
      {
        heading: "1. Partes",
        content: [
          "Responsable del tratamiento: el salón que crea su cuenta en Cortame, representado por la persona que acepta este contrato.",
          "Encargado del tratamiento: [COMPLETAR: nombre o razón social], con NIF [COMPLETAR: NIF] y domicilio en [COMPLETAR: domicilio], titular de Cortame. Contacto: [COMPLETAR: email de contacto].",
          "Este contrato sigue el artículo 28 del RGPD y las directrices de la AEPD para contratos entre responsables y encargados. Versión del 1 de diciembre de 2026.",
        ],
      },
      {
        heading: "2. Objeto, duración y finalidad",
        content: [
          "Cortame trata los datos de los clientes del salón solo para prestarle el servicio de agenda y reservas online: guardar las citas, mostrar los huecos libres, enviar a los clientes los correos de sus citas y dejarles gestionar la cita con su enlace.",
          "El contrato dura lo mismo que la cuenta del salón. Al terminar, se aplica la cláusula 10.",
        ],
      },
      {
        heading: "3. Datos y personas afectadas",
        content: [
          {
            list: [
              "Personas: clientes del salón y, si el salón los da de alta, sus profesionales.",
              "Datos de clientes: nombre, móvil, email opcional, idioma, citas (servicio, profesional, fecha, estado, si llegó o no vino) y la fecha en que aceptaron la información de privacidad.",
              "Datos de profesionales: nombre, horarios y ausencias (solo las fechas, nunca el motivo).",
            ],
          },
          "El salón no debe introducir categorías especiales de datos, como datos de salud (artículo 9 del RGPD). Cortame no tiene campos para ellos.",
        ],
      },
      {
        heading: "4. Obligaciones del salón",
        content: [
          {
            list: [
              "Tener una base legal para tratar los datos de sus clientes y darles la información de los artículos 13 y 14 del RGPD. Cortame le da la primera capa en la reserva y una página de privacidad de su salón, que el salón debe revisar.",
              "Atender los derechos de sus clientes, con la ayuda de Cortame.",
              "Dar instrucciones lícitas y por escrito. La configuración del panel cuenta como instrucción.",
              "Proteger el acceso a su cuenta y activar la verificación en dos pasos.",
            ],
          },
        ],
      },
      {
        heading: "5. Obligaciones de Cortame",
        content: [
          {
            list: [
              "Tratar los datos solo siguiendo las instrucciones documentadas del salón, también en las transferencias internacionales, y avisarle si una instrucción le parece contraria a la ley (artículo 28.3.a del RGPD).",
              "Garantizar que quien trate los datos se ha comprometido a la confidencialidad (artículo 28.3.b).",
              "Aplicar las medidas de seguridad del anexo II (artículos 28.3.c y 32).",
              "Ayudar al salón a responder a los derechos de sus clientes (artículo 28.3.e). Si un cliente escribe a Cortame, Cortame lo pasa al salón sin demora.",
              "Ayudar al salón con la seguridad, las brechas, las evaluaciones de impacto y las consultas previas (artículos 32 a 36, artículo 28.3.f).",
              "No usar los datos para fines propios, no venderlos y no cederlos.",
              "Llevar el registro de actividades de tratamiento como encargado (artículo 30.2).",
            ],
          },
        ],
      },
      {
        heading: "6. Subencargados",
        content: [
          "El salón autoriza de forma general que Cortame use los subencargados del anexo I. Cortame les impone por contrato las mismas obligaciones de protección de datos (artículo 28.4).",
          "Antes de añadir o cambiar un subencargado, Cortame avisará al salón por email con al menos 30 días de antelación. El salón puede oponerse y, si no hay acuerdo, darse de baja y llevarse sus datos (artículo 28.2).",
        ],
      },
      {
        heading: "7. Transferencias internacionales",
        content: [
          "Los datos se alojan en la Unión Europea. Algunos subencargados son empresas de EE. UU. y pueden acceder a ellos para dar soporte o enviar correos. Esas transferencias se amparan en las cláusulas contractuales tipo de la Comisión Europea (artículo 46.2.c del RGPD) o en el Marco de Privacidad de Datos UE-EE. UU. (artículo 45), según el anexo I.",
        ],
      },
      {
        heading: "8. Brechas de seguridad",
        content: [
          "Si Cortame detecta una brecha que afecte a los datos del salón, se lo notificará sin dilación indebida y, a ser posible, en menos de 48 horas, con la información del artículo 33.3 del RGPD para que el salón pueda avisar a la AEPD en 72 horas si hace falta (artículo 33.2).",
        ],
      },
      {
        heading: "9. Conservación",
        content: [
          "Siguiendo esta instrucción del salón, Cortame borra cada día a los clientes que llevan 24 meses sin ninguna cita, pasada ni futura, con todo su historial (principio de limitación del plazo de conservación, artículo 5.1.e del RGPD). El salón también puede borrar un cliente cuando quiera [COMPLETAR: el borrado desde el panel llega con RF-60].",
        ],
      },
      {
        heading: "10. Fin del contrato",
        content: [
          "Cuando el salón se dé de baja, puede descargar antes sus datos. Después, Cortame los borra en un plazo máximo de 30 días, salvo que una ley obligue a conservarlos (artículo 28.3.g). Mientras no exista la baja desde el panel, el salón la pide escribiendo a [COMPLETAR: email de contacto].",
        ],
      },
      {
        heading: "11. Auditorías",
        content: [
          "Cortame pone a disposición del salón la información necesaria para demostrar que cumple este contrato y permite auditorías razonables, avisando con antelación (artículo 28.3.h).",
        ],
      },
      {
        heading: "12. Responsabilidad y ley aplicable",
        content: [
          "Cada parte responde de sus incumplimientos según el artículo 82 del RGPD. Se aplica la ley española [COMPLETAR: juzgados competentes, revisar con el jurista].",
        ],
      },
      {
        heading: "Anexo I. Subencargados",
        content: [
          {
            list: [
              "Supabase, Inc. (EE. UU.): base de datos y autenticación. Ubicación de los datos: Fráncfort, Alemania (UE). Garantía: contrato de encargo con cláusulas contractuales tipo [COMPLETAR: verificar en el DPA de Supabase].",
              "Vercel Inc. (EE. UU.): alojamiento de la web y ejecución del código en Fráncfort, Alemania (UE). Garantía: cláusulas contractuales tipo de 2021 (Decisión (UE) 2021/914) según su DPA. Su DPA se aplica a los planes Pro y Enterprise [COMPLETAR: contratar el plan adecuado antes de tratar datos reales].",
              "Resend (EE. UU.): envío de correos desde Irlanda (UE); los datos de la cuenta y los registros se guardan en EE. UU. Garantía: cláusulas contractuales tipo y Marco de Privacidad de Datos UE-EE. UU. según su DPA [COMPLETAR: verificar].",
            ],
          },
        ],
      },
      {
        heading: "Anexo II. Medidas de seguridad",
        content: [
          {
            list: [
              "Conexión cifrada (HTTPS) y cabeceras de seguridad estrictas.",
              "Seguridad a nivel de fila en la base de datos: cada salón solo ve sus datos. Pruebas automáticas de acceso cruzado en cada cambio.",
              "Verificación en dos pasos disponible para propietarios.",
              "Enlaces de gestión de cita aleatorios de 256 bits; en la base de datos solo se guarda su resumen cifrado.",
              "Las claves secretas solo están en el servidor.",
              "Ningún dato personal en registros de errores ni en analítica (no hay analítica).",
              "Límite de intentos en la reserva con la IP cifrada, que se descarta al cabo de 1 día.",
              "Minimización: solo los datos necesarios para la cita; sin fecha de nacimiento ni datos de salud.",
            ],
          },
        ],
      },
    ],
  },
};
