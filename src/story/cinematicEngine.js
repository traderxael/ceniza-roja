import { clamp, damp, V3 } from '../utils/math.js';
import { WHO } from './campaignData.js';

/**
 * Multi-camera Cinematic Engine with live 3D actor staging and synchronized Latin Spanish voiceover.
 */
export class CinematicEngine {
  constructor({ camera, actors, voiceEngine, audioEngine, setAtmosphere, onChoiceApplied, dom }) {
    this.camera = camera;
    this.actors = actors; // { elian, mara, tomas, survivor, director }
    this.voice = voiceEngine;
    this.audio = audioEngine;
    this.setAtmosphere = setAtmosphere;
    this.onChoiceApplied = onChoiceApplied;
    this.dom = dom;

    this.state = null;
    this.typeTimer = null;
    this.autoTimer = null;
    this.titleTimer = null;
    this.active = false;
  }

  start(sceneDef, onEnd, opts = {}) {
    const {
      endLabel = 'JUGAR EPISODIO',
      endTitle = 'FIN DE LA ESCENA',
      endSub = 'La historia continúa en Puerto Ceniza.',
    } = opts;

    this.stopTimers();
    this.voice.stopAll();
    this.active = true;

    if (sceneDef.atmosphere) this.setAtmosphere(sceneDef.atmosphere);
    this.audio.setMood('drama');

    // Stage 3D actors at exact world positions for this cinematic
    this._stageActors(sceneDef.actors || {});

    // Preload all voice clips for this scene
    this.voice.preload(sceneDef.lines.filter((l) => l.id).map((l) => `./audio/voices/${l.id}.mp3`));

    const { drama, epKick, epName, epSub, epTitle, subtitle, dramaEnd, skipBtn, dramaEndTxt, dramaEndSub, dramaGoBtn } = this.dom;
    drama.classList.remove('hidden');
    epKick.textContent = sceneDef.kick;
    epName.textContent = sceneDef.title;
    epSub.textContent = sceneDef.sub;
    epTitle.style.opacity = '1';
    subtitle.classList.add('hidden');
    dramaEnd.classList.add('hidden');
    skipBtn.classList.remove('hidden');
    dramaEndTxt.textContent = endTitle;
    dramaEndSub.textContent = endSub;
    dramaGoBtn.textContent = endLabel;

    this.state = {
      scene: sceneDef,
      idx: -1,
      onEnd,
      typing: false,
      fullText: '',
      shotT: 0,
      shotDur: 6,
      currentShot: sceneDef.lines[0]?.shot || {
        from: V3(-60, 4, 60),
        to: V3(-50, 3, 50),
        look: V3(-48, 1.6, 47),
        fov: 44,
      },
      awaitingChoice: false,
    };

    // Snap camera immediately to establishing shot
    this.camera.position.copy(this.state.currentShot.from);
    this.camera.lookAt(this.state.currentShot.look);

    this.titleTimer = setTimeout(() => {
      if (!this.active || !this.state || this.state.scene !== sceneDef) return;
      epTitle.style.opacity = '0';
      this.nextLine(true);
    }, 1850);
  }

  _stageActors(actorMap) {
    for (const [key, rig] of Object.entries(this.actors)) {
      if (!rig?.g) continue;
      const spec = actorMap[key];
      if (spec) {
        rig.g.visible = true;
        rig.g.position.copy(spec.pos);
        rig.g.rotation.y = spec.yaw ?? 0;
        if (rig.setAnim) rig.setAnim('idle');
      } else if (key !== 'mara' && key !== 'tomas') {
        rig.g.visible = false;
      }
    }
  }

  nextLine(fromTitle = false) {
    const d = this.state;
    if (!d || !this.active) return;
    if (d.awaitingChoice) return;
    if (d.typing) {
      this._finishTyping();
      return;
    }

    this.stopTimers();
    this.voice.stopCurrent();

    d.idx++;
    if (d.idx >= d.scene.lines.length) {
      this.finish();
      return;
    }

    const line = d.scene.lines[d.idx];
    if (line.shot) {
      d.currentShot = line.shot;
      d.shotT = 0;
      d.shotDur = clamp((line.t?.length || 60) * 0.085, 4.5, 11);
      // Clean cinematic cut to the new shot start
      this.camera.position.copy(line.shot.from);
    }

    const { who, subtitle, epTitle, subDots, choices, whoText, nextHint, voiceBarFill } = this.dom;
    const style = WHO[line.w] || WHO.NARR;
    who.textContent = line.w === 'NARR' ? 'NARRADOR' : line.w;
    who.style.background = style.c;
    who.style.color = style.ink;
    subtitle.classList.remove('hidden');
    if (fromTitle) epTitle.style.opacity = '0';
    subDots.textContent = `PLANO ${d.idx + 1} / ${d.scene.lines.length}`;
    choices.innerHTML = '';
    choices.classList.add('hidden');
    if (voiceBarFill) voiceBarFill.style.width = '0%';

    whoText.className = line.w === 'NARR' ? 'narr' : '';
    whoText.textContent = '';

    d.fullText = line.t;
    d.typing = true;
    d.awaitingChoice = false;
    nextHint.style.visibility = 'visible';

    // Typewriter synced nicely with audio pace
    let i = 0;
    this.typeTimer = setInterval(() => {
      i++;
      whoText.textContent = line.t.slice(0, i);
      if (i >= line.t.length) {
        clearInterval(this.typeTimer);
        this.typeTimer = null;
        d.typing = false;
        if (line.choices) this._showChoices(line.choices);
      }
    }, 20);

    // Play Latin Spanish voice clip
    this.voice.playVoice(line.id, line.t, {
      onProgress: (p) => {
        if (voiceBarFill) voiceBarFill.style.width = `${Math.round(clamp(p, 0, 1) * 100)}%`;
      },
      onEnd: () => {
        if (voiceBarFill) voiceBarFill.style.width = '100%';
        if (!this.active || !this.state || this.state.idx !== d.idx) return;
        if (d.typing) this._finishTyping();
        if (line.choices) {
          this._showChoices(line.choices);
          return;
        }
        // Auto-advance cleanly after brief dramatic pause
        this.autoTimer = setTimeout(() => {
          if (this.active && this.state && this.state.idx === d.idx && !this.state.awaitingChoice) {
            this.nextLine();
          }
        }, 650);
      },
    });
  }

