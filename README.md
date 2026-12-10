# CENIZA ROJA v2

Shooter 3D postapocalíptico en primera persona ambientado en **Puerto Ceniza**, con campaña extendida (**Prólogo jugable del Día 0 + 3 Episodios**), **doblaje completo en español latino** (Narrador, Elián, Mara, Tomás, El Director con filtro de radio y llamadas tácticas en combate), **cinemáticas multicámara**, **paquete Acción Arcade**, diseño UI 3D en **Figma** e integración con **Base44**.

## Novedades de la v2.0

- **Prólogo jugable + 3 Episodios en Español Latino**: historia reescrita, decisiones con consecuencias reales (superviviente rescatado, suministros del convoy, confianza con Mara) y **3 finales** (*Amanecer en el Puerto*, *La Verdad* y *La Frecuencia*).
- **Doblaje completo gratis en Español Latino (59 audios)**: generados y masterizados con `edge-tts` + `FFmpeg` (con soporte en `scripts/generate_voices.py` para enchufar también un servidor local gratuito de `VoiceStudio` / `Voicebox`).
- **Modelos 3D gratuitos `.glb` integrados + PBR**: 6 modelos `.glb` gratuitos versionados localmente en `public/models/` (`mara.glb` / *Michelle*, `soldier.glb` / *Soldier*, `xbot.glb` / *Xbot*, `infected.glb` / *CesiumMan*, `brute.glb` / *RobotExpressive* y `helmet.glb` / *DamagedHelmet* de Khronos glTF-Sample-Assets & Three.js), texturas procedurales con **Normal Maps reales**, edificios con balcones/cornisas, camión blindado del convoy, 4 armas FPS detalladas y 6 presets de atmósfera dinámica.
- **Acción Arcade**: **Mara** te acompaña y dispara en combate (y **Tomás** se suma en la Plaza si logras alta confianza), cobertura real que detiene balas enemigas, **Granadas (`G`)**, **Botiquines (`Q`)**, **Rifle Francotirador (`4`)** con óptica telescópica, enemigos **Bruto** (onda expansiva) y **Acechador**, sistema de **Chatarra + Mesa de Mejoras 3D (`B`)** y **Modo Horda**.
- **Base44 + Figma 3D**: entidades `LeaderboardEntry`, `CampaignSave` y `EndingStats` en `base44/entities/` con respaldo automático en `localStorage`.

## Controles

- **WASD / flechas**: moverse · **Shift**: correr · **Espacio**: saltar · **C**: agacharse
- **Ratón**: mirar · **Clic izq.**: disparar · **Clic der.**: apuntar / mira telescópica
- **1 / 2 / 3 / 4** o rueda: Rifle AK · Escopeta Óxido · Pistola P9 · Francotirador Frecuencia
- **R**: recargar · **G**: granada · **Q**: botiquín · **B**: Mesa de Mejoras (chatarra)
- **E** (mantener): activar antenas/repetidor · **Esc**: pausa · **M**: silencio

## Ejecutar localmente

```bash
yarn install
yarn dev
```

Abre `http://127.0.0.1:8137/`.

## Regenerar voces en español latino

Con voces neuronales gratuitas (`edge-tts` + `FFmpeg`):

```bash
python scripts/generate_voices.py --backend edge --force
```

O apuntando a un servidor local gratuito de `Voicebox` / `VoiceStudio` (endpoint OpenAI-compatible):

```bash
python scripts/generate_voices.py --backend voicestudio --api-url http://127.0.0.1:8000/v1/audio/speech --force
```

## Vincular y desplegar en Base44

```bash
yarn base44 login
yarn base44 link --create --name "CENIZA ROJA"
yarn base44 deploy --build -y
```

## Pruebas automatizadas

```bash
yarn test
yarn build
```
