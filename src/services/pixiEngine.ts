/**
 * PixiJS Visual Engine for DAKI English Learning
 * High-performance WebGL graphics, ambient animated mechanics environment,
 * floating technical vocabulary tokens, and interactive particle effects.
 */

import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';

interface FloatingToken {
  container: Container;
  baseX: number;
  baseY: number;
  speedX: number;
  speedY: number;
  wobbleSpeed: number;
  wobbleAngle: number;
}

interface Particle {
  graphic: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  rotationSpeed: number;
}

export class PixiVisualEngine {
  private static instance: PixiVisualEngine | null = null;
  private app: Application | null = null;
  private canvasContainer: HTMLElement | null = null;

  // Visual layers
  private backgroundLayer: Container = new Container();
  private gearsLayer: Container = new Container();
  private floatingTokensLayer: Container = new Container();
  private particlesLayer: Container = new Container();

  private floatingTokens: FloatingToken[] = [];
  private activeParticles: Particle[] = [];
  private gears: { graphic: Graphics; speed: number; x: number; y: number }[] = [];

  private isRunning = false;
  private mouseX = 0;
  private mouseY = 0;

  private constructor() {}

  public static getInstance(): PixiVisualEngine {
    if (!PixiVisualEngine.instance) {
      PixiVisualEngine.instance = new PixiVisualEngine();
    }
    return PixiVisualEngine.instance;
  }

  /**
   * Initialize PixiJS canvas inside targeted element
   */
  public async init(targetElementId: string): Promise<void> {
    const target = document.getElementById(targetElementId);
    if (!target) return;
    this.canvasContainer = target;

    // Destroy existing if any
    if (this.app) {
      this.destroy();
    }

    this.app = new Application();
    await this.app.init({
      resizeTo: window,
      backgroundColor: 0xFDFBF7,
      backgroundAlpha: 0.95,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true
    });

    const canvas = this.app.canvas;
    canvas.style.position = 'fixed';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.pointerEvents = 'auto'; // Enable interactive hovering & clicking on WebGL tokens
    canvas.style.zIndex = '-1';
    canvas.style.opacity = '0.9';

    target.innerHTML = '';
    target.appendChild(canvas);

    // Setup stage structure
    this.app.stage.addChild(this.backgroundLayer);
    this.app.stage.addChild(this.gearsLayer);
    this.app.stage.addChild(this.floatingTokensLayer);
    this.app.stage.addChild(this.particlesLayer);

    this.createAmbientGears();
    this.createFloatingVocabularyTokens();
    this.initEventListeners();
    this.startRenderLoop();
  }

  /**
   * Create rotating automotive/mechanical gear outlines in ambient background
   */
  private createAmbientGears(): void {
    this.gearsLayer.removeChildren();
    this.gears = [];

    const gearConfigs = [
      { x: window.innerWidth * 0.12, y: window.innerHeight * 0.25, radius: 90, teeth: 12, speed: 0.003, color: 0xFF6854 },
      { x: window.innerWidth * 0.18, y: window.innerHeight * 0.38, radius: 60, teeth: 8, speed: -0.0045, color: 0x4D96FF },
      { x: window.innerWidth * 0.88, y: window.innerHeight * 0.2, radius: 110, teeth: 14, speed: -0.002, color: 0x4ECDC4 },
      { x: window.innerWidth * 0.82, y: window.innerHeight * 0.75, radius: 80, teeth: 10, speed: 0.0035, color: 0xFFD166 },
      { x: window.innerWidth * 0.08, y: window.innerHeight * 0.82, radius: 100, teeth: 12, speed: 0.0025, color: 0x6BCB77 }
    ];

    gearConfigs.forEach(cfg => {
      const g = new Graphics();
      this.drawGear(g, cfg.radius, cfg.teeth, cfg.color);
      g.x = cfg.x;
      g.y = cfg.y;
      g.alpha = 0.22;
      this.gearsLayer.addChild(g);
      this.gears.push({ graphic: g, speed: cfg.speed, x: cfg.x, y: cfg.y });
    });
  }