  _finishTyping() {
    const d = this.state;
    if (!d) return;
    clearInterval(this.typeTimer);
    this.typeTimer = null;
    d.typing = false;
    this.dom.whoText.textContent = d.fullText;
    const line = d.scene.lines[d.idx];
    if (line?.choices) this._showChoices(line.choices);
  }

  _showChoices(list) {
    const d = this.state;
    if (!d || d.awaitingChoice) return;
    d.awaitingChoice = true;
    const { choices, nextHint } = this.dom;
    choices.innerHTML = '';
    list.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'choiceBtn';
      b.innerHTML = `<span>${c.label}</span><small>${c.sub || ''}</small>`;
      b.onclick = (ev) => {
        ev.stopPropagation();
        this.audio.init();
        this.audio.objective();
        this.onChoiceApplied?.(c);
        choices.classList.add('hidden');
        d.awaitingChoice = false;
        this.nextLine();
      };
      choices.appendChild(b);
    });
    choices.classList.remove('hidden');
    nextHint.style.visibility = 'hidden';
  }

  skip() {
    if (!this.active || !this.state) return;
    // If scene has an unmade choice, jump directly to the choice line instead of skipping a decision!
    const nextChoiceIdx = this.state.scene.lines.findIndex((l, idx) => idx >= this.state.idx && l.choices);
    if (nextChoiceIdx >= 0 && !this.state.awaitingChoice) {
      this.stopTimers();
      this.voice.stopCurrent();
      this.state.idx = nextChoiceIdx - 1;
      this.state.typing = false;
      this.nextLine(true);
      return;
    }
    this.finish();
  }

  finish() {
    if (!this.state) return;
    const cb = this.state.onEnd;
    this.stopTimers();
    this.voice.stopCurrent();
    this.state = null;
    this.active = false;
    if (this.actors.elian?.g) this.actors.elian.g.visible = false;
    if (this.actors.survivor?.g) this.actors.survivor.g.visible = false;
    if (this.actors.director?.g) this.actors.director.g.visible = false;

    const { subtitle, skipBtn, dramaEnd, dramaGoBtn, drama } = this.dom;
    subtitle.classList.add('hidden');
    skipBtn.classList.add('hidden');
    dramaEnd.classList.remove('hidden');
    dramaGoBtn.onclick = () => {
      this.audio.init();
      this.audio.ui();
      drama.classList.add('hidden');
      cb?.();
    };
  }

  stopTimers() {
    clearInterval(this.typeTimer);
    clearTimeout(this.autoTimer);
    clearTimeout(this.titleTimer);
    this.typeTimer = this.autoTimer = this.titleTimer = null;
  }

  update(dt, t) {
    if (!this.active || !this.state) return;
    const d = this.state;
    const shot = d.currentShot;
    d.shotT += dt;
    const p = clamp(d.shotT / Math.max(4, d.shotDur), 0, 1);
    const ease = p * p * (3 - 2 * p);
    this.camera.position.lerpVectors(shot.from, shot.to, ease);
    this.camera.position.y += Math.sin(t * 0.7) * 0.06;
    this.camera.lookAt(shot.look.x, shot.look.y + Math.sin(t * 0.5) * 0.04, shot.look.z);
    const targetFov = shot.fov || 40;
    this.camera.fov = damp(this.camera.fov, targetFov, 4, dt);
    this.camera.updateProjectionMatrix();

    // Subtle speaking animation on active speaker rig
    const line = d.scene.lines[d.idx];
    const speakerKey =
      line?.w === 'MARA' ? 'mara' :
      line?.w === 'ELIÁN' ? 'elian' :
      line?.w === 'TOMÁS' ? 'tomas' :
      line?.w === 'DIRECTOR' ? 'director' : null;
    for (const [k, rig] of Object.entries(this.actors)) {
      if (!rig?.g?.visible) continue;
      if (rig.mixer) rig.mixer.update(dt);
      if (!rig.isGLB && rig.headG) {
        const speakAmp = k === speakerKey ? 0.16 : 0.04;
        rig.headG.rotation.x = Math.sin(t * (k === speakerKey ? 7 : 1.5)) * speakAmp;
        rig.body.position.y = Math.sin(t * 1.6) * 0.018;
      }
    }
  }
}
