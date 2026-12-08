import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--color-paper)',
        fog: 'var(--color-fog)',
        mist: 'var(--color-mist)',
        stone: 'var(--color-stone)',
        pewter: 'var(--color-pewter)',
        graphite: 'var(--color-graphite)',
        ink: 'var(--color-ink)',
        sage: {
          DEFAULT: 'var(--color-sage)',
          deep: 'var(--color-sage-deep)',
          tint: 'var(--color-sage-tint)',
        },
        brick: {
          DEFAULT: 'var(--color-brick)',
          tint: 'var(--color-brick-tint)',
        },
        ochre: {
          DEFAULT: 'var(--color-ochre)',
          tint: 'var(--color-ochre-tint)',
        },
        slate: {
          DEFAULT: 'var(--color-slate)',
          tint: 'var(--color-slate-tint)',
        },
      },
      fontFamily: {
        display: ['var(--font-display)'],
        text: ['var(--font-text)'],
      },
      borderRadius: {
        none: '0px',
        control: 'var(--radius-control)',
        toast: 'var(--radius-toast)',
        sheet: 'var(--radius-sheet)',
        pill: 'var(--radius-pill)',
      },
      boxShadow: {
        overlay: 'var(--shadow-overlay)',
      },
      transitionTimingFunction: {
        standard: 'var(--ease-standard)',
        exit: 'var(--ease-exit)',
      },
      transitionDuration: {
        micro: 'var(--dur-micro)',
        state: 'var(--dur-state)',
        panel: 'var(--dur-panel)',
        rule: 'var(--dur-rule)',
      },
      maxWidth: {
        container: '1360px',
        'container-wide': '1440px',
        measure: '680px',
      },
    },
  },
  plugins: [],
};

export default config;
