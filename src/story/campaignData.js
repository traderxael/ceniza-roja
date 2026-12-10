import { V3 } from '../utils/math.js';
import { POS } from '../world/cityBuilder.js';

export const WHO = {
  MARA: { c: '#4cd4be', ink: '#0b1c19' },
  ELIÁN: { c: '#ff7a2f', ink: '#1c0e04' },
  TOMÁS: { c: '#b7a98f', ink: '#1c1710' },
  DIRECTOR: { c: '#e63b2e', ink: '#ffffff' },
  NARR: { c: '#6e5e49', ink: '#f2e6cf' },
  RADIO: { c: '#ffd23e', ink: '#1c1204' },
};

export const RADIO_CLIPS = {
  mara_cover: { id: 'radio_mara_cover', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Te cubro el flanco, Elián! Avanza cuando tengas tiro limpio.»' },
  mara_ambush: { id: 'radio_mara_ambush', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Emboscada! ¡Salieron de los callejones, mantente en cobertura!»' },
  mara_bruto: { id: 'radio_mara_bruto', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Cuidado! ¡Un Bruto blindado viene de frente! ¡Usa granadas o apúntale a la cabeza!»' },
  mara_stalker: { id: 'radio_mara_stalker', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Acechadores rápidos! ¡No dejes que te rodeen!»' },
  mara_lowhp: { id: 'radio_mara_lowhp', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Elián, estás sangrando mucho! ¡Usa un botiquín ahora [Q]!»' },
  mara_truck: { id: 'radio_mara_truck', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«Estoy soldando el eje del camión. ¡Aguanta esa oleada unos segundos más!»' },
  mara_truck_done: { id: 'radio_mara_truck_done', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Motor en marcha! ¡Todos arriba, salimos hacia la plaza!»' },
  mara_workbench: { id: 'radio_mara_workbench', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«Juntaste buena chatarra. Pulsa [B] para mejorar tus armas en la mesa.»' },
  tomas_sniper: { id: 'radio_tomas_sniper', speaker: 'TOMÁS · EXFIL', color: '#b7a98f', text: '«Te dejé mi rifle francotirador Frecuencia en el camión. Úsalo con [4].»' },
  tomas_support: { id: 'radio_tomas_support', speaker: 'TOMÁS · EXFIL', color: '#b7a98f', text: '«¡Aquí Tomás! El superviviente que salvaste reforzó las defensas. ¡Estamos contigo!»' },
  director_taunt: { id: 'radio_director_taunt', speaker: 'EL DIRECTOR · CANAL 9', color: '#e63b2e', text: '«Bienvenidos a mi plaza. Mis hombres tienen orden de no dejar ceniza sobre ceniza.»' },
  director_66: { id: 'radio_director_66', speaker: 'EL DIRECTOR · CANAL 9', color: '#e63b2e', text: '«¡Escuadrón alfa, cierren el perímetro! ¡Pulso de interferencia activado!»' },
  director_33: { id: 'radio_director_33', speaker: 'EL DIRECTOR · CANAL 9', color: '#e63b2e', text: '«¡Basta de juegos! ¡Suelten al Bruto! ¡Nadie toca ese repetidor!»' },
  horde_start: { id: 'radio_horde_start', speaker: 'NARRADOR', color: '#ffb347', text: '«Resistencia en la Plaza. Sobrevive cada oleada y mejora tu arsenal con chatarra.»' },
  horde_clear: { id: 'radio_horde_clear', speaker: 'MARA · CANAL 9', color: '#4cd4be', text: '«¡Oleada despejada! Tienes quince segundos para mejorar tus armas [B].»' },
  elian_grenade: { id: 'radio_elian_grenade', speaker: 'ELIÁN', color: '#ff7a2f', text: '«¡Granada fuera, cúbranse!»' },
};

export const CHAPTERS = [
  {
    id: 0,
    tag: 'PRÓLOGO · DÍA 0',
    name: 'EL DÍA DEL PULSO',
    desc: 'Los 11 segundos en que cayó Puerto Ceniza. Rescata a Mara entre el caos.',
    atmosphere: 'prologue',
    start: POS.prologueSpawn,
    maraHome: POS.prologueMara,
    onlyPistol: true,
    stages: [
      {
        type: 'goto',
        pos: POS.prologuePatrol,
        radius: 5.5,
        text: 'Recupera la Pistola P9 junto a la patrulla volcada',
        hint: 'Sigue la <b>columna de luz</b>. <b>WASD</b> moverte · <b>Ratón</b> mirar · <b>Shift</b> correr.',
      },
      {
        type: 'kill',
        pos: POS.prologueMara,
        text: 'Despeja la barricada y rescata a Mara',
        need: 4,
        spawn: [['infectado', 4]],
        radio: 'mara_cover',
      },
      {
        type: 'goto',
        pos: POS.safe,
        radius: 6.5,
        text: 'Escapa con Mara hasta el Refugio del Sur',
        ambush: [['infectado', 3]],
        radio: 'mara_ambush',
      },
    ],
  },
  {
    id: 1,
    tag: 'EPISODIO 01 · DÍA 214',
    name: 'EL DESPERTAR',
    desc: 'Cruza la avenida tomada, enfrenta Acechadores y activa la Torre del Canal 9.',
    atmosphere: 'ep1',
    start: POS.spawn,
    maraHome: POS.safe,
    stages: [
      {
        type: 'goto',
        pos: POS.safe,
        radius: 6.0,
        text: 'Reúnete con Mara en el refugio',
        hint: 'Ahora tienes tu <b>Rifle AK [1]</b>, <b>Granadas [G]</b> y <b>Botiquines [Q]</b>. Pulsa <b>B</b> para la Mesa de Mejoras.',
      },
      {
        type: 'kill',
        pos: POS.street,
        text: 'Limpia la avenida de infectados y acechadores',
        need: 7,
        spawn: [['infectado', 5], ['acechador', 2]],
        radio: 'mara_stalker',
      },
      {
        type: 'goto',
        pos: POS.tower,
        radius: 7.0,
        text: 'Avanza hasta la Torre de Radio del Norte',
        ambush: [['infectado', 2], ['merodeador', 2]],
        radio: 'mara_ambush',
      },
      {
        type: 'hold',
        pos: POS.tower,
        text: 'Activa la antena del Canal 9 (mantén E)',
        seconds: 3.6,
        spawn: [['infectado', 3], ['merodeador', 1]],
      },
    ],
  },
  {
    id: 2,
    tag: 'EPISODIO 02',
    name: 'LA CARAVANA',
    desc: 'Enfrenta al Bruto en el depósito, consigue combustible y defiende el camión.',
    atmosphere: 'ep2',
    start: POS.tower.clone().add(V3(6, 0, 8)),
    maraHome: POS.truck.clone().add(V3(-4.5, 0, 2)),
    stages: [
      {
        type: 'goto',
        pos: POS.depot,
        radius: 7.5,
        text: 'Cruza la ciudad hasta el depósito de combustible',
        ambush: [['merodeador', 2], ['acechador', 2]],
      },
      {
        type: 'collect',
        pos: POS.depot,
        text: 'Recoge los 3 bidones de combustible (¡cuidado con el Bruto!)',
        need: 3,
        cans: [V3(50, 0, -29), V3(68, 0, -6), V3(60, 0, -27)],
        spawn: [['bruto', 1], ['infectado', 3]],
        radio: 'mara_bruto',
      },
      {
        type: 'defend',
        pos: POS.truck,
        text: 'Defiende a Mara mientras repara el camión del convoy',
        need: 10,
        cap: 5,
        radio: 'mara_truck',
      },
      {
        type: 'goto',
        pos: POS.south,
        radius: 8.0,
        text: 'Escolta el convoy hasta el acceso sur de la Plaza Central',
        ambush: [['merodeador', 3], ['acechador', 2]],
        radio: 'mara_truck_done',
      },
    ],
  },
  {
    id: 3,
    tag: 'EPISODIO 03 · FINAL',
    name: 'EL ÚLTIMO CONVOY',
    desc: 'Rompe el cerco de la plaza, derrota al Director y decide el destino del Canal 9.',
    atmosphere: 'ep3',
    start: POS.south,
    maraHome: POS.south.clone().add(V3(3, 0, -2)),
    stages: [
      {
        type: 'kill',
        pos: POS.plaza,
        text: 'Rompe el cerco armado de la Plaza Central',
        need: 9,
        spawn: [['merodeador', 5], ['acechador', 2], ['infectado', 2]],
        radio: 'director_taunt',
      },
      {
        type: 'boss',
        pos: POS.plazaN,
        text: 'EL DIRECTOR — acaba con su guardia y derríbalo',
        need: 1,
      },
      {
        type: 'hold',
        pos: V3(0, 0, -2),
        text: 'Conecta el repetidor del monumento (mantén E)',
        seconds: 3.8,
      },
    ],
  },
];

export const SCENES = {
  prologueIntro: {
    kick: 'PRÓLOGO · DÍA 0 DEL PULSO',
    title: 'EL DÍA DEL PULSO',
    sub: 'Puerto Ceniza — 23:41 · Once segundos de fuego',
    atmosphere: 'prologue',
    actors: {
      elian: { pos: V3(-16, 0, 74), yaw: 0.4 },
      mara: { pos: V3(-28, 0, 56), yaw: 0.7 },
    },
    lines: [
      {
        id: 'pro0_0',
        w: 'NARR',
        t: 'Nadie olvidó el sonido del cielo aquella noche. El Pulso duró exactamente once segundos.',
        shot: { from: V3(-26, 12, 92), to: V3(-14, 7, 82), look: V3(-10, 2.2, 70), fov: 50 },
      },
      {
        id: 'pro0_1',
        w: 'NARR',
        t: 'En esos once segundos, las luces de Puerto Ceniza se apagaron para siempre... y algo más despertó bajo el humo.',
        shot: { from: V3(-4, 4.5, 82), to: V3(-12, 2.6, 77), look: V3(-14, 1.5, 72), fov: 44 },
      },
      {
        id: 'pro0_2',
        w: 'RADIO',
        t: 'Atención todas las unidades de bomberos... falla eléctrica total en el puerto. ¡Los civiles están atacando en la avenida!',
        shot: { from: V3(-14.2, 2.0, 76.2), to: V3(-15.0, 1.85, 75.6), look: V3(-16, 1.5, 74), fov: 36 },
      },
      {
        id: 'pro0_3',
        w: 'ELIÁN',
        t: '¡Aquí Elián Rojas, estación cuatro! El camión volcó en el cruce. ¡Si hay alguien con vida, responda!',
        shot: { from: V3(-14.4, 1.8, 72.3), to: V3(-15.0, 1.78, 72.7), look: V3(-16, 1.65, 74), fov: 35 },
      },
      {
        id: 'pro0_4',
        w: 'MARA',
        t: '¡Eh, bombero! ¡Detrás de la patrulla! Si sabes usar esa pistola, sácame de aquí antes de que crucen la barricada.',
        shot: { from: V3(-25.6, 1.85, 58.6), to: V3(-26.6, 1.75, 57.9), look: V3(-28, 1.6, 56), fov: 34 },
      },
      {
        id: 'pro0_5',
        w: 'NARR',
        t: 'Esa noche no hubo rescate. Solo dos desconocidos aprendiendo a sobrevivir entre cenizas.',
        shot: { from: V3(-21, 5.5, 68), to: V3(-17, 3.2, 65), look: V3(-14, 1.4, 62), fov: 46 },
      },
    ],
  },

  prologueOutro: {
    kick: 'FIN DEL PRÓLOGO · 214 DÍAS DESPUÉS',
    title: 'CENIZA SOBRE CENIZA',
    sub: 'Refugio Sur — El silencio tras las sirenas',
    atmosphere: 'prologue',
    actors: {
      elian: { pos: V3(-51.5, 0, 48.2), yaw: -0.9 },
      mara: { pos: V3(-49.2, 0, 47.4), yaw: 2.1 },
    },
    lines: [
      {
        id: 'proEnd_0',
        w: 'MARA',
        t: 'Llegamos al refugio. Cierra la reja, rápido. Esas cosas no dejan de correr.',
        shot: { from: V3(-52.2, 1.9, 49.4), to: V3(-51.2, 1.8, 48.8), look: V3(-49.2, 1.6, 47.4), fov: 36 },
      },
      {
        id: 'proEnd_1',
        w: 'ELIÁN',
        t: 'Las sirenas se apagaron... toda la ciudad quedó en silencio.',
        shot: { from: V3(-49.5, 1.8, 46.2), to: V3(-50.0, 1.8, 46.7), look: V3(-51.5, 1.65, 48.2), fov: 35 },
      },
      {
        id: 'proEnd_2',
        w: 'NARR',
        t: 'Doscientos catorce días después, el fuego todavía no termina de morir en Puerto Ceniza.',
        shot: { from: V3(-58, 4.8, 56), to: V3(-64, 9.5, 63), look: V3(-48, 2.0, 46), fov: 48 },
      },
    ],
  },

  intro1: {
    kick: 'EPISODIO 1 · DRAMA CORTO',
    title: 'EL DESPERTAR',
    sub: 'Puerto Ceniza — Día 214 tras el Pulso',
    atmosphere: 'ep1',
    actors: {
      elian: { pos: V3(-52.2, 0, 48.8), yaw: -0.7 },
      mara: { pos: V3(-48.6, 0, 47.6), yaw: 1.9 },
      tomas: { pos: V3(-51.4, 0, 45.2), yaw: 0.3 },
    },
    lines: [
      {
        id: 'intro1_0',
        w: 'NARR',
        t: 'Día doscientos catorce tras el Pulso. La ceniza cae como nieve tibia sobre los edificios rotos.',
        shot: { from: V3(-65, 7.2, 62), to: V3(-57, 4.2, 55), look: V3(-50, 1.8, 47), fov: 48 },
      },
      {
        id: 'intro1_1',
        w: 'NARR',
        t: 'Elián ya no apaga incendios. Ahora sostiene un rifle viejo y cuida la última esperanza que queda en pie.',
        shot: { from: V3(-55, 2.1, 51.8), to: V3(-53.6, 1.9, 50.6), look: V3(-52.2, 1.6, 48.8), fov: 38 },
      },
      {
        id: 'intro1_2',
        w: 'ELIÁN',
        t: 'La radio del refugio lleva tres días muerta, Mara. Tres días de pura estática.',
        shot: { from: V3(-49.8, 1.85, 47.2), to: V3(-50.5, 1.8, 47.6), look: V3(-52.2, 1.65, 48.8), fov: 34 },
      },
      {
        id: 'intro1_3',
        w: 'MARA',
        t: 'No grites, bombero. En esta calle los gritos se responden con mordidas... y ya tuve suficiente por hoy.',
        shot: { from: V3(-51.4, 1.85, 48.8), to: V3(-50.6, 1.8, 48.3), look: V3(-48.6, 1.65, 47.6), fov: 34 },
      },
      {
        id: 'intro1_4',
        w: 'TOMÁS',
        t: 'La torre del norte todavía tiene batería de respaldo. Si suben y activan el Canal nueve, podremos oír al convoy del puerto.',
        shot: { from: V3(-49.6, 1.9, 47.4), to: V3(-50.2, 1.85, 46.9), look: V3(-51.4, 1.65, 45.2), fov: 35 },
      },
      {
        id: 'intro1_5',
        w: 'MARA',
        t: 'Entonces muévete, Elián. Voy cubriendo tu espalda. Cuando esa antena encienda, por fin vamos a saber quién provocó el Pulso.',
        shot: { from: V3(-53.5, 2.4, 51.5), to: V3(-48.5, 2.2, 51.0), look: V3(-50.0, 1.6, 47.0), fov: 42 },
      },
    ],
  },

  after1: {
    kick: 'FIN DEL EPISODIO 1 · COMIENZA EL 2',
    title: 'LO QUE QUEDA',
    sub: 'Torre del Norte — Canal 9 en línea',
    atmosphere: 'ep2',
    actors: {
      elian: { pos: V3(-38.5, 0, -56.5), yaw: -2.4 },
      mara: { pos: V3(-41.2, 0, -55.8), yaw: 1.3 },
      survivor: { pos: V3(-36.4, 0, -58.5), yaw: -0.6 },
    },
    lines: [
      {
        id: 'after1_0',
        w: 'RADIO',
        t: 'Si alguien recibe en Canal nueve... el convoy civil sigue en pie en el depósito... nos quedamos sin combustible... repito...',
        shot: { from: V3(-34, 4.5, -52), to: V3(-40, 8.5, -58), look: V3(-42, 14, -62), fov: 46 },
      },
      {
        id: 'after1_1',
        w: 'ELIÁN',
        t: '¡Escuchaste eso, Mara! ¡Hay familias vivas en el depósito!',
        shot: { from: V3(-40.8, 1.85, -55.2), to: V3(-40.0, 1.8, -55.6), look: V3(-38.5, 1.65, -56.5), fov: 35 },
      },
      {
        id: 'after1_2',
        w: 'MARA',
        t: 'Hay un convoy varado, sin gasolina y con medio Puerto Ceniza hambriento en el camino. Justo lo que nos faltaba.',
        shot: { from: V3(-38.8, 1.85, -56.8), to: V3(-39.5, 1.8, -56.4), look: V3(-41.2, 1.65, -55.8), fov: 35 },
      },
      {
        id: 'after1_3',
        w: 'DIRECTOR',
        t: 'Canal nueve... qué conmovedor. Apaguen esa antena ahora mismo, o sus preciadas familias jamás saldrán del puerto.',
        shot: { from: V3(-35, 3.0, -54), to: V3(-42, 3.4, -54), look: V3(-42, 5.5, -62), fov: 42 },
      },
      {
        id: 'after1_4',
        w: 'MARA',
        t: 'Elián, mira abajo junto a la torre. Hay un superviviente herido pidiendo ayuda. Si lo cargamos perderemos tiempo.',
        shot: { from: V3(-39.5, 2.2, -55.2), to: V3(-38.0, 1.7, -56.4), look: V3(-36.4, 1.1, -58.5), fov: 36 },
      },
      {
        id: 'after1_5',
        w: 'ELIÁN',
        t: 'Tú decides conmigo, Mara. ¿Qué hacemos con él?',
        shot: { from: V3(-39.8, 1.9, -54.0), to: V3(-39.0, 1.85, -54.5), look: V3(-38.5, 1.6, -56.8), fov: 38 },
        choices: [
          {
            label: 'Rescatarlo y llevarlo al camión del convoy',
            sub: '+1 Confianza de Mara · Refuerza el camión en Ep. 2 y te regala chatarra',
            fx(S) { S.confianza++; S.flags.helped = true; S.scrap += 40; },
          },
          {
            label: 'Dejarle munición y seguir rápido hacia el depósito',
            sub: '+60 Munición AK · +70 Chatarra inmediata (sin confianza)',
            fx(S, api) { api.addAmmo(0, 60); S.scrap += 70; S.flags.left = true; },
          },
        ],
      },
      {
        id: 'after1_6',
        w: 'MARA',
        t: 'Hecho. Vamos al depósito por ese combustible. Y si el Director quiere detenernos, que dé la cara.',
        shot: { from: V3(-36, 2.6, -52), to: V3(-43, 2.4, -52), look: V3(-40, 1.7, -56), fov: 42 },
      },
    ],
  },

  after2: {
    kick: 'FIN DEL EPISODIO 2 · COMIENZA EL 3',
    title: 'LA PLAZA',
    sub: 'Acceso Sur — El convoy listo para el asalto final',
    atmosphere: 'ep3',
    actors: {
      elian: { pos: V3(-2.0, 0, 35.5), yaw: 0.4 },
      mara: { pos: V3(1.2, 0, 35.0), yaw: -0.6 },
      tomas: { pos: V3(0.0, 0, 32.8), yaw: 3.0 },
    },
    lines: [
      {
        id: 'after2_0',
        w: 'MARA',
        t: 'El motor arrancó. Lo logramos, Elián. Hay niños durmiendo allá atrás esperando cruzar la salida norte.',
        shot: { from: V3(-1.4, 1.9, 37.5), to: V3(-0.2, 1.85, 36.8), look: V3(1.2, 1.65, 35.0), fov: 36 },
      },
      {
        id: 'after2_1',
        w: 'TOMÁS',
        t: 'El problema es la Plaza Central. Los merodeadores del Director levantaron un cerco armado alrededor del monumento.',
        shot: { from: V3(-1.5, 2.0, 35.2), to: V3(-0.8, 1.9, 34.4), look: V3(0.0, 1.65, 32.8), fov: 35 },
      },
      {
        id: 'after2_2',
        w: 'ELIÁN',
        t: 'No para de repetir lo mismo por la radio: que entreguemos la frecuencia del Canal nueve y nos dejará pasar.',
        shot: { from: V3(0.4, 1.85, 34.0), to: V3(-0.3, 1.85, 34.5), look: V3(-2.0, 1.65, 35.5), fov: 35 },
      },
      {
        id: 'after2_3',
        w: 'MARA',
        t: 'Esa frecuencia no es solo una radio, Elián. Es la señal que controla el Pulso. Si él la conserva, nadie volverá a ser libre.',
        shot: { from: V3(-2.2, 2.2, 33.4), to: V3(-0.8, 2.0, 33.6), look: V3(1.2, 1.65, 35.0), fov: 36 },
      },
      {
        id: 'after2_4',
        w: 'TOMÁS',
        t: 'Antes de entrar a la plaza, las familias del camión se quedaron sin suministros médicos ni piezas para las puertas.',
        shot: { from: V3(2.4, 2.0, 35.4), to: V3(1.5, 1.9, 34.6), look: V3(0.0, 1.65, 32.8), fov: 36 },
      },
      {
        id: 'after2_5',
        w: 'ELIÁN',
        t: 'Puedo repartir lo que juntamos en el depósito... o guardarlo para el asalto.',
        shot: { from: V3(0.6, 2.2, 37.8), to: V3(-0.6, 2.0, 37.2), look: V3(-1.6, 1.6, 35.2), fov: 40 },
        choices: [
          {
            label: 'Compartir suministros con las familias del convoy',
            sub: '+1 Confianza de Mara · Tomás combate contigo en la plaza · Desbloquea Final Verdadero',
            fx(S) { S.confianza++; S.flags.shared = true; },
          },
          {
            label: 'Guardar los suministros para sobrevivir al Director',
            sub: '+2 Botiquines [Q] · +2 Granadas [G] · +50 Chatarra',
            fx(S) { S.medkits = Math.min(3, S.medkits + 2); S.grenades += 2; S.scrap += 50; S.flags.keptSupplies = true; },
          },
        ],
      },
      {
        id: 'after2_6',
        w: 'MARA',
        t: 'Prepara tus armas, bombero. Esta noche vamos a apagar el último incendio de Puerto Ceniza.',
        shot: { from: V3(-5, 3.2, 39), to: V3(5, 3.8, 30), look: V3(0, 2.4, 10), fov: 46 },
      },
    ],
  },

  endingFinal: {
    kick: 'LA DECISIÓN FINAL',
    title: 'EL ÚLTIMO CANAL',
    sub: 'Monumento de los Caídos — Canal 9 abierto',
    atmosphere: 'ep3',
    actors: {
      elian: { pos: V3(-1.8, 0, 1.2), yaw: 3.1 },
      mara: { pos: V3(1.9, 0, 0.8), yaw: -2.8 },
      director: { pos: V3(0.2, 0, -10.5), yaw: 0.0 },
    },
    lines: [
      {
        id: 'endingFinal_0',
        w: 'DIRECTOR',
        t: 'Impresionante, bombero... derribaste mi guardia. Te hago un último trato honesto: pasa tu convoy hacia el norte, pero dame la frecuencia.',
        shot: { from: V3(3.2, 2.1, -6.4), to: V3(1.8, 1.9, -7.8), look: V3(0.2, 1.65, -10.5), fov: 36 },
      },
      {
        id: 'endingFinal_1',
        w: 'ELIÁN',
        t: 'Mataste a media ciudad con esos once segundos. ¿Y si digo que no?',
        shot: { from: V3(0.5, 1.9, -1.2), to: V3(-0.2, 1.85, -0.4), look: V3(-1.8, 1.65, 1.2), fov: 34 },
        choices: [
          {
            label: '«Que te oiga todo el puerto»: transmite la verdad por el Canal 9',
            sub: 'Rompe el control del Pulso para siempre',
            fx(S) { S.flags.ending = 'good'; },
          },
          {
            label: 'Aceptar el trato: el convoy a salvo a cambio de tu silencio',
            sub: 'Final Oscuro — El Director conserva la frecuencia',
            fx(S) { S.flags.ending = 'dark'; },
          },
        ],
      },
      {
        id: 'endingFinal_2',
        w: 'MARA',
        t: 'Elián... después de todo lo que cruzamos, el Canal nueve está abierto. Sea lo que elijas, estoy contigo.',
        shot: { from: V3(-1.2, 1.9, 2.8), to: V3(0.2, 1.85, 2.5), look: V3(1.9, 1.65, 0.8), fov: 36 },
      },
    ],
  },

  endingTrue: {
    kick: 'FINAL VERDADERO · AMANECER',
    title: 'AMANECER EN EL PUERTO',
    sub: 'Día 215 — Cien voces responden al Canal 9',
    atmosphere: 'epilogueGood',
    actors: {
      elian: { pos: V3(-1.5, 0, -1.2), yaw: 2.8 },
      mara: { pos: V3(1.4, 0, -1.4), yaw: -2.6 },
      tomas: { pos: V3(3.2, 0, 1.6), yaw: -2.3 },
    },
    lines: [
      {
        id: 'endingTrue_0',
        w: 'ELIÁN',
        t: 'Habla Elián Rojas desde Puerto Ceniza. El Pulso no fue un accidente: fue una señal controlada. ¡El Canal nueve vuelve a ser libre!',
        shot: { from: V3(1.2, 1.9, 1.2), to: V3(0.2, 1.8, 0.4), look: V3(-1.5, 1.65, -1.2), fov: 35 },
      },
      {
        id: 'endingTrue_1',
        w: 'RADIO',
        t: 'Aquí refugio costero sur... los copiamos fuerte y claro. ¡Preparamos vehículos para unirnos al convoy!',
        shot: { from: V3(-4.5, 3.2, 2.5), to: V3(0, 6.2, -1.5), look: V3(0, 5.5, -6), fov: 44 },
      },
      {
        id: 'endingTrue_2',
        w: 'MARA',
        t: '¿Oyes eso, héroe? No estamos solos. Gracias por no soltar a nadie en el camino.',
        shot: { from: V3(-1.0, 1.85, 0.6), to: V3(-0.2, 1.8, 0.2), look: V3(1.4, 1.65, -1.4), fov: 34 },
      },
      {
        id: 'endingTrue_3',
        w: 'NARR',
        t: 'Porque eligieron salvar, compartir y decir la verdad, Puerto Ceniza respondió con cien voces. Por primera vez en doscientos quince días, amaneció.',
        shot: { from: V3(-10, 4.5, 10), to: V3(14, 11.5, 16), look: V3(0, 3.5, -6), fov: 50 },
      },
    ],
  },

  endingGood: {
    kick: 'EPÍLOGO · LA RESISTENCIA',
    title: 'LA VERDAD',
    sub: 'Día 215 — Canal 9 abierto en todo el puerto',
    atmosphere: 'epilogueGood',
    actors: {
      elian: { pos: V3(-1.5, 0, -1.2), yaw: 2.8 },
      mara: { pos: V3(1.4, 0, -1.4), yaw: -2.6 },
    },
    lines: [
      {
        id: 'endingGood_0',
        w: 'ELIÁN',
        t: 'Habla Elián Rojas. El Pulso fue provocado desde la torre del Director. El convoy sale rumbo al norte esta noche.',
        shot: { from: V3(1.2, 1.9, 1.2), to: V3(0.2, 1.8, 0.4), look: V3(-1.5, 1.65, -1.2), fov: 35 },
      },
      {
        id: 'endingGood_1',
        w: 'MARA',
        t: 'Sube al camión, Elián. Ganamos la verdad... aunque el precio todavía nos pesa en los hombros.',
        shot: { from: V3(-1.0, 1.85, 0.6), to: V3(-0.2, 1.8, 0.2), look: V3(1.4, 1.65, -1.4), fov: 35 },
      },
      {
        id: 'endingGood_2',
        w: 'NARR',
        t: 'La frecuencia quedó libre y el convoy rompió el cerco. La ceniza sigue cayendo, pero el silencio se rompió para siempre.',
        shot: { from: V3(-10, 4.5, 10), to: V3(12, 10.0, 14), look: V3(0, 3.0, -6), fov: 48 },
      },
    ],
  },

  endingDark: {
    kick: 'EPÍLOGO · FINAL OSCURO',
    title: 'LA FRECUENCIA',
    sub: 'Día 215 — Una sola voz en el Canal 9',
    atmosphere: 'epilogueDark',
    actors: {
      elian: { pos: V3(-1.5, 0, -1.2), yaw: 2.8 },
      mara: { pos: V3(1.8, 0, -1.6), yaw: -2.1 },
      director: { pos: V3(0, 0, -10.2), yaw: 0.0 },
    },
    lines: [
      {
        id: 'endingDark_0',
        w: 'DIRECTOR',
        t: 'Sabia decisión, bombero. El convoy cruza el puente sin un rasguño... y el Canal nueve sigue perteneciendo al orden.',
        shot: { from: V3(2.8, 2.0, -7.2), to: V3(1.5, 1.9, -8.2), look: V3(0, 1.65, -10.2), fov: 35 },
      },
      {
        id: 'endingDark_1',
        w: 'ELIÁN',
        t: 'Las familias salieron vivas. Eso era todo lo que importaba... ¿verdad, Mara?',
        shot: { from: V3(0.8, 1.85, 0.8), to: V3(0.1, 1.8, 0.2), look: V3(-1.5, 1.65, -1.2), fov: 34 },
      },
      {
        id: 'endingDark_2',
        w: 'MARA',
        t: 'Sube al camión, Elián. No mires atrás.',
        shot: { from: V3(-0.6, 1.85, 0.2), to: V3(0.2, 1.8, -0.2), look: V3(1.8, 1.65, -1.6), fov: 34 },
      },
      {
        id: 'endingDark_3',
        w: 'NARR',
        t: 'Hubo amanecer en el norte. Pero en Puerto Ceniza, una sola voz fría siguió mandando cada noche.',
        shot: { from: V3(-9, 4.0, 9), to: V3(10, 9.0, 12), look: V3(0, 2.8, -6), fov: 48 },
      },
    ],
  },
};