  private drawGear(g: Graphics, outerRadius: number, teeth: number, color: number): void {
    g.clear();
    const innerRadius = outerRadius * 0.72;
    const holeRadius = outerRadius * 0.35;

    g.stroke({ width: 2.5, color, alpha: 0.8 });
    g.fill({ color, alpha: 0.06 });

    const step = (Math.PI * 2) / teeth;
    g.beginPath();

    for (let i = 0; i < teeth; i++) {
      const angle = i * step;
      const toothAngle1 = angle - step * 0.22;
      const toothAngle2 = angle + step * 0.22;

      const p1x = Math.cos(toothAngle1) * innerRadius;
      const p1y = Math.sin(toothAngle1) * innerRadius;
      const p2x = Math.cos(toothAngle1) * outerRadius;
      const p2y = Math.sin(toothAngle1) * outerRadius;
      const p3x = Math.cos(toothAngle2) * outerRadius;
      const p3y = Math.sin(toothAngle2) * outerRadius;
      const p4x = Math.cos(toothAngle2) * innerRadius;
      const p4y = Math.sin(toothAngle2) * innerRadius;

      if (i === 0) g.moveTo(p1x, p1y);
      else g.lineTo(p1x, p1y);

      g.lineTo(p2x, p2y);
      g.lineTo(p3x, p3y);
      g.lineTo(p4x, p4y);
    }
    g.closePath();
    g.circle(0, 0, holeRadius);
    g.stroke({ width: 2, color, alpha: 0.6 });
  }

