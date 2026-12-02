/**
 * Motion Effects Service for DAKI English Vocabulary Learning
 * Powered by Framer Motion / Motion Engine
 * Provides spring physics, stagger animations, confetti/XP particles, and smooth transitions
 */

import { animate } from 'motion';
import { PixiVisualEngine } from './pixiEngine';

export class MotionFX {
  /**
   * Smooth entrance transition for page views / main containers
   */
  public static enterView(element: HTMLElement | null): void {
    if (!element) return;
    animate(
      element,
      {
        opacity: [0, 1],
        transform: ['translateY(18px) scale(0.985)', 'translateY(0px) scale(1)']
      },
      {
        duration: 0.38,
        ease: [0.16, 1, 0.3, 1] // Spring snappy curve
      }
    );
  }

  /**
   * Animate cards appearing with staggered cascade
   */
  public static staggerCards(containerSelector: string, itemSelector: string): void {
    const items = document.querySelectorAll(`${containerSelector} ${itemSelector}`);
    items.forEach((item, index) => {
      animate(
        item as HTMLElement,
        {
          opacity: [0, 1],
          transform: ['translateY(24px) scale(0.96)', 'translateY(0px) scale(1)']
        },
        {
          duration: 0.45,
          delay: index * 0.045,
          ease: [0.16, 1, 0.3, 1]
        }
      );
    });
  }

  /**
   * Play dynamic spring bounce when mascot is clicked
   */
  public static bounceMascot(mascotEl: HTMLElement | null): void {
    if (!mascotEl) return;
    animate(
      mascotEl,
      {
        transform: [
          'scale(1)',
          'scale(1.22) rotate(-8deg)',
          'scale(0.92) rotate(6deg)',
          'scale(1.08) rotate(-3deg)',
          'scale(1) rotate(0deg)'
        ]
      },
      {
        duration: 0.65,
        ease: 'easeOut'
      }
    );
  }

  /**
   * Speech bubble pop-in effect
   */
  public static popBubble(bubbleEl: HTMLElement | null): void {
    if (!bubbleEl) return;
    animate(
      bubbleEl,
      {
        opacity: [0, 1],
        transform: ['scale(0.7) translateY(12px)', 'scale(1.05) translateY(-2px)', 'scale(1) translateY(0)']
      },
      {
        duration: 0.35,
        ease: [0.34, 1.56, 0.64, 1] // elastic pop
      }
    );
  }

  /**
   * Mini game correct answer pop & shake
   */
  public static correctPulse(element: HTMLElement | null): void {
    if (!element) return;
    animate(
      element,
      {
        transform: [
          'scale(1)',
          'scale(1.1) translateY(-4px)',
          'scale(0.97)',
          'scale(1.03)',
          'scale(1)'
        ],
        boxShadow: [
          '0 0 0 rgba(74, 222, 128, 0)',
          '0 0 25px rgba(74, 222, 128, 0.65)',
          '0 0 0 rgba(74, 222, 128, 0)'
        ]
      },
      {
        duration: 0.5,
        ease: 'easeOut'
      }
    );
  }

  /**
   * Mini game wrong answer glitch shake
   */
  public static errorShake(element: HTMLElement | null): void {
    if (!element) return;
    animate(
      element,
      {
        transform: [
          'translateX(0)',
          'translateX(-9px) rotate(-1deg)',
          'translateX(9px) rotate(1deg)',
          'translateX(-6px)',
          'translateX(6px)',
          'translateX(0)'
        ]
      },
      {
        duration: 0.38,
        ease: 'easeInOut'
      }
    );
  }

  /**
   * Flashcard 3D flip animation
   */
  public static flipCard(cardEl: HTMLElement | null, toFlipped: boolean): void {
    if (!cardEl) return;
    animate(
      cardEl,
      {
        transform: toFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'
      },
      {
        duration: 0.5,
        ease: [0.25, 1, 0.5, 1]
      }
    );
  }

  /**
   * Explosive Particle / XP burst celebration
   */
  public static burstXP(originX: number, originY: number, amount = 16, label = '+50 XP'): void {
    // 1. Trigger WebGL PixiJS high-speed hardware accelerated particles
    PixiVisualEngine.getInstance().spawnBurstParticles(originX, originY, amount, true);

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '0';
    container.style.top = '0';
    container.style.width = '100vw';
    container.style.height = '100vh';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '99999';
    document.body.appendChild(container);

    // Floating text label
    const textBadge = document.createElement('div');
    textBadge.textContent = label;
    textBadge.style.position = 'absolute';
    textBadge.style.left = `${originX}px`;
    textBadge.style.top = `${originY}px`;
    textBadge.style.transform = 'translate(-50%, -50%)';
    textBadge.style.fontSize = '1.35rem';
    textBadge.style.fontWeight = '800';
    textBadge.style.fontFamily = 'var(--font-heading, sans-serif)';
    textBadge.style.color = '#F59E0B';
    textBadge.style.textShadow = '0 0 16px rgba(245, 158, 11, 0.6), 0 2px 4px rgba(0,0,0,0.8)';
    container.appendChild(textBadge);

    animate(
      textBadge,
      {
        opacity: [0, 1, 1, 0],
        transform: [
          'translate(-50%, 0) scale(0.6)',
          'translate(-50%, -45px) scale(1.25)',
          'translate(-50%, -75px) scale(1)',
          'translate(-50%, -100px) scale(0.9)'
        ]
      },
      {
        duration: 1.2,
        ease: 'easeOut'
      }
    );

    // Confetti particles
    const colors = ['#FF6B6B', '#4ADE80', '#60A5FA', '#FBBF24', '#A78BFA', '#F472B6'];
    for (let i = 0; i < amount; i++) {
      const p = document.createElement('div');
      const angle = (Math.PI * 2 * i) / amount + (Math.random() - 0.5) * 0.4;
      const velocity = 65 + Math.random() * 85;
      const targetX = Math.cos(angle) * velocity;
      const targetY = Math.sin(angle) * velocity + 40; // gravity bias

      p.style.position = 'absolute';
      p.style.left = `${originX}px`;
      p.style.top = `${originY}px`;
      p.style.width = `${Math.floor(7 + Math.random() * 6)}px`;
      p.style.height = `${Math.floor(7 + Math.random() * 6)}px`;
      p.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
      p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
      container.appendChild(p);

      animate(
        p,
        {
          opacity: [1, 1, 0],
          transform: [
            'translate(0, 0) scale(1) rotate(0deg)',
            `translate(${targetX * 0.7}px, ${targetY * 0.4}px) scale(1.2) rotate(${Math.random() * 360}deg)`,
            `translate(${targetX}px, ${targetY}px) scale(0.2) rotate(${Math.random() * 720}deg)`
          ]
        },
        {
          duration: 0.8 + Math.random() * 0.4,
          ease: 'cubic-bezier(0.12, 0.8, 0.32, 1)'
        }
      );
    }

    // Cleanup after animation completes
    setTimeout(() => {
      container.remove();
    }, 1500);
  }

  /**
   * Button micro-interaction (spring press)
   */
  public static attachPressEffect(selector: string): void {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach((b) => {
      const el = b as HTMLElement;
      el.addEventListener('mousedown', () => {
        animate(el, { transform: 'scale(0.96)' }, { duration: 0.1 });
      });
      el.addEventListener('mouseup', () => {
        animate(el, { transform: 'scale(1)' }, { duration: 0.15, ease: 'easeOut' });
      });
      el.addEventListener('mouseleave', () => {
        animate(el, { transform: 'scale(1)' }, { duration: 0.15 });
      });
    });
  }
}
