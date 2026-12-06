import type { LegalTexts } from "./types";

/**
 * Textos legals de Cortame en català (RF-61, ADR 0018). Versió de l'1 de desembre de 2026.
 * Mateixa estructura que es.ts (un test ho comprova). ESBORRANY pendent de revisió jurídica.
 */
export const legalCa: LegalTexts = {
  privacy: {
    title: "Política de privacitat",
    intro:
      "Aquí t'expliquem quines dades tracta Cortame, per a què, quant de temps i què pots fer. Si reserves en un saló, el responsable de les teves dades és el saló i Cortame només les guarda per compte seu.",
    sections: [
      {
        heading: "Qui és el responsable",
        content: [
          "Responsable del tractament de les dades dels comptes de Cortame i d'aquest web: [COMPLETAR: nom o raó social], amb NIF [COMPLETAR: NIF] i domicili a [COMPLETAR: domicili]. Contacte per a privacitat: [COMPLETAR: correu de contacte].",
          "Cortame no té delegat de protecció de dades perquè no està obligat a nomenar-ne (article 37 del RGPD i article 34 de la LOPDGDD). [COMPLETAR: confirmar amb el jurista].",
        ],
      },
      {
        heading: "Dos papers diferents",
        content: [
          "Cortame és una agenda en línia per a perruqueries i barberies. Segons de qui siguin les dades, Cortame té un paper o un altre:",
          {
            list: [
              "Dades dels salons i del seu equip (comptes, correu, saló, horaris): Cortame n'és el responsable. Aquesta política explica aquest tractament.",
              "Dades dels clients de cada saló (nom, mòbil, correu i cites): el responsable és el saló i Cortame n'és l'encarregat del tractament (article 28 del RGPD). Cortame només les tracta seguint les instruccions del saló, segons el contracte d'encàrrec. La informació per als clients és a la pàgina de privacitat de cada saló, enllaçada des de la seva pàgina de reserves.",
            ],
          },
        ],
      },
      {
        heading: "Quines dades tractem i per a què",
        content: [
          {
            list: [
              "Compte de perruqueria: correu, contrasenya (guardada xifrada pel proveïdor d'autenticació, mai en clar), el segon factor de verificació si l'actives i l'idioma. Serveix perquè entris al teu tauler i per enviar-te els correus d'accés.",
              "Saló: nom, adreça de la pàgina, telèfon, adreça postal, zona horària, horaris, serveis i equip. Serveix per prestar el servei d'agenda i reserves.",
              "Equip: nom de cada professional i, si el saló el convida, el seu correu. La invitació caduca als 7 dies.",
              "Seguretat: per frenar abusos, el web compta els intents de reserva per adreça IP. La IP no es guarda en clar, només un codi xifrat (HMAC) que es descarta al cap d'1 dia. El proveïdor d'allotjament guarda registres tècnics de les peticions durant un temps curt [COMPLETAR: confirmar terminis amb el jurista, vegeu el registre de tractaments].",
              "Avisos al teu dispositiu (opcional): si els actives, guardem l'adreça que el servei d'avisos del teu navegador (Google, Apple o Mozilla) dona a aquest dispositiu i les claus per xifrar-li els avisos, juntament amb el teu compte i el teu idioma. Serveix per avisar-te d'una cita nova o cancel·lada. L'avís diu el dia, l'hora i el servei, mai el nom ni el telèfon del client. Els pots desactivar quan vulguis i s'esborren.",
              "Registre d'activitat del saló: qui ha descarregat dades, ha canviat l'equip o ha suprimit un client, i quan. Desa l'identificador del compte, mai dades dels clients. Només el veu el propietari i ningú no el pot canviar, per poder demostrar qui ha fet què.",
              "Cercador de salons: el que escrius per cercar no es guarda.",
            ],
          },
          "Cortame no fa perfils, no pren decisions automatitzades sobre ningú (article 22 del RGPD), no ven dades i no fa servir analítica ni publicitat.",
        ],
      },
      {
        heading: "Per què les podem tractar",
        content: [
          {
            list: [
              "Per donar-te el servei que demanes en crear el teu compte i el teu saló: és necessari per executar el contracte (article 6.1.b del RGPD).",
              "Per protegir el web i els comptes davant d'abusos: interès legítim en la seguretat del servei (article 6.1.f i considerant 49 del RGPD).",
              "Per complir obligacions legals, per exemple fiscals si hi ha factures: obligació legal (article 6.1.c del RGPD).",
            ],
          },
        ],
      },
      {
        heading: "Quant de temps les guardem",
        content: [
          {
            list: [
              "Dades del compte i del saló: mentre el compte estigui actiu. Si demanes la baixa, s'esborren en un termini màxim de 30 dies, llevat del que la llei obligui a conservar, que queda bloquejat (article 32 de la LOPDGDD).",
              "Invitacions a l'equip: 7 dies com a màxim.",
              "Comptadors de seguretat per IP: 1 dia.",
              "Dades dels clients dels salons: segons les instruccions del saló. Per defecte, un client sense cap cita en 24 mesos s'esborra amb el seu historial.",
            ],
          },
          "Cortame no guarda còpies de seguretat pròpies de la base de dades [COMPLETAR: revisar si canvia el pla del proveïdor].",
        ],
      },
      {
        heading: "A qui es comuniquen",
        content: [
          "No cedim dades a tercers llevat d'obligació legal. Per funcionar, Cortame fa servir aquests proveïdors, que tracten les dades per compte de Cortame (encarregats o subencarregats):",
          {
            list: [
              "Supabase, Inc.: base de dades i autenticació. Les dades s'allotgen a Frankfurt (Alemanya).",
              "Vercel Inc.: allotjament del web. Les funcions s'executen a Frankfurt (Alemanya).",
              "Resend: enviament dels correus. Envia des d'Irlanda, però guarda dades del compte i registres als EUA.",
            ],
          },
          "Aquestes empreses són dels Estats Units, així que hi pot haver transferències internacionals. S'emparen en les clàusules contractuals tipus de la Comissió Europea (article 46.2.c del RGPD) i, quan l'empresa hi està adherida, en el Marc de Privacitat de Dades UE-EUA (article 45 del RGPD). La llista completa i actualitzada és al contracte d'encàrrec.",
        ],
      },
      {
        heading: "Els teus drets",
        content: [
          "Pots demanar l'accés a les teves dades, la rectificació o la supressió, la limitació del tractament, la portabilitat i oposar-te al tractament (articles 15 a 22 del RGPD). Escriu a [COMPLETAR: correu de contacte]. Responem en un mes com a màxim (article 12.3 del RGPD).",
          "Si ets client d'un saló, demana els teus drets al saló. Si ens escrius a nosaltres, li ho passarem al saló sense demora.",
          "Si creus que no hem tractat bé les teves dades, pots reclamar davant l'Agència Espanyola de Protecció de Dades, a https://www.aepd.es (article 77 del RGPD).",
        ],
      },
      {
        heading: "Menors",
        content: [
          "Els comptes de perruqueria són per a persones majors d'edat que gestionen un negoci. Cortame no està pensat perquè el facin servir menors de 14 anys pel seu compte (article 7 de la LOPDGDD).",
        ],
      },
      {
        heading: "Seguretat",
        content: [
          "Apliquem mesures tècniques i organitzatives adequades al risc (article 32 del RGPD): connexió xifrada, permisos per saló a la base de dades, verificació en dos passos disponible per als propietaris, enllaços de gestió de cita aleatoris dels quals només guardem un resum xifrat, i cap dada personal als registres d'errors. Si hi ha una bretxa de seguretat, actuarem segons els articles 33 i 34 del RGPD.",
        ],
      },
      {
        heading: "Canvis",
        content: [
          "Si canvia aquesta política, ho indicarem aquí amb la data nova. Versió de l'1 de desembre de 2026.",
        ],
      },
    ],
  },

  legalNotice: {
    title: "Avís legal",
    intro:
      "Les dades de qui hi ha darrere de Cortame i les condicions bàsiques per fer servir aquest web, tal com demana la llei de serveis de la societat de la informació.",
    sections: [
      {
        heading: "Titular del web",
        content: [
          "En compliment de l'article 10 de la Llei 34/2002, de serveis de la societat de la informació i de comerç electrònic (LSSI-CE):",
          {
            list: [
              "Titular: [COMPLETAR: nom o raó social].",
              "NIF: [COMPLETAR: NIF].",
              "Domicili: [COMPLETAR: domicili].",
              "Correu de contacte: [COMPLETAR: correu de contacte].",
              "Dades registrals: [COMPLETAR: inscripció al Registre Mercantil, si és una societat; si és una persona autònoma, esborrar aquesta línia].",
            ],
          },
          "L'activitat no necessita autorització administrativa prèvia ni és una professió regulada [COMPLETAR: confirmar amb el jurista].",
        ],
      },
      {
        heading: "Què és Cortame",
        content: [
          "Cortame és una agenda en línia i un sistema de reserves per a perruqueries i barberies petites. Els salons gestionen les seves cites i els seus clients reserven sense crear compte. Cortame no cobra comissió per les cites dels clients del saló. Preu per als salons: [COMPLETAR: preu i forma de pagament, o indicar que és gratuït durant les proves].",
        ],
      },
      {
        heading: "Ús del web",
        content: [
          "Qui fa servir el web es compromet a fer-ho de bona fe i d'acord amb la llei: no introduir dades d'altres persones sense dret a fer-ho, no intentar entrar en comptes d'altri ni saltar-se les mesures de seguretat, i no fer servir el servei per enviar comunicacions no sol·licitades.",
          "Cada saló és responsable de la informació que publica (serveis, preus, horaris) i de les cites amb els seus clients. Cortame no presta els serveis de perruqueria.",
        ],
      },
      {
        heading: "Propietat intel·lectual",
        content: [
          "El disseny, els textos i el codi de Cortame són del seu titular, llevat dels components de tercers amb la seva pròpia llicència. Les fonts tipogràfiques es fan servir amb la llicència SIL Open Font License. Els noms, logotips i textos de cada saló són del seu saló.",
        ],
      },
      {
        heading: "Responsabilitat",
        content: [
          "Cortame treballa perquè el servei funcioni sempre, però hi pot haver interrupcions per manteniment o errors dels proveïdors. Cortame no respon dels danys causats per un mal ús del web per part de tercers.",
        ],
      },
      {
        heading: "Llei aplicable",
        content: [
          "S'aplica la llei espanyola. Per a qualsevol conflicte, són competents els jutjats que corresponguin segons la llei; si ets consumidor, els del teu domicili [COMPLETAR: revisar amb el jurista].",
          "Més informació: política de privacitat, política de galetes i declaració d'accessibilitat, enllaçades al peu de cada pàgina.",
        ],
      },
    ],
  },

  cookies: {
    title: "Política de galetes",
    intro:
      "Cortame només fa servir les galetes imprescindibles perquè puguis entrar al teu compte, i una més si tu demanes que et recordem. No fa servir galetes d'analítica ni de publicitat, i per això no hi ha bàner.",
    sections: [
      {
        heading: "Què és una galeta",
        content: [
          "Una galeta (cookie) és un petit fitxer que un web guarda al teu navegador. La llei espanyola la regula a l'article 22.2 de la LSSI-CE, que també s'aplica a tecnologies semblants.",
        ],
      },
      {
        heading: "Quines galetes fem servir",
        content: [
          "Només galetes tècniques i pròpies. Si només mires el web o reserves una cita, Cortame no guarda cap galeta al teu navegador (tret de la del mode clar o fosc si el canvies tu). Si entres al teu compte de perruqueria, són de sessió i s'esborren en tancar el navegador, tret que marquis «Recorda'm en aquest dispositiu».",
          {
            list: [
              "sb-…-auth-token (pot anar dividida en sb-…-auth-token.0, .1…): guarda la sessió quan entres al teu compte de perruqueria. Pròpia. Dura fins que tanques el navegador o la sessió; amb «Recorda'm», fins a 400 dies.",
              "cortame_recordar: guarda que vas demanar que et recordem en aquest navegador. Pròpia. Només existeix si marques la casella. Mentre esperes l'enllaç d'accés dura 15 minuts, i només val si l'obres en aquest mateix navegador; després, 400 dies o fins que tanques la sessió.",
              "cortame_tema: guarda si prefereixes el mode clar o el fosc. Pròpia. Només existeix si prems el botó de mode fosc o clar. Dura 1 any. És una galeta de personalització de la interfície que tries tu, exempta de consentiment segons la Guia de l'AEPD (2024); no s'utilitza per a res més.",
              "sb-…-auth-token-code-verifier: comprova que l'enllaç d'accés que t'enviem per correu l'obres tu (flux PKCE). Pròpia. S'esborra en acabar d'entrar o en tancar el navegador.",
            ],
          },
          "Els punts suspensius són un codi fix del projecte. Cortame no fa servir l'emmagatzematge local del navegador (localStorage) ni tècniques d'empremta digital.",
          "Si actives els avisos de cites al teu panell, el navegador guarda en aquest dispositiu un petit programa de Cortame (service worker) i una subscripció per rebre'ls. És una tecnologia semblant a les galetes que només s'usa per al servei que demanes en prémer «Activa els avisos», així que no necessita consentiment a part (article 22.2 de la LSSI-CE). S'esborra en prémer «Desactiva els avisos» o en esborrar les dades del lloc al navegador.",
        ],
      },
      {
        heading: "Per què no hi ha bàner",
        content: [
          "La llei no demana consentiment per a les galetes estrictament necessàries per prestar un servei que tu demanes, com mantenir oberta la teva sessió (article 22.2 de la LSSI-CE). La Guia sobre l'ús de les galetes de l'AEPD (2024) hi inclou les d'autenticació de sessió. Tot i així, t'informem d'aquestes galetes, com recomana aquesta guia.",
          "Si algun dia fem servir altres galetes, et demanarem permís abans i les podràs rebutjar tan fàcilment com acceptar-les.",
        ],
      },
      {
        heading: "Si marques «Recorda'm en aquest dispositiu»",
        content: [
          "En entrar pots marcar la casella «Recorda'm en aquest dispositiu». Aleshores la sessió dura més que el navegador: fins a 400 dies. La Guia de l'AEPD només eximeix de consentiment les galetes d'autenticació de sessió, així que te'l demanem amb aquesta casella, que comença sense marcar (RGPD art. 4.11 i considerant 32).",
          "Pots retirar el consentiment en qualsevol moment i amb la mateixa facilitat (RGPD art. 7.3): prem «Tancar la sessió» i esborrarem la galeta cortame_recordar, o esborra-la des del teu navegador. La propera vegada que entris, si no marques la casella, la sessió es tornarà a tancar en tancar el navegador.",
          "No la marquis en un ordinador que facin servir altres persones.",
        ],
      },
      {
        heading: "Com esborrar-les",
        content: [
          "Pots esborrar o bloquejar les galetes des de la configuració del teu navegador. Si bloqueges les de sessió, no podràs entrar al teu compte de perruqueria, però sí reservar.",
        ],
      },
      {
        heading: "Canvis",
        content: ["Versió de l'1 de desembre de 2026."],
      },
    ],
  },

  accessibility: {
    title: "Declaració d'accessibilitat",
    intro:
      "Volem que qualsevol persona pugui reservar i gestionar el seu saló amb Cortame, també amb lector de pantalla, només amb teclat o amb el text gran.",
    sections: [
      {
        heading: "Compromís",
        content: [
          "Cortame es dissenya per complir el nivell AA de les Pautes d'Accessibilitat per al Contingut Web (WCAG) 2.2 del W3C. Ho fem de manera voluntària: el Reial decret 1112/2018 s'aplica al sector públic, i l'aplicació a Cortame de la Llei 11/2023, que transposa la Directiva (UE) 2019/882, està pendent de revisió [COMPLETAR: confirmar amb el jurista; la directiva exclou les microempreses que presten serveis, considerant 70].",
          "Aquesta declaració s'aplica al web de Cortame: portada, cercador, pàgines de reserva dels salons, gestió de cites i tauler dels salons.",
        ],
      },
      {
        heading: "Situació de compliment",
        content: [
          "Parcialment conforme amb WCAG 2.2 AA. Cada canvi passa proves automàtiques amb axe en mòbil i escriptori, però encara falta una revisió manual completa amb lectors de pantalla.",
          "El que sabem que encara no és del tot accessible:",
          {
            list: [
              "Els textos legals només són en castellà i en català. En els altres idiomes es mostra la versió en castellà.",
              "Les traduccions a l'anglès, a l'alemany i a l'àrab són automàtiques i poden tenir errors. S'avisa a cada pàgina.",
              "Falta la revisió manual amb VoiceOver i TalkBack.",
            ],
          },
        ],
      },
      {
        heading: "Què fem perquè sigui accessible",
        content: [
          {
            list: [
              "Botons i enllaços d'almenys 44 píxels i focus sempre visible.",
              "Contrast suficient en mode clar i fosc.",
              "Formularis amb etiquetes i errors que es llegeixen al costat de cada camp.",
              "Respecte de la preferència de reduir el moviment.",
              "Un enllaç per saltar al contingut principal a cada pàgina.",
              "Tipografia Atkinson Hyperlegible, pensada per llegir-se bé amb baixa visió.",
            ],
          },
        ],
      },
      {
        heading: "Explica'ns si alguna cosa no funciona",
        content: [
          "Si trobes una barrera o necessites la informació en un altre format, escriu-nos a [COMPLETAR: correu de contacte]. Et respondrem en un termini màxim de 20 dies hàbils [COMPLETAR: confirmar termini amb el jurista].",
        ],
      },
      {
        heading: "Preparació d'aquesta declaració",
        content: [
          "Preparada l'1 de desembre de 2026 mitjançant autoavaluació, amb les proves automàtiques de cada canvi. Es revisarà amb cada versió important i, com a mínim, un cop l'any.",
        ],
      },
    ],
  },

  processingAgreement: {
    title: "Contracte d'encàrrec del tractament",
    intro:
      "El teu saló és el responsable de les dades dels teus clients i Cortame les guarda per compte teu. La llei obliga a signar aquest contracte (article 28 del RGPD). L'acceptes en crear el saló. Resum: Cortame només fa servir les dades per donar-te l'agenda, les protegeix, no les ven i les esborra quan tu ho demanis o et donis de baixa.",
    sections: [
      {
        heading: "1. Parts",
        content: [
          "Responsable del tractament: el saló que crea el seu compte a Cortame, representat per la persona que accepta aquest contracte.",
          "Encarregat del tractament: [COMPLETAR: nom o raó social], amb NIF [COMPLETAR: NIF] i domicili a [COMPLETAR: domicili], titular de Cortame. Contacte: [COMPLETAR: correu de contacte].",
          "Aquest contracte segueix l'article 28 del RGPD i les directrius de l'AEPD per a contractes entre responsables i encarregats. Versió de l'1 de desembre de 2026.",
        ],
      },
      {
        heading: "2. Objecte, durada i finalitat",
        content: [
          "Cortame tracta les dades dels clients del saló només per prestar-li el servei d'agenda i reserves en línia: guardar les cites, mostrar les hores lliures, enviar als clients els correus de les seves cites i deixar-los gestionar la cita amb el seu enllaç.",
          "El contracte dura el mateix que el compte del saló. En acabar, s'aplica la clàusula 10.",
        ],
      },
      {
        heading: "3. Dades i persones afectades",
        content: [
          {
            list: [
              "Persones: clients del saló i, si el saló els dona d'alta, els seus professionals.",
              "Dades de clients: nom, mòbil, correu opcional, idioma, cites (servei, professional, data, estat, si va arribar o no va venir) i la data en què van acceptar la informació de privacitat.",
              "Dades de professionals: nom, horaris i absències (només les dates, mai el motiu).",
            ],
          },
          "El saló no ha d'introduir categories especials de dades, com dades de salut (article 9 del RGPD). Cortame no té camps per a aquestes dades.",
        ],
      },
      {
        heading: "4. Obligacions del saló",
        content: [
          {
            list: [
              "Tenir una base legal per tractar les dades dels seus clients i donar-los la informació dels articles 13 i 14 del RGPD. Cortame li dona la primera capa a la reserva i una pàgina de privacitat del seu saló, que el saló ha de revisar.",
              "Atendre els drets dels seus clients, amb l'ajuda de Cortame.",
              "Donar instruccions lícites i per escrit. La configuració del tauler compta com a instrucció.",
              "Protegir l'accés al seu compte i activar la verificació en dos passos.",
            ],
          },
        ],
      },
      {
        heading: "5. Obligacions de Cortame",
        content: [
          {
            list: [
              "Tractar les dades només seguint les instruccions documentades del saló, també en les transferències internacionals, i avisar-lo si una instrucció li sembla contrària a la llei (article 28.3.a del RGPD).",
              "Garantir que qui tracti les dades s'ha compromès a la confidencialitat (article 28.3.b).",
              "Aplicar les mesures de seguretat de l'annex II (articles 28.3.c i 32).",
              "Ajudar el saló a respondre als drets dels seus clients (article 28.3.e). Si un client escriu a Cortame, Cortame ho passa al saló sense demora.",
              "Ajudar el saló amb la seguretat, les bretxes, les avaluacions d'impacte i les consultes prèvies (articles 32 a 36, article 28.3.f).",
              "No fer servir les dades per a finalitats pròpies, no vendre-les i no cedir-les.",
              "Portar el registre d'activitats de tractament com a encarregat (article 30.2).",
            ],
          },
        ],
      },
      {
        heading: "6. Subencarregats",
        content: [
          "El saló autoritza de manera general que Cortame faci servir els subencarregats de l'annex I. Cortame els imposa per contracte les mateixes obligacions de protecció de dades (article 28.4).",
          "Abans d'afegir o canviar un subencarregat, Cortame avisarà el saló per correu amb almenys 30 dies d'antelació. El saló s'hi pot oposar i, si no hi ha acord, donar-se de baixa i endur-se les seves dades (article 28.2).",
        ],
      },
      {
        heading: "7. Transferències internacionals",
        content: [
          "Les dades s'allotgen a la Unió Europea. Alguns subencarregats són empreses dels EUA i hi poden accedir per donar suport o enviar correus. Aquestes transferències s'emparen en les clàusules contractuals tipus de la Comissió Europea (article 46.2.c del RGPD) o en el Marc de Privacitat de Dades UE-EUA (article 45), segons l'annex I.",
        ],
      },
      {
        heading: "8. Bretxes de seguretat",
        content: [
          "Si Cortame detecta una bretxa que afecti les dades del saló, li notificarà sense dilació indeguda i, si és possible, en menys de 48 hores, amb la informació de l'article 33.3 del RGPD perquè el saló pugui avisar l'AEPD en 72 hores si cal (article 33.2).",
        ],
      },
      {
        heading: "9. Conservació",
        content: [
          "Seguint aquesta instrucció del saló, Cortame esborra cada dia els clients que fa 24 mesos que no tenen cap cita, passada ni futura, amb tot el seu historial (principi de limitació del termini de conservació, article 5.1.e del RGPD). El saló també pot esborrar un client quan vulgui [COMPLETAR: l'esborrat des del tauler arriba amb RF-60].",
        ],
      },
      {
        heading: "10. Fi del contracte",
        content: [
          "Quan el saló es doni de baixa, pot descarregar abans les seves dades. Després, Cortame les esborra en un termini màxim de 30 dies, llevat que una llei obligui a conservar-les (article 28.3.g). Mentre no existeixi la baixa des del tauler, el saló la demana escrivint a [COMPLETAR: correu de contacte].",
        ],
      },
      {
        heading: "11. Auditories",
        content: [
          "Cortame posa a disposició del saló la informació necessària per demostrar que compleix aquest contracte i permet auditories raonables, avisant amb antelació (article 28.3.h).",
        ],
      },
      {
        heading: "12. Responsabilitat i llei aplicable",
        content: [
          "Cada part respon dels seus incompliments segons l'article 82 del RGPD. S'aplica la llei espanyola [COMPLETAR: jutjats competents, revisar amb el jurista].",
        ],
      },
      {
        heading: "Annex I. Subencarregats",
        content: [
          {
            list: [
              "Supabase, Inc. (EUA): base de dades i autenticació. Ubicació de les dades: Frankfurt, Alemanya (UE). Garantia: contracte d'encàrrec amb clàusules contractuals tipus [COMPLETAR: verificar al DPA de Supabase].",
              "Vercel Inc. (EUA): allotjament del web i execució del codi a Frankfurt, Alemanya (UE). Garantia: clàusules contractuals tipus de 2021 (Decisió (UE) 2021/914) segons el seu DPA. El seu DPA s'aplica als plans Pro i Enterprise [COMPLETAR: contractar el pla adequat abans de tractar dades reals].",
              "Resend (EUA): enviament de correus des d'Irlanda (UE); les dades del compte i els registres es guarden als EUA. Garantia: clàusules contractuals tipus i Marc de Privacitat de Dades UE-EUA segons el seu DPA [COMPLETAR: verificar].",
            ],
          },
        ],
      },
      {
        heading: "Annex II. Mesures de seguretat",
        content: [
          {
            list: [
              "Connexió xifrada (HTTPS) i capçaleres de seguretat estrictes.",
              "Seguretat a nivell de fila a la base de dades: cada saló només veu les seves dades. Proves automàtiques d'accés creuat a cada canvi.",
              "Verificació en dos passos disponible per als propietaris.",
              "Enllaços de gestió de cita aleatoris de 256 bits; a la base de dades només se'n guarda el resum xifrat.",
              "Les claus secretes només són al servidor.",
              "Cap dada personal als registres d'errors ni a l'analítica (no hi ha analítica).",
              "Límit d'intents a la reserva amb la IP xifrada, que es descarta al cap d'1 dia.",
              "Minimització: només les dades necessàries per a la cita; sense data de naixement ni dades de salut.",
            ],
          },
        ],
      },
    ],
  },
};