  /**
   * Floating vocabulary chips that float gently in WebGL space
   */
  private createFloatingVocabularyTokens(): void {
    this.floatingTokensLayer.removeChildren();
    this.floatingTokens = [];

    const technicalWords = [
      { en: 'Piston', id: 'Torak', cat: 'Engine' },
      { en: 'Crankshaft', id: 'Poros Engkol', cat: 'Mechanical' },
      { en: 'Spark Plug', id: 'Busi', cat: 'Automotive' },
      { en: 'Carburetor', id: 'Karburator', cat: 'Engine' },
      { en: 'Wrench', id: 'Kunci Pas', cat: 'Tools' },
      { en: 'Precision', id: 'Ketelitian', cat: 'General' },
      { en: 'Efficiency', id: 'Daya Guna', cat: 'General' },
      { en: 'Maintenance', id: 'Perawatan', cat: 'General' }
    ];

    const screenW = window.innerWidth;
    const screenH = window.innerHeight;

    technicalWords.forEach((word, idx) => {
      const container = new Container();
      const bg = new Graphics();
      const style = new TextStyle({
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 12,
        fontWeight: 'bold',
        fill: 0x1E1E24
      });
      const subStyle = new TextStyle({
        fontFamily: 'JetBrains Mono',
        fontSize: 9.5,
        fill: 0xFF6854,
        fontWeight: '600'
      });

      const label = new Text({ text: word.en, style });
      const subLabel = new Text({ text: word.id, style: subStyle });

      label.x = 12;
      label.y = 8;
      subLabel.x = 12;
      subLabel.y = 25;

      const cardW = Math.max(label.width, subLabel.width) + 26;
      const cardH = 44;

      bg.roundRect(0, 0, cardW, cardH, 14);
      bg.fill({ color: 0xFFFFFF, alpha: 0.88 });
      bg.stroke({ width: 1.5, color: 0x1E1E24, alpha: 0.08 });

      container.addChild(bg);
      container.addChild(label);
      container.addChild(subLabel);

      // Make token interactive (clickable & hoverable)
      container.eventMode = 'static';
      container.cursor = 'pointer';
      container.on('pointerdown', (e) => {
        this.spawnBurstParticles(container.x + cardW / 2, container.y + cardH / 2, 20, true);
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(word.en);
          u.lang = 'en-US';
          window.speechSynthesis.speak(u);
        }
      });
      container.on('pointerover', () => {
        container.scale.set(1.08);
      });
      container.on('pointerout', () => {
        container.scale.set(1.0);
      });

      // On desktop, keep pills away from the right-side form and left-side mascot
      // Keep pills subtle in the outer edges and lower opacity so text remains crystal clear
      const isDesktop = screenW > 1024;
      const minX = isDesktop ? 40 : 20;
      const maxX = isDesktop ? screenW * 0.42 : screenW * 0.85;
      const posX = minX + (idx / technicalWords.length) * (maxX - minX);
      const posY = 80 + ((idx % 4) * ((screenH - 180) / 4)) + 15;

      container.x = posX;
      container.y = posY;
      container.alpha = isDesktop ? 0.35 : 0.2;

      this.floatingTokensLayer.addChild(container);

      this.floatingTokens.push({
        container,
        baseX: posX,
        baseY: posY,
        speedX: (Math.random() - 0.5) * 0.4,
        speedY: (Math.random() - 0.5) * 0.4,
        wobbleSpeed: 0.02 + Math.random() * 0.015,
        wobbleAngle: Math.random() * Math.PI * 2
      });
    });
  }

  /**
   * Burst particle celebration (for correct answer, quiz completion, XP gain)
   */
  public spawnBurstParticles(originX: number, originY: number, amount = 24, isCorrect = true): void {
    if (!this.app) return;

    const colors = isCorrect
      ? [0xFF6854, 0x4D96FF, 0x4ECDC4, 0xFFD166, 0x6BCB77, 0xFF8FA3]
      : [0xEF4444, 0xF87171, 0x1E1E24];

    for (let i = 0; i < amount; i++) {
      const g = new Graphics();
      const color = colors[Math.floor(Math.random() * colors.length)];
      const size = 5 + Math.random() * 6;

      if (Math.random() > 0.4) {
        g.circle(0, 0, size / 2);
      } else {
        g.roundRect(-size / 2, -size / 2, size, size, 2);
      }
      g.fill({ color, alpha: 0.95 });

      g.x = originX;
      g.y = originY;
      this.particlesLayer.addChild(g);

      const angle = (Math.PI * 2 * i) / amount + (Math.random() - 0.5) * 0.5;
      const speed = 4 + Math.random() * 9;

      this.activeParticles.push({
        graphic: g,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2, // slight upward bounce
        life: 0,
        maxLife: 45 + Math.floor(Math.random() * 25),
        rotationSpeed: (Math.random() - 0.5) * 0.2
      });
    }
  }

  private initEventListeners(): void {
    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });

    window.addEventListener('resize', () => {
      if (this.app) {
        this.createAmbientGears();
        this.createFloatingVocabularyTokens();
      }
    });
  }

  private startRenderLoop(): void {
    if (!this.app) return;
    this.isRunning = true;

    this.app.ticker.add(() => {
      if (!this.isRunning) return;

      // 1. Rotate gears
      this.gears.forEach(g => {
        g.graphic.rotation += g.speed;
      });

      // 2. Animate floating vocabulary tokens with subtle cursor evasion
      this.floatingTokens.forEach(t => {
        t.wobbleAngle += t.wobbleSpeed;
        const wobbleX = Math.cos(t.wobbleAngle) * 8;
        const wobbleY = Math.sin(t.wobbleAngle) * 12;

        // Interactive subtle repulsion from cursor
        const dx = t.container.x - this.mouseX;
        const dy = t.container.y - this.mouseY;
        const dist = Math.hypot(dx, dy);
        let pushX = 0;
        let pushY = 0;
        if (dist < 140 && dist > 0) {
          const force = (140 - dist) / 140;
          pushX = (dx / dist) * force * 14;
          pushY = (dy / dist) * force * 14;
        }

        t.container.x = t.baseX + wobbleX + pushX;
        t.container.y = t.baseY + wobbleY + pushY;
      });

      // 3. Update physics on particles
      for (let i = this.activeParticles.length - 1; i >= 0; i--) {
        const p = this.activeParticles[i];
        p.life++;
        p.graphic.x += p.vx;
        p.graphic.y += p.vy;
        p.vy += 0.22; // gravity
        p.graphic.rotation += p.rotationSpeed;
        p.graphic.alpha = 1 - (p.life / p.maxLife);

        if (p.life >= p.maxLife) {
          this.particlesLayer.removeChild(p.graphic);
          p.graphic.destroy();
          this.activeParticles.splice(i, 1);
        }
      }
    });
  }

  public setVisibility(visible: boolean): void {
    try {
      if (this.app && 'renderer' in this.app && (this.app as any).renderer?.canvas) {
        (this.app as any).renderer.canvas.style.display = visible ? 'block' : 'none';
      }
    } catch {
      // Ignore if renderer not yet ready during startup
    }
  }

  public destroy(): void {
    this.isRunning = false;
    if (this.app) {
      this.app.destroy(true, { children: true, texture: true });
      this.app = null;
    }
  }
}
