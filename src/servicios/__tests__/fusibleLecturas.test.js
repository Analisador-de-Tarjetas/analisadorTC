import { describe, it, expect, beforeEach, vi } from 'vitest';

const memoria = {};
globalThis.localStorage = {
  getItem: (k) => memoria[k] ?? null,
  setItem: (k, v) => { memoria[k] = v; },
};

describe('fusible de lecturas', () => {
  beforeEach(() => { for (const k in memoria) delete memoria[k]; vi.resetModules(); });

  it('suma lecturas del día', async () => {
    const f = await import('../fusibleLecturas');
    f.sumarLecturas(10);
    expect(f.sumarLecturas(5)).toBe(15);
    expect(f.fusibleQuemado()).toBe(false);
  });

  it('al pasar el tope corta todas las escuchas', async () => {
    const f = await import('../fusibleLecturas');
    const cortar = vi.fn();
    f.registrarEscucha(cortar);
    f.sumarLecturas(f.TOPE_DIARIO + 1);
    expect(cortar).toHaveBeenCalledOnce();
    expect(f.fusibleQuemado()).toBe(true);
  });

  it('el contador de otro día no cuenta', async () => {
    memoria.fusibleLecturas = JSON.stringify({ dia: '2000-01-01', lecturas: 999999 });
    const f = await import('../fusibleLecturas');
    expect(f.fusibleQuemado()).toBe(false);
  });
});
