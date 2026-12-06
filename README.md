# CENIZA ROJA

Shooter 3D en primera persona ambientado en Puerto Ceniza, una ciudad postapocalíptica destruida por el Pulso.

El juego combina acción FPS con escenas de **drama corto** entre misiones: diálogo cinematográfico, decisiones con consecuencias y tres episodios de campaña.

## Jugar online

👉 https://traderxael.github.io/ceniza-roja/

## Controles

- **WASD / flechas**: moverse
- **Ratón**: mirar · clic izquierdo: disparar · clic derecho: apuntar (ADS)
- **R**: recargar · **1 / 2 / 3** o rueda: cambiar arma
- **Shift**: correr · **Espacio**: saltar · **C**: agacharse
- **E** (mantener): interactuar · **Esc**: pausa · **M**: silencio
- En móvil: joystick virtual y botones táctiles

## Tecnología

- Three.js (render WebGL, bloom, sombras suaves, niebla)
- Modelos y texturas procedurales generados por código
- Modelo 3D gratuito opcional cargado desde CDN, con alternativa procedural si falla la conexión
- Audio sintetizado con WebAudio (sin archivos externos)

## Ejecutar localmente

Necesitas conexión a internet la primera vez para cargar Three.js desde el CDN.

```bash
python -m http.server 8137
```

Y abre http://127.0.0.1:8137/index.html
